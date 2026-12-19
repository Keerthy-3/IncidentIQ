from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from backend.core.config import get_settings
from backend.core.security import require_access
from backend.database.session import get_db
from backend.services.hindsight_service import HindsightService
from backend.services.llm_service import LLMService

router = APIRouter(tags=["Health & Settings"])


def _mask_secret(val: str) -> str:
    if not val or not val.strip():
        return "Not configured"
    v = val.strip()
    if len(v) <= 8:
        return "****"
    return f"{v[:4]}...{v[-4:]}"


@router.get("/health")
def health_check(db: Session = Depends(get_db)):
    db_ok = False
    db_error = None
    try:
        db.execute(text("SELECT 1"))
        db_ok = True
    except Exception as exc:
        db_error = str(exc)

    settings = get_settings()
    return {
        "status": "healthy" if db_ok else "degraded",
        "app": settings.APP_NAME,
        "environment": settings.APP_ENV,
        "database": {"connected": db_ok, "error": db_error},
        "llm_configured": settings.groq_configured,
        "memory_configured": settings.hindsight_configured,
    }


@router.get("/health/llm")
async def llm_health():
    service = LLMService()
    return await service.check_health()


@router.get("/health/memory")
async def memory_health():
    service = HindsightService()
    return await service.check_health()


@router.get("/api/settings", dependencies=[Depends(require_access)])
async def get_safe_settings(db: Session = Depends(get_db)):
    settings = get_settings()
    db_ok = False
    try:
        db.execute(text("SELECT 1"))
        db_ok = True
    except Exception:
        db_ok = False

    return {
        "application": {
            "app_name": settings.APP_NAME,
            "environment": settings.APP_ENV,
            "frontend_url": settings.FRONTEND_URL,
        },
        "ai": {
            "provider": "Groq",
            "model": settings.GROQ_MODEL,
            "fallback_model": settings.GROQ_FALLBACK_MODEL,
            "configured": settings.groq_configured,
            "api_key_masked": _mask_secret(settings.GROQ_API_KEY),
            "timeout_seconds": settings.GROQ_TIMEOUT_SECONDS,
        },
        "hindsight": {
            "base_url": settings.HINDSIGHT_BASE_URL,
            "bank_id": settings.HINDSIGHT_BANK_ID,
            "configured": settings.hindsight_configured,
            "api_key_masked": _mask_secret(settings.HINDSIGHT_API_KEY),
            "timeout_seconds": settings.HINDSIGHT_TIMEOUT_SECONDS,
        },
        "database": {
            "connected": db_ok,
            "engine": "SQLite" if settings.DATABASE_URL.startswith("sqlite") else "PostgreSQL",
        },
    }
