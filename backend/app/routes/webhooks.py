import json
import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.db.session import get_db_session
from app.models.enums import IndexingStatus
from app.models.repository import Repository
from app.models.schemas import WebhookSyncResponse
from app.services.github_service import GitHubService
from app.services.indexing_jobs import schedule_indexing_job


router = APIRouter(prefix="/webhooks", tags=["webhooks"])


@router.post("/github", response_model=WebhookSyncResponse)
async def handle_github_webhook(
    request: Request,
    session: AsyncSession = Depends(get_db_session),
) -> WebhookSyncResponse:
    settings = get_settings()
    if not settings.github_webhook_secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="GitHub webhook secret is not configured.",
        )

    payload_bytes = await request.body()
    github_service = GitHubService()
    signature_header = request.headers.get("X-Hub-Signature-256")
    if not github_service.verify_webhook_signature(payload_bytes, signature_header):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid GitHub webhook signature.")

    try:
        payload = json.loads(payload_bytes.decode("utf-8"))
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid webhook payload.") from exc

    event = request.headers.get("X-GitHub-Event", "").strip().lower()
    if event == "ping":
        return WebhookSyncResponse(
            event="ping",
            action="acknowledged",
            message="GitHub webhook handshake acknowledged.",
        )

    if event == "push":
        return await _handle_push_event(session, github_service, payload)

    if event == "repository":
        return await _handle_repository_event(session, github_service, payload)

    return WebhookSyncResponse(
        event=event or "unknown",
        action="ignored",
        message="Webhook event ignored.",
    )


async def _handle_push_event(
    session: AsyncSession,
    github_service: GitHubService,
    payload: dict,
) -> WebhookSyncResponse:
    if payload.get("deleted"):
        return WebhookSyncResponse(
            event="push",
            action="ignored",
            message="Branch deletion events do not trigger reindexing.",
        )

    repository_url = github_service.normalize_repository_url(str(payload.get("repository", {}).get("html_url", "")))
    branch_name = str(payload.get("ref", "")).removeprefix("refs/heads/")
    repository_default_branch = str(payload.get("repository", {}).get("default_branch", "")).strip()
    tracked_repositories = await _find_tracked_repositories_for_branch(
        session,
        repository_url=repository_url,
        branch_name=branch_name,
        repository_default_branch=repository_default_branch,
    )

    if not tracked_repositories:
        return WebhookSyncResponse(
            event="push",
            action="ignored",
            message="No indexed repositories are tracking this branch.",
        )

    change_map = _build_push_change_map(payload.get("commits", []))
    changed_paths = [path for path, change_type in change_map.items() if change_type == "changed"]
    removed_paths = [path for path, change_type in change_map.items() if change_type == "removed"]
    target_commit_sha = str(payload.get("after", "")).strip() or None

    queued_repository_ids: list[uuid.UUID] = []
    skipped_repository_ids: list[uuid.UUID] = []
    for repository in tracked_repositories:
        if repository.indexing_status in {IndexingStatus.QUEUED.value, IndexingStatus.INDEXING.value}:
            skipped_repository_ids.append(repository.id)
            continue

        repository.indexing_status = IndexingStatus.QUEUED.value
        repository.last_error = None
        queued_repository_ids.append(repository.id)

    await session.commit()

    for repository_id in queued_repository_ids:
        schedule_indexing_job(
            repository_id,
            force_reindex=False,
            changed_paths=changed_paths,
            removed_paths=removed_paths,
            target_commit_sha=target_commit_sha,
        )

    return WebhookSyncResponse(
        event="push",
        action="queued",
        queued_repository_ids=queued_repository_ids,
        skipped_repository_ids=skipped_repository_ids,
        message=f"Queued incremental sync for {len(queued_repository_ids)} tracked repositories.",
    )


async def _handle_repository_event(
    session: AsyncSession,
    github_service: GitHubService,
    payload: dict,
) -> WebhookSyncResponse:
    action = str(payload.get("action", "")).strip().lower()
    previous_default_branch = str(payload.get("changes", {}).get("default_branch", {}).get("from", "")).strip()
    new_default_branch = str(payload.get("repository", {}).get("default_branch", "")).strip()

    if action != "edited" or not previous_default_branch or not new_default_branch:
        return WebhookSyncResponse(
            event="repository",
            action="ignored",
            message="Repository event does not affect tracked branch state.",
        )

    repository_url = github_service.normalize_repository_url(str(payload.get("repository", {}).get("html_url", "")))
    result = await session.execute(
        select(Repository).where(
            Repository.repository_url == repository_url,
            or_(
                Repository.default_branch == previous_default_branch,
                Repository.default_branch.is_(None),
            ),
        )
    )
    repositories = list(result.scalars().all())

    if not repositories:
        return WebhookSyncResponse(
            event="repository",
            action="ignored",
            message="No tracked repositories follow the default branch for this repo.",
        )

    queued_repository_ids: list[uuid.UUID] = []
    skipped_repository_ids: list[uuid.UUID] = []
    for repository in repositories:
        repository.default_branch = new_default_branch
        if repository.indexing_status in {IndexingStatus.QUEUED.value, IndexingStatus.INDEXING.value}:
            skipped_repository_ids.append(repository.id)
            continue

        repository.indexing_status = IndexingStatus.QUEUED.value
        repository.last_error = None
        queued_repository_ids.append(repository.id)

    await session.commit()

    for repository_id in queued_repository_ids:
        schedule_indexing_job(repository_id, force_reindex=False)

    return WebhookSyncResponse(
        event="repository",
        action="default_branch_changed",
        queued_repository_ids=queued_repository_ids,
        skipped_repository_ids=skipped_repository_ids,
        message=f"Queued branch-sync reindex for {len(queued_repository_ids)} tracked repositories.",
    )


async def _find_tracked_repositories_for_branch(
    session: AsyncSession,
    *,
    repository_url: str,
    branch_name: str,
    repository_default_branch: str,
) -> list[Repository]:
    branch_filters = [Repository.default_branch == branch_name]
    if branch_name == repository_default_branch:
        branch_filters.append(Repository.default_branch.is_(None))

    result = await session.execute(
        select(Repository).where(
            Repository.repository_url == repository_url,
            or_(*branch_filters),
        )
    )
    return list(result.scalars().all())


def _build_push_change_map(commits: list[dict]) -> dict[str, str]:
    change_map: dict[str, str] = {}
    for commit in commits:
        for path in commit.get("added", []):
            normalized_path = _normalize_webhook_path(path)
            if normalized_path:
                change_map[normalized_path] = "changed"

        for path in commit.get("modified", []):
            normalized_path = _normalize_webhook_path(path)
            if normalized_path:
                change_map[normalized_path] = "changed"

        for path in commit.get("removed", []):
            normalized_path = _normalize_webhook_path(path)
            if normalized_path:
                change_map[normalized_path] = "removed"

    return change_map


def _normalize_webhook_path(path: str) -> str:
    normalized = str(path).strip().replace("\\", "/").lstrip("./")
    if not normalized or normalized.startswith("../") or "/../" in normalized:
        return ""
    return normalized
