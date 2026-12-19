import hashlib
import hmac
from fastapi import HTTPException, Request, status

from backend.core.config import get_settings

SESSION_COOKIE_NAME = "incidentiq_session"
_TOKEN_CONTEXT = b"incidentiq-workspace-session-v1"


def create_session_token(access_key: str) -> str:
    """Create a deterministic HMAC-SHA256 session token bound to the access key."""
    return hmac.new(access_key.encode("utf-8"), _TOKEN_CONTEXT, hashlib.sha256).hexdigest()


def verify_access_credential(candidate: str, expected_key: str) -> bool:
    """Verify either the raw access key or a valid signed session token."""
    if not candidate or not expected_key:
        return False
    if hmac.compare_digest(candidate, expected_key):
        return True
    expected_token = create_session_token(expected_key)
    return hmac.compare_digest(candidate, expected_token)


def is_request_authenticated(request: Request) -> bool:
    """Return True if the request carries valid workspace credentials or auth is not required."""
    settings = get_settings()
    expected = (settings.APP_ACCESS_KEY or "").strip()
    if not expected:
        return not settings.is_production

    header_key = (request.headers.get("X-Access-Key") or "").strip()
    if verify_access_credential(header_key, expected):
        return True

    auth_header = (request.headers.get("Authorization") or "").strip()
    if auth_header.lower().startswith("bearer "):
        bearer = auth_header[7:].strip()
        if verify_access_credential(bearer, expected):
            return True

    cookie_token = (request.cookies.get(SESSION_COOKIE_NAME) or "").strip()
    if verify_access_credential(cookie_token, expected):
        return True

    return False


def require_access(request: Request) -> None:
    """FastAPI dependency protecting write, memory, and admin endpoints."""
    settings = get_settings()
    expected = (settings.APP_ACCESS_KEY or "").strip()

    if not expected and settings.is_production:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Workspace access protection is not configured on the server (APP_ACCESS_KEY missing).",
        )

    if not is_request_authenticated(request):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Workspace access key required. Click 'Unlock Workspace' to authenticate.",
        )
