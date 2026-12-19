from typing import List
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from backend.core.security import require_access
from backend.database.session import get_db
from backend.schemas.schemas import NotificationOut
from backend.services import notification_service

router = APIRouter(prefix="/api/notifications", tags=["Notifications"])


@router.get("", response_model=List[NotificationOut])
def list_notifications(
    limit: int = Query(default=30, ge=1, le=100),
    unread_only: bool = False,
    db: Session = Depends(get_db),
):
    return notification_service.list_notifications(db, limit=limit, unread_only=unread_only)


@router.patch("/{notification_id}/read", response_model=NotificationOut, dependencies=[Depends(require_access)])
def mark_read(notification_id: int, db: Session = Depends(get_db)):
    notif = notification_service.mark_notification_read(db, notification_id)
    if not notif:
        raise HTTPException(status_code=404, detail="Notification not found.")
    return notif


@router.post("/read-all", dependencies=[Depends(require_access)])
def mark_all_read(db: Session = Depends(get_db)):
    updated = notification_service.mark_all_notifications_read(db)
    return {"marked_read": updated}
