import asyncio
import inspect
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.auth.firebase_verify import initialize_firebase
from app.config import get_settings
from app.db.qdrant import close_qdrant_client, ensure_qdrant_collection
from app.db.session import close_database, init_database
from app.routes.chat import router as chat_router
from app.routes.conversations import router as conversations_router
from app.routes.health import router as health_router
from app.routes.repositories import router as repositories_router
from app.routes.webhooks import router as webhooks_router


logger = logging.getLogger(__name__)


def configure_logging(debug: bool) -> None:
    logging.basicConfig(
        level=logging.DEBUG if debug else logging.INFO,
        format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
    )


async def run_startup_step(name: str, operation, timeout_seconds: int) -> None:
    logger.info("Startup step started: %s", name)
    try:
        async with asyncio.timeout(timeout_seconds):
            result = operation()
            if inspect.isawaitable(result):
                await result
        logger.info("Startup step completed: %s", name)
    except TimeoutError as exc:
        logger.exception("Startup step timed out after %s seconds: %s", timeout_seconds, name)
        raise RuntimeError(f"Startup step timed out: {name}") from exc
    except Exception:
        logger.exception("Startup step failed: %s", name)
        raise


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings = get_settings()
    configure_logging(settings.debug)

    if settings.run_db_init_on_startup:
        await run_startup_step(
            "database initialization",
            init_database,
            settings.startup_db_timeout_seconds,
        )
    else:
        logger.warning("Skipping database initialization because RUN_DB_INIT_ON_STARTUP=false")

    if settings.run_qdrant_init_on_startup:
        await run_startup_step(
            "qdrant collection check",
            ensure_qdrant_collection,
            settings.startup_qdrant_timeout_seconds,
        )
    else:
        logger.warning("Skipping Qdrant initialization because RUN_QDRANT_INIT_ON_STARTUP=false")

    if settings.run_firebase_init_on_startup:
        await run_startup_step(
            "firebase initialization",
            lambda: asyncio.to_thread(initialize_firebase),
            settings.startup_firebase_timeout_seconds,
        )
    else:
        logger.warning("Skipping Firebase initialization because RUN_FIREBASE_INIT_ON_STARTUP=false")

    yield

    await close_qdrant_client()
    await close_database()


def create_app() -> FastAPI:
    settings = get_settings()

    app = FastAPI(
        title=settings.app_name,
        debug=settings.debug,
        version="0.1.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health_router, prefix=settings.api_prefix)
    app.include_router(repositories_router, prefix=settings.api_prefix)
    app.include_router(conversations_router, prefix=settings.api_prefix)
    app.include_router(chat_router, prefix=settings.api_prefix)
    app.include_router(webhooks_router, prefix=settings.api_prefix)

    return app


app = create_app()
