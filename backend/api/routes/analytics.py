from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from backend.database.session import get_db
from backend.services import analytics_service

router = APIRouter(prefix="/api/analytics", tags=["Analytics"])


@router.get("/overview")
def analytics_overview(days: Optional[int] = Query(default=30), db: Session = Depends(get_db)):
    return analytics_service.get_full_analytics(db, days=days)


@router.get("/incidents")
def analytics_incidents(days: Optional[int] = Query(default=30), db: Session = Depends(get_db)):
    charts = analytics_service.get_dashboard_charts(db, days=days)
    return {
        "incidents_over_time": charts["incidents_over_time"],
        "by_severity": charts["by_severity"],
        "by_status": charts["by_status"],
        "by_category": charts["by_category"],
    }


@router.get("/services")
def analytics_services(days: Optional[int] = Query(default=30), db: Session = Depends(get_db)):
    charts = analytics_service.get_dashboard_charts(db, days=days)
    return {"top_services": charts["top_services"]}


@router.get("/resolutions")
def analytics_resolutions(days: Optional[int] = Query(default=30), db: Session = Depends(get_db)):
    full = analytics_service.get_full_analytics(db, days=days)
    return {
        "avg_resolution_minutes": full["overview"]["avg_resolution_minutes"],
        "resolution_time_trends": full["charts"]["resolution_time_trends"],
        "top_root_causes": full["top_root_causes"],
        "top_resolutions": full["top_resolutions"],
    }
