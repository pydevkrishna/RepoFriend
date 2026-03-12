from collections.abc import AsyncGenerator

from sqlalchemy import text
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.config import get_settings
from app.db.base import Base


settings = get_settings()

engine: AsyncEngine = create_async_engine(
    settings.database_url,
    echo=settings.debug,
    pool_pre_ping=True,
    future=True,
)

AsyncSessionFactory = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)


async def get_db_session() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionFactory() as session:
        yield session


async def init_database() -> None:
    import app.models.conversation  # noqa: F401
    import app.models.repository  # noqa: F401
    import app.models.repository_summary  # noqa: F401

    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
        await connection.execute(
            text("ALTER TABLE repositories ADD COLUMN IF NOT EXISTS last_indexed_commit_sha VARCHAR(64)")
        )
        await connection.execute(
            text("ALTER TABLE repositories ADD COLUMN IF NOT EXISTS indexing_progress INTEGER DEFAULT 0")
        )
        await connection.execute(
            text("UPDATE repositories SET indexing_progress = 0 WHERE indexing_progress IS NULL")
        )


async def close_database() -> None:
    await engine.dispose()
