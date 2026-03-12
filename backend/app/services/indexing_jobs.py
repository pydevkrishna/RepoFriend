import asyncio
import logging
import uuid

from app.db.session import AsyncSessionFactory
from app.models.repository import Repository
from app.services.ingestion_service import IngestionService


logger = logging.getLogger(__name__)


async def run_indexing_job(
    repository_id: uuid.UUID,
    *,
    force_reindex: bool,
    changed_paths: list[str] | None = None,
    removed_paths: list[str] | None = None,
    target_commit_sha: str | None = None,
    github_access_token: str | None = None,
) -> None:
    async with AsyncSessionFactory() as session:
        repository = await session.get(Repository, repository_id)
        if repository is None:
            logger.warning("Skipping indexing job because repository %s no longer exists.", repository_id)
            return

        service = IngestionService(github_access_token=github_access_token)
        try:
            await service.index_repository(
                session=session,
                repository=repository,
                force_reindex=force_reindex,
                changed_paths=changed_paths,
                removed_paths=removed_paths,
                target_commit_sha=target_commit_sha,
            )
        except Exception:
            logger.exception("Repository indexing failed for repository_id=%s", repository_id)


def schedule_indexing_job(
    repository_id: uuid.UUID,
    *,
    force_reindex: bool,
    changed_paths: list[str] | None = None,
    removed_paths: list[str] | None = None,
    target_commit_sha: str | None = None,
    github_access_token: str | None = None,
) -> None:
    asyncio.create_task(
        run_indexing_job(
            repository_id,
            force_reindex=force_reindex,
            changed_paths=changed_paths,
            removed_paths=removed_paths,
            target_commit_sha=target_commit_sha,
            github_access_token=github_access_token,
        )
    )
