import uuid

from qdrant_client import models

from app.config import get_settings
from app.db.qdrant import get_qdrant_client
from app.models.repository import Repository
from app.models.schemas import RetrievedChunk
from app.services.embedding_service import HuggingFaceEmbeddingService


class RetrievalService:
    def __init__(self) -> None:
        self.settings = get_settings()
        self.embedding_service = HuggingFaceEmbeddingService()
        self.qdrant_client = get_qdrant_client()

    async def retrieve(self, repositories: list[Repository], question: str, top_k: int = 15) -> list[RetrievedChunk]:
        if not repositories:
            return []

        query_vector = await self.embedding_service.embed_query(question)
        chunks: list[RetrievedChunk] = []
        for repository in repositories:
            repo_filter = models.Filter(
                must=[
                    models.FieldCondition(
                        key="repo_id",
                        match=models.MatchValue(value=str(repository.id)),
                    )
                ]
            )

            result = await self.qdrant_client.query_points(
                collection_name=self.settings.qdrant_collection_name,
                query=query_vector,
                query_filter=repo_filter,
                with_payload=True,
                limit=top_k,
            )

            for point in result.points:
                payload = point.payload or {}
                content = str(payload.get("content", "")).strip()
                if not content:
                    continue

                chunks.append(
                    RetrievedChunk(
                        repository_id=repository.id,
                        repository_name=repository.repo_full_name or repository.repo_name,
                        file_path=str(payload.get("file_path", "")),
                        function_name=payload.get("function_name") or None,
                        language=str(payload.get("language", "text")),
                        score=float(point.score or 0.0),
                        start_line=payload.get("start_line"),
                        end_line=payload.get("end_line"),
                        content=content,
                    )
                )

        chunks.sort(key=lambda chunk: chunk.score, reverse=True)
        return chunks[:top_k]

    def build_context(self, chunks: list[RetrievedChunk]) -> str:
        sections: list[str] = []
        for chunk in chunks:
            symbol = chunk.function_name or "module"
            line_range = ""
            if chunk.start_line and chunk.end_line:
                line_range = f" | LINES: {chunk.start_line}-{chunk.end_line}"
            repository_label = f" | REPOSITORY: {chunk.repository_name}" if chunk.repository_name else ""

            sections.append(
                "\n".join(
                    [
                        f"--- FILE: {chunk.file_path} | SYMBOL: {symbol} | LANGUAGE: {chunk.language}{repository_label}{line_range} ---",
                        chunk.content,
                    ]
                )
            )

        return "\n\n".join(sections)
