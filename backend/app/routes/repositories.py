import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.firebase_verify import get_current_user
from app.db.session import get_db_session
from app.models.enums import IndexingStatus
from app.models.repository import Repository
from app.models.repository_summary import RepositorySummary
from app.models.schemas import (
    AuthenticatedUser,
    ChangeAnalysisRequest,
    ChangeAnalysisResponse,
    CodeReviewResponse,
    CommitReviewRequest,
    IndexRepositoryRequest,
    IndexRepositoryResponse,
    PullRequestReviewRequest,
    RepositoryRead,
    RepositorySummaryRead,
)
from app.services.analysis_service import RepositoryAnalysisService
from app.services.github_service import GitHubService
from app.services.indexing_jobs import schedule_indexing_job
from app.services.summary_service import RepositorySummaryService

router = APIRouter(prefix="/repositories", tags=["repositories"])
ACTIVE_INDEXING_STATUSES = {IndexingStatus.QUEUED.value, IndexingStatus.INDEXING.value}
MAX_DAILY_REPOSITORY_INDEXES = 2


@router.get("", response_model=list[RepositoryRead])
async def list_repositories(
    session: AsyncSession = Depends(get_db_session),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> list[RepositoryRead]:
    statement = (
        select(Repository)
        .where(Repository.user_id == current_user.uid)
        .order_by(Repository.updated_at.desc().nullslast(), Repository.created_at.desc())
    )
    result = await session.execute(statement)
    repositories = result.scalars().all()
    return [RepositoryRead.model_validate(repository) for repository in _deduplicate_repositories(repositories)]


async def _get_user_repository(
    session: AsyncSession,
    user_id: str,
    repository_id: uuid.UUID,
) -> Repository:
    repository = await session.scalar(
        select(Repository).where(
            Repository.id == repository_id,
            Repository.user_id == user_id,
        )
    )
    if repository is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Repository not found.")

    return repository


def _normalize_repository_url(repository_url: str) -> str:
    return repository_url.strip().lower()


def _deduplicate_repositories(repositories: list[Repository]) -> list[Repository]:
    deduplicated_repositories: list[Repository] = []
    seen_repository_urls: set[str] = set()

    for repository in repositories:
        repository_key = _normalize_repository_url(repository.repository_url)
        if repository_key in seen_repository_urls:
            continue

        seen_repository_urls.add(repository_key)
        deduplicated_repositories.append(repository)

    return deduplicated_repositories


async def _get_existing_repository_for_url(
    session: AsyncSession,
    user_id: str,
    repository_url: str,
) -> Repository | None:
    result = await session.execute(
        select(Repository)
        .where(
            Repository.user_id == user_id,
            Repository.repository_url == repository_url,
        )
        .order_by(Repository.updated_at.desc().nullslast(), Repository.created_at.desc())
    )
    repositories = result.scalars().all()
    if not repositories:
        return None

    return _deduplicate_repositories(repositories)[0]


async def _get_active_repository(session: AsyncSession, user_id: str) -> Repository | None:
    return await session.scalar(
        select(Repository)
        .where(
            Repository.user_id == user_id,
            Repository.indexing_status.in_(ACTIVE_INDEXING_STATUSES),
        )
        .order_by(Repository.updated_at.desc().nullslast(), Repository.created_at.desc())
    )


async def _get_repositories_indexed_today(session: AsyncSession, user_id: str) -> set[str]:
    start_of_day = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    result = await session.execute(
        select(Repository)
        .where(
            Repository.user_id == user_id,
            or_(
                Repository.created_at >= start_of_day,
                Repository.updated_at >= start_of_day,
            ),
        )
        .order_by(Repository.updated_at.desc().nullslast(), Repository.created_at.desc())
    )
    repositories = _deduplicate_repositories(result.scalars().all())
    return {_normalize_repository_url(repository.repository_url) for repository in repositories}


@router.post("/index-repo", response_model=IndexRepositoryResponse, status_code=status.HTTP_202_ACCEPTED)
async def index_repository(
    payload: IndexRepositoryRequest,
    session: AsyncSession = Depends(get_db_session),
    current_user: AuthenticatedUser = Depends(get_current_user),
    github_access_token: str | None = Header(default=None, alias="X-GitHub-Access-Token"),
) -> IndexRepositoryResponse:
    github_service = GitHubService()

    try:
        normalized_url = github_service.normalize_repository_url(payload.repository_url)
        repo_name, repo_full_name = github_service.extract_repository_names(normalized_url)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc

    existing_repository = await _get_existing_repository_for_url(
        session,
        current_user.uid,
        normalized_url,
    )
    active_repository = await _get_active_repository(session, current_user.uid)

    if active_repository and active_repository.repository_url == normalized_url:
        existing_repository = active_repository

    if existing_repository and existing_repository.indexing_status in ACTIVE_INDEXING_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Repository indexing is already in progress.",
        )

    if active_repository and active_repository.repository_url != normalized_url:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Another repository is already indexing. Wait for it to finish before starting a new one.",
        )

    repositories_indexed_today = await _get_repositories_indexed_today(session, current_user.uid)
    normalized_repository_key = _normalize_repository_url(normalized_url)
    if (
        normalized_repository_key not in repositories_indexed_today
        and len(repositories_indexed_today) >= MAX_DAILY_REPOSITORY_INDEXES
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You can index up to 2 repositories per day. Come back tomorrow to add another one.",
        )

    resolved_branch = payload.branch or (existing_repository.default_branch if existing_repository else None)

    repository = existing_repository or Repository(
        user_id=current_user.uid,
        repo_name=repo_name,
        repo_full_name=repo_full_name,
        repository_url=normalized_url,
        default_branch=resolved_branch,
    )

    repository.repo_name = repo_name
    repository.repo_full_name = repo_full_name
    repository.repository_url = normalized_url
    repository.default_branch = resolved_branch
    repository.indexing_status = IndexingStatus.QUEUED.value
    repository.indexing_progress = 0
    repository.last_error = None

    if existing_repository is None:
        session.add(repository)

    await session.commit()
    await session.refresh(repository)

    schedule_indexing_job(
        repository.id,
        force_reindex=payload.force_reindex,
        github_access_token=github_access_token,
    )

    return IndexRepositoryResponse(
        message="Repository indexing started.",
        repository=RepositoryRead.model_validate(repository),
    )


