"""Verify Hindsight connection and ensure the configured memory bank exists."""
import asyncio
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from backend.core.config import get_settings  # noqa: E402
from backend.services.hindsight_service import HindsightService  # noqa: E402


async def main() -> None:
    settings = get_settings()
    service = HindsightService()
    health = await service.check_health()
    print("Hindsight Health:", health)
    if not health.get("connected"):
        print(
            "\nHindsight is not connected. Check HINDSIGHT_BASE_URL, HINDSIGHT_API_KEY, "
            f"and HINDSIGHT_BANK_ID={settings.HINDSIGHT_BANK_ID} in your .env file."
        )
        return
    client = service._create_client()
    try:
        await client.acreate_bank(
            bank_id=settings.HINDSIGHT_BANK_ID,
            name="IncidentIQ Production Memory",
            mission="Store and recall verified production incident post-mortems, root causes, and resolutions.",
        )
        print(f"Memory bank '{settings.HINDSIGHT_BANK_ID}' is ready.")
    finally:
        await client.aclose()


if __name__ == "__main__":
    asyncio.run(main())
