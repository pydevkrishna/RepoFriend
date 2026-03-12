import asyncio
from functools import lru_cache

from fastembed import TextEmbedding

from app.config import get_settings


@lru_cache
def _load_embedding_model(model_name: str) -> TextEmbedding:
    return TextEmbedding(model_name=model_name, lazy_load=True)


class HuggingFaceEmbeddingService:
    def __init__(self) -> None:
        self.settings = get_settings()
        self.model = _load_embedding_model(self.settings.embedding_model_name)

    async def embed_query(self, question: str) -> list[float]:
        question_text = self._prepare_query(question)
        embeddings = await asyncio.to_thread(self._embed_sync, [question_text])
        return embeddings[0]

    async def embed_documents(self, contents: list[str]) -> list[list[float]]:
        if not contents:
            return []

        return await asyncio.to_thread(self._embed_sync, contents)

    def _embed_sync(self, contents: list[str]) -> list[list[float]]:
        return [vector.tolist() for vector in self.model.embed(contents, batch_size=self.settings.embedding_batch_size)]

    def _prepare_query(self, question: str) -> str:
        prefix = self.settings.embedding_query_prefix
        if prefix:
            return f"{prefix}{question}"
        return question
