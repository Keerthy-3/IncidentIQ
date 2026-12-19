from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from backend.database.session import get_db
from backend.models.models import Incident, InvestigationReport, MemoryOperation, Notification
from backend.schemas.schemas import IncidentListItem, MemoryOperationOut, NotificationOut
from backend.services import analytics_service

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


@router.get("/stats")
def dashboard_stats(days: Optional[int] = Query(default=None), db: Session = Depends(get_db)):
    return analytics_service.get_dashboard_stats(db, days=days)


@router.get("/recent-incidents")
def recent_incidents(limit: int = Query(default=10, ge=1, le=50), db: Session = Depends(get_db)):
    items = db.query(Incident).order_by(Incident.created_at.desc()).limit(limit).all()
    return [IncidentListItem.model_validate(i) for i in items]


@router.get("/charts")
def dashboard_charts(days: Optional[int] = Query(default=30), db: Session = Depends(get_db)):
    return analytics_service.get_dashboard_charts(db, days=days)


@router.get("/overview-panels")
def overview_panels(db: Session = Depends(get_db)):
    active_queue = (
        db.query(Incident)
        .filter(Incident.status.in_(["Open", "Investigating", "Mitigating", "Reopened"]))
        .order_by(Incident.created_at.desc())
        .limit(5)
        .all()
    )
    recently_resolved = (
        db.query(Incident)
        .filter(Incident.status == "Resolved")
        .order_by(Incident.resolved_at.desc())
        .limit(5)
        .all()
    )
    latest_investigations = (
        db.query(InvestigationReport)
        .order_by(InvestigationReport.created_at.desc())
        .limit(5)
        .all()
    )
    recent_recalls = (
        db.query(MemoryOperation)
        .filter(MemoryOperation.operation_type == "recall")
        .order_by(MemoryOperation.created_at.desc())
        .limit(5)
        .all()
    )
    recent_notifications = (
        db.query(Notification)
        .order_by(Notification.created_at.desc())
        .limit(5)
        .all()
    )

    all_incidents = db.query(Incident).all()
    service_health = {}
    for inc in all_incidents:
        svc = inc.affected_service
        if svc not in service_health:
            service_health[svc] = {"service": svc, "active": 0, "resolved": 0, "status": "Healthy"}
        if inc.status == "Resolved":
            service_health[svc]["resolved"] += 1
        else:
            service_health[svc]["active"] += 1
            if inc.severity == "Critical":
                service_health[svc]["status"] = "Critical"
            elif service_health[svc]["status"] != "Critical":
                service_health[svc]["status"] = "Degraded"

    return {
        "active_queue": [IncidentListItem.model_validate(i) for i in active_queue],
        "recently_resolved": [IncidentListItem.model_validate(i) for i in recently_resolved],
        "latest_investigations": [
            {
                "id": r.id,
                "incident_id": r.incident_id,
                "summary": r.summary,
                "root_cause_confidence": r.root_cause_confidence,
                "status": r.status,
                "model_used": r.model_used,
                "created_at": r.created_at,
            }
            for r in latest_investigations
        ],
        "recent_recalls": [MemoryOperationOut.model_validate(m) for m in recent_recalls],
        "service_health": list(service_health.values()),
        "recent_notifications": [NotificationOut.model_validate(n) for n in recent_notifications],
    }
