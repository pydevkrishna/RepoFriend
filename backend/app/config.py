from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "RepoFriend API"
    environment: str = ""
    debug: bool = False
    api_prefix: str = "/api"
    allowed_origins: str = ""

    database_url: str = Field(..., description="Async SQLAlchemy database URL.")

    qdrant_url: str = Field(..., description="Qdrant Cloud endpoint.")
    qdrant_api_key: str = Field(..., description="Qdrant API key.")
    qdrant_collection_name: str = "repository_chunks"

    gemini_api_key: str = Field(..., description="Gemini API key.")
    gemini_generation_model: str = "gemini-2.5-flash"
    embedding_model_name: str = "sentence-transformers/all-MiniLM-L6-v2"
    embedding_dimensions: int = 384
    embedding_batch_size: int = 8
    embedding_query_prefix: str = ""

    firebase_credentials_path: str | None = None
    firebase_credentials_json: str | None = None

    github_token: str | None = None
    github_webhook_secret: str | None = None
    max_file_size_bytes: int = 512_000
    run_db_init_on_startup: bool = True
    run_qdrant_init_on_startup: bool = True
    run_firebase_init_on_startup: bool = True
    startup_db_timeout_seconds: int = 30
    startup_qdrant_timeout_seconds: int = 30
    startup_firebase_timeout_seconds: int = 15

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
