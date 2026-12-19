from contextlib import asynccontextmanager
import logging
from pathlib import Path
import sys

_REPO_ROOT = Path(__file__).resolve().parent.parent
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.api.routes import (
    analytics,
    auth,
    dashboard,
    demo,
    health,
    incidents,
    memory,
    notifications,
    runbooks,
)
from backend.core.config import get_settings
from backend.core.logging import setup_logging
from backend.database.init_db import initialize_and_seed

setup_logging()
logger = logging.getLogger(__name__)
settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Initializing IncidentIQ database and seeding demonstration data...")
    result = initialize_and_seed()
    logger.info("Database ready: %s", result)
    yield
    logger.info("Shutting down IncidentIQ backend.")


app = FastAPI(
    title="IncidentIQ API",
    description="AI-Powered Incident Response Agent with Hindsight Persistent Memory & Groq LLM",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(auth.router)
app.include_router(incidents.router)
app.include_router(runbooks.router)
app.include_router(dashboard.router)
app.include_router(analytics.router)
app.include_router(memory.router)
app.include_router(notifications.router)
app.include_router(demo.router)
