from typing import List, Optional
from sqlalchemy import or_
from sqlalchemy.orm import Session

from backend.models.models import Runbook
from backend.schemas.schemas import RunbookCreate, RunbookUpdate


def list_runbooks(
    db: Session,
    search: Optional[str] = None,
    service: Optional[str] = None,
    category: Optional[str] = None,
) -> List[Runbook]:
    q = db.query(Runbook)
    if service and service != "all":
        q = q.filter(Runbook.service == service)
    if category and category != "all":
        q = q.filter(Runbook.category == category)
    if search:
        term = f"%{search}%"
        q = q.filter(
            or_(
                Runbook.title.ilike(term),
                Runbook.description.ilike(term),
                Runbook.service.ilike(term),
                Runbook.category.ilike(term),
            )
        )
    return q.order_by(Runbook.updated_at.desc()).all()


def get_runbook(db: Session, runbook_id: int) -> Optional[Runbook]:
    return db.query(Runbook).filter(Runbook.id == runbook_id).first()


def create_runbook(db: Session, payload: RunbookCreate) -> Runbook:
    rb = Runbook(**payload.model_dump())
    db.add(rb)
    db.commit()
    db.refresh(rb)
    return rb


def update_runbook(db: Session, runbook_id: int, payload: RunbookUpdate) -> Optional[Runbook]:
    rb = get_runbook(db, runbook_id)
    if not rb:
        return None
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(rb, k, v)
    db.commit()
    db.refresh(rb)
    return rb


def delete_runbook(db: Session, runbook_id: int) -> bool:
    rb = get_runbook(db, runbook_id)
    if not rb:
        return False
    db.delete(rb)
    db.commit()
    return True


def find_relevant_runbooks(db: Session, service: str, category: str, text: str) -> List[Runbook]:
    """Find runbooks matching the incident service, category, or keywords."""
    all_rbs = db.query(Runbook).all()
    scored = []
    lower_text = text.lower()
    for rb in all_rbs:
        score = 0
        if rb.service.lower() == service.lower():
            score += 5
        if rb.category.lower() == category.lower():
            score += 3
        for itype in rb.incident_types or []:
            if itype.replace("_", " ").lower() in lower_text or itype.lower() in lower_text:
                score += 2
        if rb.service.lower() in lower_text:
            score += 2
        if score > 0:
            scored.append((score, rb))
    scored.sort(key=lambda x: x[0], reverse=True)
    return [rb for _, rb in scored[:4]]
