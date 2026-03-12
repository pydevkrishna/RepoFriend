import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.firebase_verify import get_current_user
from app.db.session import get_db_session
from app.models.schemas import (
    AuthenticatedUser,
    ConversationClearResponse,
    ConversationDetailRead,
    ConversationMessageRead,
    ConversationRead,
)
from app.services.conversation_service import ConversationService


router = APIRouter(prefix="/conversations", tags=["conversations"])


@router.get("", response_model=list[ConversationRead])
async def list_conversations(
    session: AsyncSession = Depends(get_db_session),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> list[ConversationRead]:
    service = ConversationService()
    conversations = await service.list_conversations(session, current_user.uid)
    return [ConversationRead.model_validate(conversation) for conversation in conversations]


@router.get("/{conversation_id}", response_model=ConversationDetailRead)
async def get_conversation(
    conversation_id: uuid.UUID,
    session: AsyncSession = Depends(get_db_session),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ConversationDetailRead:
    service = ConversationService()
    conversation = await service.get_conversation(session, current_user.uid, conversation_id)
    if conversation is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")

    messages = await service.get_messages(session, conversation.id)
    return ConversationDetailRead(
        conversation=ConversationRead.model_validate(conversation),
        messages=[ConversationMessageRead.model_validate(message) for message in messages],
    )


@router.delete("", response_model=ConversationClearResponse)
async def clear_conversation_history(
    session: AsyncSession = Depends(get_db_session),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ConversationClearResponse:
    service = ConversationService()
    deleted_count = await service.clear_conversations(session, current_user.uid)
    return ConversationClearResponse(
        message="Conversation history cleared.",
        deleted_count=deleted_count,
    )
