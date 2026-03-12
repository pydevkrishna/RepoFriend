import hashlib
import logging
import tempfile
import uuid
from datetime import datetime, timezone
from pathlib import Path

from qdrant_client import models
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.db.qdrant import get_qdrant_client
from app.models.enums import IndexingStatus
from app.models.repository import Repository
from app.services.embedding_service import HuggingFaceEmbeddingService
from app.services.github_service import GitHubService
from app.utils.chunking import CodeChunk, chunk_repository_file
from app.utils.file_filters import iter_repository_files, should_skip_directory, should_skip_file


logger = logging.getLogger(__name__)

RATE_LIMIT_ERROR_MESSAGE = "Rate limit reached. Please come back tomorrow and try again."


class IngestionService:
    def __init__(self, github_access_token: str | None = None) -> None:
        self.settings = get_settings()
        self.github_service = GitHubService(access_token=github_access_token)
        self.embedding_service = HuggingFaceEmbeddingService()
        self.qdrant_client = get_qdrant_client()

    async def index_repository(
        self,
        session: AsyncSession,
        repository: Repository,
        force_reindex: bool = False,
        changed_paths: list[str] | None = None,
        removed_paths: list[str] | None = None,
        target_commit_sha: str | None = None,
    ) -> dict[str, int]:
        repository.indexing_status = IndexingStatus.INDEXING.value
        repository.indexing_progress = 0
        repository.last_error = None
        await session.commit()
        await session.refresh(repository)

        try:
            changed_paths = self._normalize_relative_paths(changed_paths)
            removed_paths = self._normalize_relative_paths(removed_paths)
            file_count = 0
            chunk_count = 0
            impacted_paths: set[str] = set()
            incremental_mode = not force_reindex and bool(repository.last_indexed_commit_sha)
            indexed_any_chunks = False
            deleted_existing_vectors = incremental_mode

            with tempfile.TemporaryDirectory(prefix="repofriend-") as temporary_dir:
                repo_dir = await self.github_service.clone_repository(
                    repository_url=repository.repository_url,
                    target_dir=temporary_dir,
                    branch=repository.default_branch,
                )
                head_commit_sha = await self.github_service.get_head_commit_sha(repo_dir)

                if target_commit_sha and target_commit_sha != head_commit_sha:
                    changed_paths = []
                    removed_paths = []

                if incremental_mode and not changed_paths and not removed_paths:
                    comparison_delta = await self._resolve_incremental_delta(repository, head_commit_sha)
                    if comparison_delta is None:
                        incremental_mode = False
                    else:
                        changed_paths = comparison_delta["changed_paths"]
                        removed_paths = comparison_delta["removed_paths"]

                if incremental_mode:
                    impacted_paths = set(changed_paths) | set(removed_paths)
                    if impacted_paths:
                        await self._delete_vectors_for_files(repository.id, impacted_paths)
                    candidate_files = self._resolve_changed_files(repo_dir, changed_paths)
                else:
                    candidate_files = list(
                        iter_repository_files(
                            repo_dir,
                            max_file_size_bytes=self.settings.max_file_size_bytes,
                        )
                    )

                total_candidate_files = len(candidate_files)
                await self._update_indexing_progress(session, repository, 0 if total_candidate_files else 100)

                for file_index, file_path in enumerate(candidate_files, start=1):
                    file_chunks = chunk_repository_file(repo_root=repo_dir, file_path=file_path)
                    if file_chunks:
                        if not deleted_existing_vectors:
                            await self._delete_existing_vectors(repository_id=repository.id)
                            deleted_existing_vectors = True

                        file_count += 1
                        chunk_count += len(file_chunks)
                        indexed_any_chunks = True
                        await self._upsert_chunks(repository_id=repository.id, chunks=file_chunks)

                    progress_value = min(99, int((file_index / total_candidate_files) * 100)) if total_candidate_files else 100
                    await self._update_indexing_progress(session, repository, progress_value)

            if not indexed_any_chunks and not incremental_mode:
                raise RuntimeError("No indexable text chunks were generated from the repository.")

            repository.indexing_status = IndexingStatus.COMPLETED.value
            repository.indexed_at = datetime.now(timezone.utc)
            repository.last_indexed_commit_sha = head_commit_sha
            repository.indexing_progress = 100
            repository.last_error = None
            await session.commit()

            logger.info(
                "Indexed repository_id=%s mode=%s files=%s chunks=%s impacted_files=%s",
                repository.id,
                "incremental" if incremental_mode else "full",
                file_count,
                chunk_count,
                len(impacted_paths),
            )
            return {
                "file_count": file_count,
                "chunk_count": chunk_count,
                "impacted_file_count": len(impacted_paths),
            }
        except Exception as exc:
            repository.indexing_status = IndexingStatus.FAILED.value
            repository.last_error = self._format_indexing_error(exc)
            await session.commit()
            raise

    async def _delete_existing_vectors(self, repository_id: uuid.UUID) -> None:
        repo_filter = models.Filter(
            must=[
                models.FieldCondition(
                    key="repo_id",
                    match=models.MatchValue(value=str(repository_id)),
                )
            ]
        )
        await self.qdrant_client.delete(
            collection_name=self.settings.qdrant_collection_name,
            points_selector=models.FilterSelector(filter=repo_filter),
            wait=True,
        )

    async def _delete_vectors_for_files(self, repository_id: uuid.UUID, file_paths: set[str]) -> None:
        for file_path in sorted(file_paths):
            file_filter = models.Filter(
                must=[
                    models.FieldCondition(
                        key="repo_id",
                        match=models.MatchValue(value=str(repository_id)),
                    ),
                    models.FieldCondition(
                        key="file_path",
                        match=models.MatchValue(value=file_path),
                    ),
                ]
            )
            await self.qdrant_client.delete(
                collection_name=self.settings.qdrant_collection_name,
                points_selector=models.FilterSelector(filter=file_filter),
                wait=True,
            )

    async def _upsert_chunks(self, repository_id: uuid.UUID, chunks: list[CodeChunk]) -> None:
        batch_size = self.settings.embedding_batch_size
        for offset in range(0, len(chunks), batch_size):
            batch = chunks[offset : offset + batch_size]
            vectors = await self.embedding_service.embed_documents([chunk.content for chunk in batch])
            points = [self._build_point(repository_id, chunk, vector) for chunk, vector in zip(batch, vectors, strict=True)]

            await self.qdrant_client.upsert(
                collection_name=self.settings.qdrant_collection_name,
                points=points,
                wait=True,
            )

    async def _update_indexing_progress(
        self,
        session: AsyncSession,
        repository: Repository,
        progress_value: int,
    ) -> None:
        normalized_progress = max(0, min(100, progress_value))
        if normalized_progress == repository.indexing_progress:
            return

        repository.indexing_progress = normalized_progress
        await session.commit()

    def _build_point(self, repository_id: uuid.UUID, chunk: CodeChunk, vector: list[float]) -> models.PointStruct:
        identifier = hashlib.sha1(
            f"{repository_id}:{chunk.file_path}:{chunk.function_name}:{chunk.start_line}:{chunk.end_line}".encode(
                "utf-8"
            )
        ).hexdigest()

        return models.PointStruct(
            id=str(uuid.uuid5(uuid.NAMESPACE_URL, identifier)),
            vector=vector,
            payload={
                "repo_id": str(repository_id),
                "file_path": chunk.file_path,
                "function_name": chunk.function_name,
                "language": chunk.language,
                "start_line": chunk.start_line,
                "end_line": chunk.end_line,
                "content": chunk.content,
            },
        )

    async def _resolve_incremental_delta(
        self,
        repository: Repository,
        head_commit_sha: str,
    ) -> dict[str, list[str]] | None:
        last_indexed_commit_sha = repository.last_indexed_commit_sha
        if not last_indexed_commit_sha or last_indexed_commit_sha == head_commit_sha:
            return {"changed_paths": [], "removed_paths": []}

        try:
            comparison = await self.github_service.compare_refs(
                repository.repository_url,
                last_indexed_commit_sha,
                head_commit_sha,
            )
        except RuntimeError:
            logger.warning(
                "Falling back to full reindex because incremental comparison failed for repository_id=%s",
                repository.id,
            )
            return None

        return self._extract_changed_and_removed_paths(comparison.get("files", []))

    def _extract_changed_and_removed_paths(self, files: list[dict]) -> dict[str, list[str]]:
        changed_paths: list[str] = []
        removed_paths: list[str] = []
        seen_changed: set[str] = set()
        seen_removed: set[str] = set()

        for file in files:
            current_path = self._normalize_relative_path(str(file.get("filename", "")))
            previous_path = self._normalize_relative_path(str(file.get("previous_filename", "")))
            status = str(file.get("status", "modified")).lower()

            if status == "removed":
                if current_path and current_path not in seen_removed:
                    seen_removed.add(current_path)
                    removed_paths.append(current_path)
                continue

            if status == "renamed" and previous_path and previous_path not in seen_removed:
                seen_removed.add(previous_path)
                removed_paths.append(previous_path)

            if current_path and current_path not in seen_changed:
                seen_changed.add(current_path)
                changed_paths.append(current_path)

        return {"changed_paths": changed_paths, "removed_paths": removed_paths}

    def _resolve_changed_files(self, repo_dir: Path, changed_paths: list[str]) -> list[Path]:
        resolved_files: list[Path] = []
        seen_paths: set[str] = set()

        for relative_path in changed_paths:
            if relative_path in seen_paths:
                continue
            seen_paths.add(relative_path)

            file_path = repo_dir / relative_path
            if not self._should_index_file(repo_dir, file_path):
                continue
            resolved_files.append(file_path)

        return resolved_files

    def _should_index_file(self, repo_dir: Path, file_path: Path) -> bool:
        try:
            relative_path = file_path.relative_to(repo_dir)
        except ValueError:
            return False

        if any(should_skip_directory(part) for part in relative_path.parts[:-1]):
            return False

        return not should_skip_file(file_path, max_file_size_bytes=self.settings.max_file_size_bytes)

    def _normalize_relative_paths(self, paths: list[str] | None) -> list[str]:
        if not paths:
            return []

        normalized_paths: list[str] = []
        seen_paths: set[str] = set()
        for path in paths:
            normalized_path = self._normalize_relative_path(path)
            if not normalized_path or normalized_path in seen_paths:
                continue

            seen_paths.add(normalized_path)
            normalized_paths.append(normalized_path)

        return normalized_paths

    def _normalize_relative_path(self, path: str) -> str:
        normalized = path.strip().replace("\\", "/").lstrip("./")
        if not normalized or normalized.startswith("../") or "/../" in normalized:
            return ""
        return normalized

    def _format_indexing_error(self, exc: Exception) -> str:
        error_text = str(exc)
        normalized_error = error_text.lower()

        if "429" in error_text and any(
            marker in normalized_error for marker in ("resource_exhausted", "quota", "rate limit")
        ):
            return RATE_LIMIT_ERROR_MESSAGE

        return error_text[:2000]
