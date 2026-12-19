from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from backend.core.config import get_settings
from backend.core.security import require_access
from backend.database.session import get_db
from backend.models.models import Incident, MemoryOperation, VerifiedResolution
from backend.schemas.schemas import MemoryOperationOut, VerifiedResolutionOut
from backend.services.hindsight_service import HindsightService

router = APIRouter(prefix="/api/memory", tags=["Hindsight Memory"])


@router.get("/status")
async def memory_status(db: Session = Depends(get_db)):
    settings = get_settings()
    hindsight = HindsightService()
    health = await hindsight.check_health()

    total_recalls = db.query(MemoryOperation).filter(MemoryOperation.operation_type == "recall").count()
    successful_recalls = (
        db.query(MemoryOperation)
        .filter(MemoryOperation.operation_type == "recall", MemoryOperation.status == "success")
        .count()
    )
    total_retains = db.query(MemoryOperation).filter(MemoryOperation.operation_type == "retain").count()
    successful_retains = (
        db.query(MemoryOperation)
        .filter(MemoryOperation.operation_type == "retain", MemoryOperation.status == "success")
        .count()
    )
    failed_ops = db.query(MemoryOperation).filter(MemoryOperation.status == "failed").count()

    return {
        "connection": health,
        "bank_id": settings.HINDSIGHT_BANK_ID,
        "locally_tracked_stats": {
            "total_recall_operations": total_recalls,
            "successful_recall_operations": successful_recalls,
            "total_retain_operations": total_retains,
            "successful_retain_operations": successful_retains,
            "failed_operations": failed_ops,
        },
    }


@router.get("/activity")
def memory_activity(limit: int = Query(default=30, ge=1, le=100), db: Session = Depends(get_db)):
    ops = (
        db.query(MemoryOperation)
        .order_by(MemoryOperation.created_at.desc())
        .limit(limit)
        .all()
    )
    retained_resolutions = (
        db.query(VerifiedResolution, Incident.incident_key, Incident.title, Incident.affected_service)
        .join(Incident, VerifiedResolution.incident_id == Incident.id)
        .filter(VerifiedResolution.memory_retained.is_(True))
        .order_by(VerifiedResolution.confirmed_at.desc())
        .all()
    )
    return {
        "operations": [MemoryOperationOut.model_validate(o) for o in ops],
        "retained_postmortems": [
            {
                "incident_id": r.incident_id,
                "incident_key": key,
                "incident_title": title,
                "affected_service": svc,
                "resolution": VerifiedResolutionOut.model_validate(r),
            }
            for r, key, title, svc in retained_resolutions
        ],
    }


@router.get("/operations")
def list_memory_operations(
    operation_type: str | None = None,
    status_filter: str | None = Query(default=None, alias="status"),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    q = db.query(MemoryOperation)
    if operation_type and operation_type != "all":
        q = q.filter(MemoryOperation.operation_type == operation_type)
    if status_filter and status_filter != "all":
        q = q.filter(MemoryOperation.status == status_filter)
    ops = q.order_by(MemoryOperation.created_at.desc()).limit(limit).all()
    return [MemoryOperationOut.model_validate(o) for o in ops]


@router.post("/operations/{op_id}/retry", dependencies=[Depends(require_access)])
async def retry_memory_operation(op_id: int, db: Session = Depends(get_db)):
    op = db.query(MemoryOperation).filter(MemoryOperation.id == op_id).first()
    if not op:
        raise HTTPException(status_code=404, detail="Memory operation not found.")
    if op.operation_type != "retain" or not op.incident_id:
        raise HTTPException(status_code=400, detail="Only failed retain operations linked to an incident can be retried.")
    inc = db.query(Incident).filter(Incident.id == op.incident_id).first()
    res = db.query(VerifiedResolution).filter(VerifiedResolution.incident_id == op.incident_id).first()
    if not inc or not res or inc.status != "Resolved":
        raise HTTPException(status_code=400, detail="Incident must be resolved with a confirmed resolution to retry retention.")
    hindsight = HindsightService()
    return await hindsight.retain_verified_resolution(db, inc, res, force=True)
