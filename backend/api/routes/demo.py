from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.agents.incident_agent import IncidentResponseAgent
from backend.core.security import require_access
from backend.database.session import get_db
from backend.models.models import Incident
from backend.schemas.schemas import (
    IncidentCreate,
    IncidentDetail,
    IncidentResolveRequest,
    InvestigationReportOut,
)
from backend.services import incident_service

router = APIRouter(prefix="/api/demo", tags=["Guided Demo"])

DEMO_FIRST_KEY = "INC-DEMO-001"
DEMO_SECOND_KEY = "INC-DEMO-002"


@router.get("/status")
def get_demo_status(db: Session = Depends(get_db)):
    first = incident_service.get_incident_by_key(db, DEMO_FIRST_KEY)
    second = incident_service.get_incident_by_key(db, DEMO_SECOND_KEY)
    return {
        "first_incident": IncidentDetail.model_validate(first) if first else None,
        "second_incident": IncidentDetail.model_validate(second) if second else None,
    }


@router.post("/start", dependencies=[Depends(require_access)])
async def start_demo_scenario(db: Session = Depends(get_db)):
    """Create (or reset) INC-DEMO-001 and run its initial AI investigation."""
    existing_first = incident_service.get_incident_by_key(db, DEMO_FIRST_KEY)
    if existing_first:
        db.delete(existing_first)
        db.commit()
    existing_second = incident_service.get_incident_by_key(db, DEMO_SECOND_KEY)
    if existing_second:
        db.delete(existing_second)
        db.commit()

    payload = IncidentCreate(
        incident_key=DEMO_FIRST_KEY,
        title="Database connection pool exhaustion on payments-api",
        description=(
            "API requests are failing. Database connections are exhausted. "
            "Application logs show connection acquisition timeouts. Payment requests are delayed."
        ),
        affected_service="payments-api",
        environment="Production",
        severity="High",
        category="Database",
        error_message="PoolTimeoutError: QueuePool limit of size 25 reached; connection acquisition timed out after 30000ms",
        logs=(
            "2026-12-19T10:01:12Z ERROR [payments-api] Unable to acquire DB connection within 30000ms\n"
            "2026-12-19T10:01:14Z WARN  [pgbouncer] payments-db active_connections=25 waiting_clients=62\n"
            "2026-12-19T10:01:19Z ERROR [payments-api] POST /v1/payments/authorize 504 Gateway Timeout"
        ),
        additional_context="Demo Scenario Step 1: First occurrence of connection pool exhaustion.",
        assigned_engineer="Alex Rivera",
        tags=["demo", "payments-api", "connection-pool"],
    )
    first_incident = incident_service.create_incident(db, payload, is_demo=True)

    agent = IncidentResponseAgent()
    report = await agent.investigate(db, first_incident)
    db.refresh(first_incident)

    return {
        "incident": IncidentDetail.model_validate(first_incident),
        "investigation": InvestigationReportOut.model_validate(report),
    }


@router.post("/first-incident/confirm", dependencies=[Depends(require_access)])
async def confirm_first_demo_incident(db: Session = Depends(get_db)):
    """Confirm the verified root cause & resolution for INC-DEMO-001 and retain in Hindsight."""
    first = incident_service.get_incident_by_key(db, DEMO_FIRST_KEY)
    if not first:
        raise HTTPException(
            status_code=404,
            detail="INC-DEMO-001 not found. Start the demo scenario first.",
        )

    resolve_payload = IncidentResolveRequest(
        confirmed_root_cause=(
            "Database connection pool exhaustion caused by connection leaks and insufficient pool configuration."
        ),
        resolution_steps=[
            "Inspect connection lifecycle.",
            "Address connection leaks.",
            "Correct the connection pool configuration.",
            "Restart affected workers according to the approved runbook.",
            "Monitor active connections.",
        ],
        prevention_recommendations=(
            "Enforce context-managed DB sessions, configure pool_pre_ping and pool_recycle, and alert at 80% pool utilization."
        ),
        runbook_references=["PostgreSQL Connection Pool Exhaustion Recovery"],
        confirmed_by="Alex Rivera (Senior SRE)",
    )

    agent = IncidentResponseAgent()
    result = await agent.confirm_and_retain(db, first, resolve_payload)
    return {
        "incident": IncidentDetail.model_validate(result["incident"]),
        "memory_retention": result["memory_retention"],
    }


@router.post("/second-incident/analyze", dependencies=[Depends(require_access)])
async def analyze_second_demo_incident(db: Session = Depends(get_db)):
    """Create INC-DEMO-002 and investigate it with real Hindsight recall."""
    existing_second = incident_service.get_incident_by_key(db, DEMO_SECOND_KEY)
    if existing_second:
        db.delete(existing_second)
        db.commit()

    payload = IncidentCreate(
        incident_key=DEMO_SECOND_KEY,
        title="Unable to acquire database connection on payments-api",
        description=(
            "Payment requests are timing out. Database connections are unavailable. "
            "Similar errors are appearing in logs."
        ),
        affected_service="payments-api",
        environment="Production",
        severity="High",
        category="Database",
        error_message="DBConnectionUnavailable: Timeout waiting for available connection from pool",
        logs=(
            "2026-12-19T12:40:02Z ERROR [payments-api] Unable to acquire database connection from pool\n"
            "2026-12-19T12:40:06Z ERROR [payments-api] Payment checkout request timed out after 30s\n"
            "2026-12-19T12:40:10Z WARN  [pgbouncer] Connection pool saturated on payments-db"
        ),
        additional_context="Demo Scenario Step 3: Second similar incident to test Hindsight memory recall.",
        assigned_engineer="Alex Rivera",
        tags=["demo", "payments-api", "recurring"],
    )
    second_incident = incident_service.create_incident(db, payload, is_demo=True)

    agent = IncidentResponseAgent()
    report = await agent.investigate(db, second_incident)
    db.refresh(second_incident)

    return {
        "incident": IncidentDetail.model_validate(second_incident),
        "investigation": InvestigationReportOut.model_validate(report),
    }
