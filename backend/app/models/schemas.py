import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import IndexingStatus


class AuthenticatedUser(BaseModel):
    uid: str
    email: str | None = None
    name: str | None = None


class HealthResponse(BaseModel):
    status: str
    environment: str


class RepositoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: str
    repo_name: str
    repo_full_name: str | None
    repository_url: str
    default_branch: str | None
    last_indexed_commit_sha: str | None
    indexing_status: IndexingStatus
    indexing_progress: int
    indexed_at: datetime | None
    last_error: str | None
    created_at: datetime
    updated_at: datetime | None


class IndexRepositoryRequest(BaseModel):
    repository_url: str = Field(..., description="GitHub repository URL or owner/repo slug.")
    branch: str | None = Field(default=None, description="Optional branch to index.")
    force_reindex: bool = Field(default=False, description="Delete old vectors before re-indexing.")


class IndexRepositoryResponse(BaseModel):
    message: str
    repository: RepositoryRead


class SourceReference(BaseModel):
    repository_id: uuid.UUID | None = None
    repository_name: str | None = None
    file_path: str
    function_name: str | None = None
    language: str
    score: float
    start_line: int | None = None
    end_line: int | None = None


class RetrievedChunk(SourceReference):
    content: str

    def as_source_reference(self) -> SourceReference:
        return SourceReference.model_validate(self.model_dump(exclude={"content"}))


class SummaryModule(BaseModel):
    name: str
    file_path: str
    purpose: str


class SummaryEntryPoint(BaseModel):
    name: str
    file_path: str
    reason: str


class SummaryFile(BaseModel):
    file_path: str
    reason: str


class RepositorySummaryPayload(BaseModel):
    architecture_overview: str
    tech_stack: list[str] = Field(default_factory=list)
    key_modules: list[SummaryModule] = Field(default_factory=list)
    entry_points: list[SummaryEntryPoint] = Field(default_factory=list)
    important_files: list[SummaryFile] = Field(default_factory=list)


class RepositorySummaryRead(RepositorySummaryPayload):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    repository_id: uuid.UUID
    generated_at: datetime
    updated_at: datetime | None


class ComparedCommit(BaseModel):
    sha: str
    message: str
    author_name: str | None = None
    committed_at: str | None = None
    url: str | None = None


class ChangedFile(BaseModel):
    file_path: str
    status: str
    additions: int
    deletions: int
    patch_excerpt: str | None = None


class ChangeAnalysisRequest(BaseModel):
    base_ref: str | None = None
    head_ref: str | None = None
    pull_request_number: int | None = Field(default=None, ge=1)


class ChangeAnalysisResponse(BaseModel):
    repository_id: uuid.UUID
    title: str
    summary: str
    base_ref: str
    head_ref: str
    pull_request_number: int | None = None
    commit_count: int
    commits: list[ComparedCommit]
    files: list[ChangedFile]


class PullRequestReviewRequest(BaseModel):
    pull_request_number: int = Field(..., ge=1)


class CommitReviewRequest(BaseModel):
    commit_sha: str = Field(..., min_length=7, max_length=64)


class CodeReviewResponse(BaseModel):
    repository_id: uuid.UUID
    title: str
    review: str
    pull_request_number: int | None = None
    commit_sha: str | None = None
    files: list[ChangedFile]


class WebhookSyncResponse(BaseModel):
    event: str
    action: str
    queued_repository_ids: list[uuid.UUID] = Field(default_factory=list)
    skipped_repository_ids: list[uuid.UUID] = Field(default_factory=list)
    message: str


class ConversationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: str
    title: str
    repository_ids: list[uuid.UUID]
    created_at: datetime
    updated_at: datetime | None


class ConversationMessageRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    conversation_id: uuid.UUID
    role: Literal["user", "assistant"]
    content: str
    sources: list[SourceReference] = Field(default_factory=list)
    created_at: datetime


class ConversationDetailRead(BaseModel):
    conversation: ConversationRead
    messages: list[ConversationMessageRead]


class ConversationClearResponse(BaseModel):
    message: str
    deleted_count: int


class ChatRequest(BaseModel):
    repository_id: uuid.UUID | None = None
    repository_ids: list[uuid.UUID] = Field(default_factory=list)
    conversation_id: uuid.UUID | None = None
    question: str = Field(..., min_length=3)
    top_k: int = Field(default=15, ge=1, le=25)


class ChatResponse(BaseModel):
    conversation: ConversationRead
    repository_ids: list[uuid.UUID]
    answer: str
    sources: list[SourceReference]

