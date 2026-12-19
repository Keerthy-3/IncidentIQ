import os
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from unittest.mock import AsyncMock, patch

os.environ["DATABASE_URL"] = "sqlite:///./test_incidentiq.db"

from backend.database.session import Base, get_db  # noqa: E402
from backend.database.init_db import seed_database  # noqa: E402
from backend.main import app  # noqa: E402
from backend.models.models import Incident, MemoryOperation  # noqa: E402

TEST_ENGINE = create_engine(
    "sqlite:///./test_incidentiq.db", connect_args={"check_same_thread": False}
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=TEST_ENGINE)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


@pytest.fixture(autouse=True)
def reset_db():
    Base.metadata.drop_all(bind=TEST_ENGINE)
    Base.metadata.create_all(bind=TEST_ENGINE)
    db = TestingSessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    yield
    Base.metadata.drop_all(bind=TEST_ENGINE)


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def test_health_endpoint(client):
    res = client.get("/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "healthy"
    assert data["database"]["connected"] is True


def test_incident_crud_and_validation(client):
    # Validation failure on short title
    bad_res = client.post(
        "/api/incidents",
        json={
            "title": "ab",
            "description": "Valid description",
            "affected_service": "api",
        },
    )
    assert bad_res.status_code == 422

    # Valid creation
    create_res = client.post(
        "/api/incidents",
        json={
            "title": "High error rate on billing-api",
            "description": "HTTP 502 responses spiking on billing-api endpoints.",
            "affected_service": "billing-api",
            "environment": "Production",
            "severity": "Critical",
            "category": "Network",
            "error_message": "502 Bad Gateway",
            "logs": "ERROR upstream prematurely closed connection",
            "assigned_engineer": "Jordan Lee",
            "tags": ["billing", "502"],
        },
    )
    assert create_res.status_code == 201
    inc = create_res.json()
    inc_id = inc["id"]
    assert inc["status"] == "Open"
    assert inc["severity"] == "Critical"

    # Retrieval
    get_res = client.get(f"/api/incidents/{inc_id}")
    assert get_res.status_code == 200
    assert get_res.json()["title"] == "High error rate on billing-api"

    # Update status and add note
    patch_res = client.patch(f"/api/incidents/{inc_id}", json={"status": "Mitigating"})
    assert patch_res.status_code == 200
    assert patch_res.json()["status"] == "Mitigating"

    note_res = client.post(
        f"/api/incidents/{inc_id}/notes",
        json={"author": "Jordan Lee", "content": "Scaled up ingress pods."},
    )
    assert note_res.status_code == 201


def test_runbook_crud(client):
    create_res = client.post(
        "/api/runbooks",
        json={
            "title": "Test Runbook",
            "description": "Diagnostic steps for test service.",
            "service": "test-svc",
            "category": "Database",
            "incident_types": ["timeout"],
            "prerequisites": ["kubectl access"],
            "troubleshooting_steps": ["Check pod logs"],
            "resolution_steps": ["Restart worker"],
            "risk_information": "Low risk",
            "author": "SRE Team",
        },
    )
    assert create_res.status_code == 201
    rb_id = create_res.json()["id"]

    list_res = client.get("/api/runbooks?service=test-svc")
    assert list_res.status_code == 200
    assert len(list_res.json()) == 1

    patch_res = client.patch(f"/api/runbooks/{rb_id}", json={"title": "Updated Runbook"})
    assert patch_res.status_code == 200
    assert patch_res.json()["title"] == "Updated Runbook"

    del_res = client.delete(f"/api/runbooks/{rb_id}")
    assert del_res.status_code == 204


def test_analytics_and_notifications(client):
    stats_res = client.get("/api/dashboard/stats")
    assert stats_res.status_code == 200
    assert stats_res.json()["total_incidents"] >= 10

    analytics_res = client.get("/api/analytics/overview?days=30")
    assert analytics_res.status_code == 200
    assert "charts" in analytics_res.json()

    notifs = client.get("/api/notifications").json()
    assert len(notifs) >= 1
    first_id = notifs[0]["id"]
    read_res = client.patch(f"/api/notifications/{first_id}/read")
    assert read_res.status_code == 200
    assert read_res.json()["is_read"] is True


def test_llm_error_handling_does_not_fake_report(client):
    create_res = client.post(
        "/api/incidents",
        json={
            "title": "Test LLM failure handling",
            "description": "Simulating provider error during investigation.",
            "affected_service": "payments-api",
            "severity": "High",
        },
    )
    inc_id = create_res.json()["id"]

    with patch(
        "backend.services.hindsight_service.HindsightService.recall_similar_incidents",
        new_callable=AsyncMock,
        return_value={"status": "not_configured", "memories": [], "error": "Not configured"},
    ), patch(
        "backend.services.llm_service.LLMService.analyze_incident",
        new_callable=AsyncMock,
        side_effect=RuntimeError("Groq API key invalid"),
    ):
        res = client.post(f"/api/incidents/{inc_id}/analyze")
        assert res.status_code == 200
        report = res.json()
        assert report["status"] == "failed"
        assert "Groq API key invalid" in report["error_message"]


def test_hindsight_recall_retain_duplicate_and_retry(client):
    # Create incident
    create_res = client.post(
        "/api/incidents",
        json={
            "incident_key": "INC-TEST-MEM",
            "title": "DB pool exhaustion",
            "description": "Connections exhausted in payments-api",
            "affected_service": "payments-api",
            "severity": "High",
        },
    )
    inc_id = create_res.json()["id"]

    mock_analysis = {
        "summary": "Pool exhausted",
        "probable_root_cause": "Connection leak",
        "root_cause_confidence": "High",
        "confidence_score": 0.85,
        "evidence": ["PoolTimeoutError"],
        "similar_historical_incidents": [],
        "previous_resolutions": [],
        "recommended_steps": [{"step": "Check pool", "rationale": "Timeout", "priority": "Immediate", "reversible": True}],
        "impact_assessment": "High",
        "risk_assessment": "Medium",
        "next_actions": ["Inspect connections"],
        "missing_information": [],
        "memory_explanation": "Recalled 1 memory",
        "_model_used": "openai/gpt-oss-120b",
    }

    with patch(
        "backend.services.hindsight_service.HindsightService.recall_similar_incidents",
        new_callable=AsyncMock,
        return_value={
            "status": "success",
            "memories": [{"text": "Past INC-DEMO-001 pool fix", "type": "experience"}],
            "error": None,
        },
    ), patch(
        "backend.services.llm_service.LLMService.analyze_incident",
        new_callable=AsyncMock,
        return_value=mock_analysis,
    ):
        analyze_res = client.post(f"/api/incidents/{inc_id}/analyze")
        assert analyze_res.status_code == 200
        assert analyze_res.json()["status"] == "completed"

    # Simulate failed retention when resolving
    with patch(
        "backend.services.hindsight_service.HindsightService.retain_verified_resolution",
        new_callable=AsyncMock,
        return_value={"status": "failed", "document_id": "incident-INC-TEST-MEM", "error": "Hindsight timeout"},
    ):
        resolve_res = client.post(
            f"/api/incidents/{inc_id}/resolve",
            json={
                "confirmed_root_cause": "Connection leak in payment worker",
                "resolution_steps": ["Fix context manager", "Restart workers"],
                "confirmed_by": "Tester",
            },
        )
        assert resolve_res.status_code == 200
        assert resolve_res.json()["memory_retention"]["status"] == "failed"

    # Retry memory retention succeeds
    with patch(
        "backend.services.hindsight_service.HindsightService.retain_verified_resolution",
        new_callable=AsyncMock,
        return_value={"status": "success", "document_id": "incident-INC-TEST-MEM", "error": None},
    ):
        retry_res = client.post(f"/api/incidents/{inc_id}/retry-memory")
        assert retry_res.status_code == 200
        assert retry_res.json()["status"] == "success"


def test_workspace_access_protection(client, monkeypatch):
    from backend.core.config import get_settings

    settings = get_settings()
    monkeypatch.setattr(settings, "APP_ACCESS_KEY", "test-secret-passcode")

    # Public read endpoints remain accessible
    assert client.get("/health").status_code == 200
    assert client.get("/api/incidents").status_code == 200

    # Protected write/admin endpoints reject unauthenticated requests
    assert client.get("/api/settings").status_code == 401
    assert (
        client.post(
            "/api/incidents",
            json={
                "title": "Blocked incident",
                "description": "Should require auth",
                "affected_service": "payments-api",
            },
        ).status_code
        == 401
    )

    # Auth status reflects lock state
    status_res = client.get("/api/auth/status").json()
    assert status_res["auth_required"] is True
    assert status_res["authenticated"] is False

    # Wrong passcode fails
    assert client.post("/api/auth/verify", json={"access_key": "wrong"}).status_code == 401

    # Valid passcode sets session cookie and unlocks protected endpoints
    verify_res = client.post("/api/auth/verify", json={"access_key": "test-secret-passcode"})
    assert verify_res.status_code == 200
    assert verify_res.json()["authenticated"] is True
    assert client.get("/api/settings").status_code == 200


def test_postgres_url_normalization():
    from backend.core.config import Settings

    s = Settings(DATABASE_URL="postgres://user:pass@ep-cool.neon.tech/neondb?sslmode=require")
    assert s.normalized_database_url == "postgresql://user:pass@ep-cool.neon.tech/neondb?sslmode=require"
