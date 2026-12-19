from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from backend.agents.incident_agent import IncidentResponseAgent
from backend.core.security import require_access
from backend.database.session import get_db
from backend.models.models import IncidentNote, InvestigationReport, VerifiedResolution
from backend.schemas.schemas import (
    IncidentCreate,
    IncidentDetail,
    IncidentListItem,
    IncidentNoteCreate,
    IncidentNoteOut,
    IncidentReopenRequest,
    IncidentResolveRequest,
    IncidentUpdate,
    InvestigationReportOut,
    InvestigationReviewRequest,
)
from backend.services import incident_service
from backend.services.hindsight_service import HindsightService

router = APIRouter(prefix="/api/incidents", tags=["Incidents"])


@router.post("", response_model=IncidentDetail, status_code=status.HTTP_201_CREATED, dependencies=[Depends(require_access)])
def create_incident(payload: IncidentCreate, db: Session = Depends(get_db)):
    if payload.incident_key and incident_service.get_incident_by_key(db, payload.incident_key):
        raise HTTPException(
            status_code=409,
            detail=f"Incident with key '{payload.incident_key}' already exists.",
        )
    return incident_service.create_incident(db, payload)


@router.get("")
def list_incidents(
    search: Optional[str] = None,
    severity: Optional[str] = None,
    status_filter: Optional[str] = Query(default=None, alias="status"),
    service: Optional[str] = None,
    days: Optional[int] = None,
    sort_by: str = "created_at",
    sort_order: str = "desc",
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    items, total = incident_service.list_incidents(
        db=db,
        search=search,
        severity=severity,
        status=status_filter,
        service=service,
        days=days,
        sort_by=sort_by,
        sort_order=sort_order,
        page=page,
        page_size=page_size,
    )
    return {
        "items": [IncidentListItem.model_validate(i) for i in items],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.get("/{incident_id}", response_model=IncidentDetail)
def get_incident(incident_id: int, db: Session = Depends(get_db)):
    inc = incident_service.get_incident(db, incident_id)
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found.")
    return inc


@router.patch("/{incident_id}", response_model=IncidentDetail, dependencies=[Depends(require_access)])
def update_incident(incident_id: int, payload: IncidentUpdate, db: Session = Depends(get_db)):
    inc = incident_service.update_incident(db, incident_id, payload)
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found.")
    return inc


@router.post("/{incident_id}/notes", response_model=IncidentNoteOut, status_code=status.HTTP_201_CREATED, dependencies=[Depends(require_access)])
def add_note(incident_id: int, payload: IncidentNoteCreate, db: Session = Depends(get_db)):
    note = incident_service.add_incident_note(db, incident_id, payload)
    if not note:
        raise HTTPException(status_code=404, detail="Incident not found.")
    return note


@router.post("/{incident_id}/analyze", response_model=InvestigationReportOut, dependencies=[Depends(require_access)])
async def analyze_incident(incident_id: int, db: Session = Depends(get_db)):
    inc = incident_service.get_incident(db, incident_id)
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found.")
    agent = IncidentResponseAgent()
    report = await agent.investigate(db, inc)
    return report


@router.post("/{incident_id}/investigations/{report_id}/review", response_model=InvestigationReportOut, dependencies=[Depends(require_access)])
def review_investigation(
    incident_id: int,
    report_id: int,
    payload: InvestigationReviewRequest,
    db: Session = Depends(get_db),
):
    report = (
        db.query(InvestigationReport)
        .filter(InvestigationReport.id == report_id, InvestigationReport.incident_id == incident_id)
        .first()
    )
    if not report:
        raise HTTPException(status_code=404, detail="Investigation report not found.")
    report.engineer_review_status = payload.review_status
    if payload.notes:
        db.add(
            IncidentNote(
                incident_id=incident_id,
                author="On-Call Engineer",
                content=f"Investigation #{report_id} marked '{payload.review_status}': {payload.notes}",
                note_type="ai_review",
            )
        )
    db.commit()
    db.refresh(report)
    return report


@router.post("/{incident_id}/resolve", dependencies=[Depends(require_access)])
async def resolve_incident(
    incident_id: int, payload: IncidentResolveRequest, db: Session = Depends(get_db)
):
    inc = incident_service.get_incident(db, incident_id)
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found.")
    agent = IncidentResponseAgent()
    result = await agent.confirm_and_retain(db, inc, payload)
    return {
        "incident": IncidentDetail.model_validate(result["incident"]),
        "memory_retention": result["memory_retention"],
    }


@router.post("/{incident_id}/reopen", response_model=IncidentDetail, dependencies=[Depends(require_access)])
def reopen_incident(
    incident_id: int, payload: IncidentReopenRequest, db: Session = Depends(get_db)
):
    inc = incident_service.reopen_incident(db, incident_id, payload.reason, payload.author)
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found.")
    return inc


@router.post("/{incident_id}/retry-memory", dependencies=[Depends(require_access)])
async def retry_memory_retention(incident_id: int, db: Session = Depends(get_db)):
    inc = incident_service.get_incident(db, incident_id)
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found.")
    resolution = (
        db.query(VerifiedResolution)
        .filter(VerifiedResolution.incident_id == inc.id)
        .first()
    )
    if not resolution or inc.status != "Resolved":
        raise HTTPException(
            status_code=400,
            detail="Only resolved incidents with an engineer-confirmed resolution can be retained in Hindsight.",
        )
    hindsight = HindsightService()
    return await hindsight.retain_verified_resolution(db, inc, resolution, force=True)
