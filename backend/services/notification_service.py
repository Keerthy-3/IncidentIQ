from typing import Optional
from sqlalchemy.orm import Session

from backend.models.models import Notification


def create_notification(
    db: Session,
    title: str,
    message: str,
    notification_type: str,
    incident_id: Optional[int] = None,
    incident_key: Optional[str] = None,
) -> Notification:
    notif = Notification(
        title=title,
        message=message,
        notification_type=notification_type,
        incident_id=incident_id,
        incident_key=incident_key,
        is_read=False,
    )
    db.add(notif)
    db.flush()
    return notif


def list_notifications(db: Session, limit: int = 50, unread_only: bool = False):
    q = db.query(Notification)
    if unread_only:
        q = q.filter(Notification.is_read.is_(False))
    return q.order_by(Notification.created_at.desc()).limit(limit).all()


def mark_notification_read(db: Session, notification_id: int) -> Optional[Notification]:
    notif = db.query(Notification).filter(Notification.id == notification_id).first()
    if not notif:
        return None
    notif.is_read = True
    db.commit()
    db.refresh(notif)
    return notif


def mark_all_notifications_read(db: Session) -> int:
    count = db.query(Notification).filter(Notification.is_read.is_(False)).update({"is_read": True})
    db.commit()
    return count
