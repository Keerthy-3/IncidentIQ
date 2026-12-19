from functools import lru_cache
import os
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application configuration loaded from environment variables and .env."""

    APP_NAME: str = "IncidentIQ"
    APP_ENV: str = "development"
    DATABASE_URL: str = "sqlite:///./incidentiq.db"

    # Shared workspace access protection (required in production for write/admin routes)
    APP_ACCESS_KEY: str = ""

    # Groq LLM Configuration
    GROQ_API_KEY: str = ""
    GROQ_MODEL: str = "openai/gpt-oss-120b"
    GROQ_FALLBACK_MODEL: str = "qwen/qwen3-32b"
    GROQ_TIMEOUT_SECONDS: int = 45

    # Hindsight Persistent Memory Configuration
    HINDSIGHT_BASE_URL: str = "https://api.hindsight.vectorize.io"
    HINDSIGHT_API_KEY: str = ""
    HINDSIGHT_BANK_ID: str = "incidentiq-production-memory"
    HINDSIGHT_TIMEOUT_SECONDS: int = 20

    # CORS / Frontend
    FRONTEND_URL: str = "http://localhost:5173"
    CORS_ORIGINS: str = ""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def normalized_database_url(self) -> str:
        url = (self.DATABASE_URL or "").strip()
        if url.startswith("postgres://"):
            return "postgresql://" + url[len("postgres://") :]
        return url

    @property
    def is_production(self) -> bool:
        return self.APP_ENV.strip().lower() == "production"

    @property
    def cors_origins(self) -> List[str]:
        origins = [
            self.FRONTEND_URL,
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:3000",
        ]
        if self.CORS_ORIGINS:
            origins.extend(o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip())
        for env_key in ("VERCEL_URL", "VERCEL_BRANCH_URL", "VERCEL_PROJECT_PRODUCTION_URL"):
            host = os.getenv(env_key, "").strip()
            if host:
                origins.append(host if host.startswith("http") else f"https://{host}")
        return list(dict.fromkeys(o for o in origins if o))

    @property
    def groq_configured(self) -> bool:
        return bool(self.GROQ_API_KEY and self.GROQ_API_KEY.strip())

    @property
    def hindsight_configured(self) -> bool:
        if not self.HINDSIGHT_BASE_URL or not self.HINDSIGHT_BASE_URL.strip():
            return False
        # Local self-hosted Hindsight may not require an API key; Cloud does.
        is_local = (
            "localhost" in self.HINDSIGHT_BASE_URL
            or "127.0.0.1" in self.HINDSIGHT_BASE_URL
        )
        if is_local:
            return bool(self.HINDSIGHT_BANK_ID.strip())
        return bool(self.HINDSIGHT_API_KEY and self.HINDSIGHT_API_KEY.strip() and self.HINDSIGHT_BANK_ID.strip())


@lru_cache()
def get_settings() -> Settings:
    return Settings()
