import uuid
from datetime import datetime, timezone

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.conversation import Conversation, ConversationMessage
from app.models.enums import IndexingStatus
from app.models.repository import Repository
from app.models.schemas import SourceReference


class ConversationService:
    async def list_conversations(self, session: AsyncSession, user_id: str) -> list[Conversation]:
        result = await session.execute(
            select(Conversation)
            .where(Conversation.user_id == user_id)
            .order_by(Conversation.updated_at.desc().nullslast(), Conversation.created_at.desc())
        )
        return list(result.scalars().all())

    async def get_conversation(
        self,
        session: AsyncSession,
        user_id: str,
        conversation_id: uuid.UUID | str,
    ) -> Conversation | None:
        return await session.scalar(
            select(Conversation).where(
                Conversation.id == conversation_id,
                Conversation.user_id == user_id,
            )
        )

    async def get_messages(self, session: AsyncSession, conversation_id: uuid.UUID) -> list[ConversationMessage]:
        result = await session.execute(
            select(ConversationMessage)
            .where(ConversationMessage.conversation_id == conversation_id)
            .order_by(ConversationMessage.created_at.asc(), ConversationMessage.id.asc())
        )
        return list(result.scalars().all())

    async def clear_conversations(self, session: AsyncSession, user_id: str) -> int:
        result = await session.execute(delete(Conversation).where(Conversation.user_id == user_id))
        await session.commit()
        return int(result.rowcount or 0)

    async def resolve_repositories(
        self,
        session: AsyncSession,
        user_id: str,
        repository_ids: list[uuid.UUID | str],
    ) -> list[Repository]:
        normalized_ids = [uuid.UUID(str(repository_id)) for repository_id in dict.fromkeys(repository_ids)]
        if not normalized_ids:
            raise ValueError("Select at least one indexed repository.")

        result = await session.execute(
            select(Repository).where(
                Repository.user_id == user_id,
                Repository.id.in_(normalized_ids),
            )
        )
        repository_map = {repository.id: repository for repository in result.scalars().all()}

        missing_ids = [repository_id for repository_id in normalized_ids if repository_id not in repository_map]
        if missing_ids:
            raise ValueError("One or more selected repositories could not be found.")

        repositories = [repository_map[repository_id] for repository_id in normalized_ids]
        if any(repository.indexing_status != IndexingStatus.COMPLETED.value for repository in repositories):
            raise RuntimeError("All selected repositories must finish indexing before chat is available.")

        return repositories

    async def create_conversation(
        self,
        session: AsyncSession,
        user_id: str,
        repositories: list[Repository],
        initial_question: str,
    ) -> Conversation:
        conversation = Conversation(
            user_id=user_id,
            title=self._build_title(repositories, initial_question),
            repository_ids=[str(repository.id) for repository in repositories],
        )
        session.add(conversation)
        await session.flush()
        return conversation

    async def append_exchange(
        self,
        session: AsyncSession,
        conversation: Conversation,
        question: str,
        answer: str,
        sources: list[SourceReference],
    ) -> None:
        session.add(
            ConversationMessage(
                conversation_id=conversation.id,
                role="user",
                content=question,
                sources=[],
            )
        )
        session.add(
            ConversationMessage(
                conversation_id=conversation.id,
                role="assistant",
                content=answer,
                sources=[source.model_dump(mode="json") for source in sources],
            )
        )
        conversation.updated_at = datetime.now(timezone.utc)
        await session.commit()
        await session.refresh(conversation)

    def _build_title(self, repositories: list[Repository], question: str) -> str:
        workspace_label = repositories[0].repo_name if len(repositories) == 1 else f"{repositories[0].repo_name} +{len(repositories) - 1}"
        normalized_question = " ".join(question.strip().split())
        if len(normalized_question) > 72:
            normalized_question = f"{normalized_question[:69].rstrip()}..."
        return f"{workspace_label}: {normalized_question}"
