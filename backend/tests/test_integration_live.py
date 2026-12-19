import os
import pytest

from backend.core.config import get_settings
from backend.services.hindsight_service import HindsightService
from backend.services.llm_service import LLMService

settings = get_settings()


@pytest.mark.asyncio
@pytest.mark.skipif(not settings.groq_configured, reason="GROQ_API_KEY not configured")
async def test_live_groq_health():
    llm = LLMService()
    health = await llm.check_health()
    assert health["connected"] is True


@pytest.mark.asyncio
@pytest.mark.skipif(not settings.hindsight_configured, reason="Hindsight credentials not configured")
async def test_live_hindsight_health():
    hs = HindsightService()
    health = await hs.check_health()
    assert health["connected"] is True
