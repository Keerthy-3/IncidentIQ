"""Initialize SQLite/PostgreSQL tables and seed synthetic demonstration data."""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from backend.database.init_db import initialize_and_seed  # noqa: E402


if __name__ == "__main__":
    result = initialize_and_seed()
    print(f"Database initialized and seeded: {result}")
