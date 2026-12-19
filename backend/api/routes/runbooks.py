from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.core.security import require_access
from backend.database.session import get_db
from backend.schemas.schemas import RunbookCreate, RunbookOut, RunbookUpdate
from backend.services import runbook_service

router = APIRouter(prefix="/api/runbooks", tags=["Runbooks"])


@router.get("", response_model=List[RunbookOut])
def list_runbooks(
    search: Optional[str] = None,
    service: Optional[str] = None,
    category: Optional[str] = None,
    db: Session = Depends(get_db),
):
    return runbook_service.list_runbooks(db, search=search, service=service, category=category)


@router.post("", response_model=RunbookOut, status_code=status.HTTP_201_CREATED, dependencies=[Depends(require_access)])
def create_runbook(payload: RunbookCreate, db: Session = Depends(get_db)):
    return runbook_service.create_runbook(db, payload)


@router.get("/{runbook_id}", response_model=RunbookOut)
def get_runbook(runbook_id: int, db: Session = Depends(get_db)):
    rb = runbook_service.get_runbook(db, runbook_id)
    if not rb:
        raise HTTPException(status_code=404, detail="Runbook not found.")
    return rb


@router.patch("/{runbook_id}", response_model=RunbookOut, dependencies=[Depends(require_access)])
def update_runbook(runbook_id: int, payload: RunbookUpdate, db: Session = Depends(get_db)):
    rb = runbook_service.update_runbook(db, runbook_id, payload)
    if not rb:
        raise HTTPException(status_code=404, detail="Runbook not found.")
    return rb


@router.delete("/{runbook_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_access)])
def delete_runbook(runbook_id: int, db: Session = Depends(get_db)):
    if not runbook_service.delete_runbook(db, runbook_id):
        raise HTTPException(status_code=404, detail="Runbook not found.")
    return None
