from datetime import datetime, timezone
from typing import List, Optional, Tuple
from sqlalchemy import asc, desc, or_
from sqlalchemy.orm import Session

from backend.models.models import Incident, IncidentNote, VerifiedResolution
from backend.schemas.schemas import IncidentCreate, IncidentNoteCreate, IncidentUpdate
from backend.services.notification_service import create_notification


def _generate_incident_key(db: Session) -> str:
    existing = db.query(Incident).count()
    candidate_num = 100 + existing + 1
    while db.query(Incident).filter(Incident.incident_key == f"INC-{candidate_num}").first():
        candidate_num += 1
    return f"INC-{candidate_num}"


def create_incident(db: Session, payload: IncidentCreate, is_demo: bool = False) -> Incident:
    key = payload.incident_key or _generate_incident_key(db)
    now = datetime.now(timezone.utc)
    inc = Incident(
        incident_key=key,
        title=payload.title,
        description=payload.description,
        affected_service=payload.affected_service,
        environment=payload.environment,
        severity=payload.severity,
        status="Open",
        category=payload.category,
        error_message=payload.error_message,
        logs=payload.logs,
        additional_context=payload.additional_context,
        assigned_engineer=payload.assigned_engineer,
        tags=payload.tags,
        is_demo=is_demo,
        incident_timestamp=payload.incident_timestamp or now,
    )
    db.add(inc)
    db.flush()

    db.add(
        IncidentNote(
            incident_id=inc.id,
            author="IncidentIQ System",
            content=f"Incident {inc.incident_key} created for {inc.affected_service} ({inc.environment}).",
            note_type="system",
        )
    )

    notif_type = "critical_incident" if inc.severity == "Critical" else "incident_created"
    create_notification(
        db=db,
        title=f"{'CRITICAL: ' if inc.severity == 'Critical' else ''}New Incident {inc.incident_key}",
        message=f"{inc.title} on {inc.affected_service} ({inc.severity})",
        notification_type=notif_type,
        incident_id=inc.id,
        incident_key=inc.incident_key,
    )

    db.commit()
    db.refresh(inc)
    return inc


def list_incidents(
    db: Session,
    search: Optional[str] = None,
    severity: Optional[str] = None,
    status: Optional[str] = None,
    service: Optional[str] = None,
    days: Optional[int] = None,
    sort_by: str = "created_at",
    sort_order: str = "desc",
    page: int = 1,
    page_size: int = 20,
) -> Tuple[List[Incident], int]:
    q = db.query(Incident)
    if severity and severity != "all":
        q = q.filter(Incident.severity == severity)
    if status and status != "all":
        q = q.filter(Incident.status == status)
    if service and service != "all":
        q = q.filter(Incident.affected_service == service)
    if search:
        term = f"%{search}%"
        q = q.filter(
            or_(
                Incident.incident_key.ilike(term),
                Incident.title.ilike(term),
                Incident.description.ilike(term),
                Incident.affected_service.ilike(term),
                Incident.error_message.ilike(term),
            )
        )
    if days and days > 0:
        from datetime import timedelta
        cutoff = datetime.now(timezone.utc) - timedelta(days=days)
        q = q.filter(Incident.created_at >= cutoff)

    total = q.count()
    sort_col = getattr(Incident, sort_by, Incident.created_at)
    order_fn = desc if sort_order.lower() == "desc" else asc
    items = q.order_by(order_fn(sort_col)).offset((page - 1) * page_size).limit(page_size).all()
    return items, total


def get_incident(db: Session, incident_id: int) -> Optional[Incident]:
    return db.query(Incident).filter(Incident.id == incident_id).first()


def get_incident_by_key(db: Session, incident_key: str) -> Optional[Incident]:
    return db.query(Incident).filter(Incident.incident_key == incident_key).first()


def update_incident(db: Session, incident_id: int, payload: IncidentUpdate) -> Optional[Incident]:
    inc = get_incident(db, incident_id)
    if not inc:
        return None
    old_status = inc.status
    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(inc, k, v)

    if "status" in data and data["status"] != old_status:
        db.add(
            IncidentNote(
                incident_id=inc.id,
                author="On-Call Engineer",
                content=f"Status changed from {old_status} to {data['status']}.",
                note_type="status_change",
            )
        )
        if data["status"] == "Resolved" and not inc.resolved_at:
            inc.resolved_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(inc)
    return inc


def add_incident_note(db: Session, incident_id: int, payload: IncidentNoteCreate) -> Optional[IncidentNote]:
    inc = get_incident(db, incident_id)
    if not inc:
        return None
    note = IncidentNote(
        incident_id=inc.id,
        author=payload.author,
        content=payload.content,
        note_type=payload.note_type,
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    return note


def reopen_incident(db: Session, incident_id: int, reason: str, author: str) -> Optional[Incident]:
    inc = get_incident(db, incident_id)
    if not inc:
        return None
    inc.status = "Reopened"
    inc.resolved_at = None
    db.add(
        IncidentNote(
            incident_id=inc.id,
            author=author,
            content=f"Incident reopened: {reason}",
            note_type="status_change",
        )
    )
    create_notification(
        db=db,
        title=f"Incident Reopened: {inc.incident_key}",
        message=f"{inc.title} was reopened ({reason}).",
        notification_type="incident_reopened",
        incident_id=inc.id,
        incident_key=inc.incident_key,
    )
    db.commit()
    db.refresh(inc)
    return inc
