import inspect

from qdrant_client import AsyncQdrantClient, models

from app.config import get_settings


_qdrant_client: AsyncQdrantClient | None = None


def get_qdrant_client() -> AsyncQdrantClient:
    global _qdrant_client

    if _qdrant_client is None:
        settings = get_settings()
        _qdrant_client = AsyncQdrantClient(
            url=settings.qdrant_url,
            api_key=settings.qdrant_api_key,
            timeout=30.0,
        )

    return _qdrant_client


async def ensure_qdrant_collection() -> None:
    settings = get_settings()
    client = get_qdrant_client()

    collection_exists = await client.collection_exists(settings.qdrant_collection_name)
    if not collection_exists:
        await client.create_collection(
            collection_name=settings.qdrant_collection_name,
            vectors_config=models.VectorParams(
                size=settings.embedding_dimensions,
                distance=models.Distance.COSINE,
            ),
        )
    else:
        collection_info = await client.get_collection(settings.qdrant_collection_name)
        vectors_config = collection_info.config.params.vectors
        current_dimension = getattr(vectors_config, "size", None)

        if current_dimension is None and isinstance(vectors_config, dict):
            first_vector = next(iter(vectors_config.values()), None)
            current_dimension = getattr(first_vector, "size", None)

        if current_dimension != settings.embedding_dimensions:
            raise RuntimeError(
                "Qdrant collection dimension mismatch: "
                f"collection '{settings.qdrant_collection_name}' is configured for {current_dimension} dimensions, "
                f"but EMBEDDING_DIMENSIONS is {settings.embedding_dimensions}. "
                "Create a new collection name or recreate the existing collection before starting the app."
            )

    # Retrieval and reindex cleanup both filter by repo_id, so the payload field
    # must be indexed even for collections that were created before this check existed.
    await client.create_payload_index(
        collection_name=settings.qdrant_collection_name,
        field_name="repo_id",
        field_schema=models.PayloadSchemaType.KEYWORD,
        wait=True,
    )
    await client.create_payload_index(
        collection_name=settings.qdrant_collection_name,
        field_name="file_path",
        field_schema=models.PayloadSchemaType.KEYWORD,
        wait=True,
    )


async def close_qdrant_client() -> None:
    global _qdrant_client

    if _qdrant_client is None:
        return

    close_method = getattr(_qdrant_client, "close", None)
    if close_method is not None:
        result = close_method()
        if inspect.isawaitable(result):
            await result

    _qdrant_client = None