@router.get("/{repository_id}/summary", response_model=RepositorySummaryRead)
async def get_repository_summary(
    repository_id: uuid.UUID,
    session: AsyncSession = Depends(get_db_session),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> RepositorySummaryRead:
    repository = await _get_user_repository(session, current_user.uid, repository_id)
    summary = await session.scalar(
        select(RepositorySummary).where(RepositorySummary.repository_id == repository.id)
    )
    if summary is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Repository summary not generated yet.")

    return RepositorySummaryRead.model_validate(summary)


@router.post("/{repository_id}/summary", response_model=RepositorySummaryRead)
async def generate_repository_summary(
    repository_id: uuid.UUID,
    refresh: bool = Query(default=False),
    session: AsyncSession = Depends(get_db_session),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> RepositorySummaryRead:
    repository = await _get_user_repository(session, current_user.uid, repository_id)
    if repository.indexing_status != IndexingStatus.COMPLETED.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Repository summary is available only after indexing completes.",
        )

    summary_service = RepositorySummaryService()
    summary = await summary_service.get_summary(session, repository, refresh=refresh)
    return RepositorySummaryRead.model_validate(summary)


@router.post("/{repository_id}/analyze-changes", response_model=ChangeAnalysisResponse)
async def analyze_repository_changes(
    repository_id: uuid.UUID,
    payload: ChangeAnalysisRequest,
    session: AsyncSession = Depends(get_db_session),
    current_user: AuthenticatedUser = Depends(get_current_user),
    github_access_token: str | None = Header(default=None, alias="X-GitHub-Access-Token"),
) -> ChangeAnalysisResponse:
    repository = await _get_user_repository(session, current_user.uid, repository_id)
    analysis_service = RepositoryAnalysisService(github_access_token=github_access_token)

    try:
        return await analysis_service.analyze_changes(repository, payload)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc


@router.post("/{repository_id}/review-pr", response_model=CodeReviewResponse)
async def review_pull_request(
    repository_id: uuid.UUID,
    payload: PullRequestReviewRequest,
    session: AsyncSession = Depends(get_db_session),
    current_user: AuthenticatedUser = Depends(get_current_user),
    github_access_token: str | None = Header(default=None, alias="X-GitHub-Access-Token"),
) -> CodeReviewResponse:
    repository = await _get_user_repository(session, current_user.uid, repository_id)
    analysis_service = RepositoryAnalysisService(github_access_token=github_access_token)

    try:
        return await analysis_service.review_pull_request(repository, payload.pull_request_number)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc


@router.post("/{repository_id}/review-commit", response_model=CodeReviewResponse)
async def review_commit(
    repository_id: uuid.UUID,
    payload: CommitReviewRequest,
    session: AsyncSession = Depends(get_db_session),
    current_user: AuthenticatedUser = Depends(get_current_user),
    github_access_token: str | None = Header(default=None, alias="X-GitHub-Access-Token"),
) -> CodeReviewResponse:
    repository = await _get_user_repository(session, current_user.uid, repository_id)
    analysis_service = RepositoryAnalysisService(github_access_token=github_access_token)

    try:
        return await analysis_service.review_commit(repository, payload.commit_sha)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

