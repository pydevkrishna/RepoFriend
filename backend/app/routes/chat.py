from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.firebase_verify import get_current_user
from app.db.session import get_db_session
from app.models.schemas import AuthenticatedUser, ChatRequest, ChatResponse, ConversationRead
from app.services.conversation_service import ConversationService
from app.services.llm_service import GeminiLLMService
from app.services.retrieval_service import RetrievalService
from app.utils.prompts import NOT_FOUND_RESPONSE


router = APIRouter(tags=["chat"])


@router.post("/chat", response_model=ChatResponse)
async def chat_with_repository(
    payload: ChatRequest,
    session: AsyncSession = Depends(get_db_session),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ChatResponse:
    conversation_service = ConversationService()
    conversation = None
    repository_ids = payload.repository_ids
    if payload.repository_id is not None and payload.repository_id not in repository_ids:
        repository_ids = [payload.repository_id, *repository_ids]

    if payload.conversation_id is not None:
        conversation = await conversation_service.get_conversation(
            session,
            current_user.uid,
            payload.conversation_id,
        )
        if conversation is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
        repository_ids = list(conversation.repository_ids)

    try:
        repositories = await conversation_service.resolve_repositories(
            session,
            current_user.uid,
            repository_ids,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc

    retrieval_service = RetrievalService()
    chunks = await retrieval_service.retrieve(
        repositories=repositories,
        question=payload.question,
        top_k=payload.top_k,
    )

    if not chunks:
        answer = NOT_FOUND_RESPONSE
        sources = []
    else:
        llm_service = GeminiLLMService()
        answer = await llm_service.generate_grounded_answer(
            question=payload.question,
            context=retrieval_service.build_context(chunks),
        )
        sources = [chunk.as_source_reference() for chunk in chunks]

    if conversation is None:
        conversation = await conversation_service.create_conversation(
            session,
            current_user.uid,
            repositories,
            payload.question,
        )

    await conversation_service.append_exchange(
        session,
        conversation,
        question=payload.question,
        answer=answer,
        sources=sources,
    )

    return ChatResponse(
        conversation=ConversationRead.model_validate(conversation),
        repository_ids=[repository.id for repository in repositories],
        answer=answer,
        sources=sources,
    )
