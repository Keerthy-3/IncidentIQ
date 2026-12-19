from fastapi import APIRouter, HTTPException, Request, Response, status
from pydantic import BaseModel

from backend.core.config import get_settings
from backend.core.security import (
    SESSION_COOKIE_NAME,
    create_session_token,
    is_request_authenticated,
    verify_access_credential,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


class AccessKeyPayload(BaseModel):
    access_key: str


@router.get("/status")
def auth_status(request: Request):
    settings = get_settings()
    expected = (settings.APP_ACCESS_KEY or "").strip()
    auth_required = bool(expected) or settings.is_production
    return {
        "auth_required": auth_required,
        "authenticated": is_request_authenticated(request),
    }


@router.post("/verify")
def verify_access(payload: AccessKeyPayload, response: Response):
    settings = get_settings()
    expected = (settings.APP_ACCESS_KEY or "").strip()
    if not expected:
        if settings.is_production:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="APP_ACCESS_KEY is not configured on the server.",
            )
        return {"authenticated": True, "auth_required": False}

    if not verify_access_credential(payload.access_key.strip(), expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid workspace access key.",
        )

    token = create_session_token(expected)
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        secure=settings.is_production,
        max_age=60 * 60 * 24 * 7,
        path="/",
    )
    return {"authenticated": True, "auth_required": True}


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie(key=SESSION_COOKIE_NAME, path="/")
    return {"authenticated": False}
