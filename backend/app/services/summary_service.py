from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.repository import Repository
from app.models.repository_summary import RepositorySummary
from app.models.schemas import RepositorySummaryPayload
from app.services.llm_service import GeminiLLMService
from app.services.retrieval_service import RetrievalService
from app.utils.prompts import NOT_FOUND_RESPONSE


class RepositorySummaryService:
    SUMMARY_QUERIES = [
        "overall architecture overview core modules services",
        "application entry points startup main routes configuration",
        "frameworks dependencies and tech stack",
        "important files configuration deployment environment build",
    ]

    def __init__(self) -> None:
        self.retrieval_service = RetrievalService()
        self.llm_service = GeminiLLMService()

    async def get_summary(
        self,
        session: AsyncSession,
        repository: Repository,
        *,
        refresh: bool = False,
    ) -> RepositorySummary:
        existing_summary = await session.scalar(
            select(RepositorySummary).where(RepositorySummary.repository_id == repository.id)
        )
        if existing_summary is not None and not refresh:
            return existing_summary

        chunks = await self._collect_chunks(repository)
        if not chunks:
            payload = RepositorySummaryPayload(architecture_overview=NOT_FOUND_RESPONSE)
        else:
            payload = await self.llm_service.generate_repository_summary(
                repository_name=repository.repo_full_name or repository.repo_name,
                context=self.retrieval_service.build_context(chunks),
            )

        summary = existing_summary or RepositorySummary(repository_id=repository.id)
        summary.architecture_overview = payload.architecture_overview
        summary.tech_stack = payload.tech_stack
        summary.key_modules = [module.model_dump(mode="json") for module in payload.key_modules]
        summary.entry_points = [entry_point.model_dump(mode="json") for entry_point in payload.entry_points]
        summary.important_files = [important_file.model_dump(mode="json") for important_file in payload.important_files]

        if existing_summary is None:
            session.add(summary)

        await session.commit()
        await session.refresh(summary)
        return summary

    async def _collect_chunks(self, repository: Repository):
        collected_chunks = []
        seen_keys: set[tuple] = set()

        for query in self.SUMMARY_QUERIES:
            chunks = await self.retrieval_service.retrieve([repository], query, top_k=6)
            for chunk in chunks:
                chunk_key = (chunk.file_path, chunk.function_name, chunk.start_line, chunk.end_line)
                if chunk_key in seen_keys:
                    continue

                seen_keys.add(chunk_key)
                collected_chunks.append(chunk)

        collected_chunks.sort(key=lambda chunk: chunk.score, reverse=True)
        return collected_chunks[:20]
