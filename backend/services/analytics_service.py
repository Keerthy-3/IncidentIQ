from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session

from backend.models.models import Incident, MemoryOperation, VerifiedResolution


def _filter_by_days(incidents: List[Incident], days: Optional[int]) -> List[Incident]:
    if not days or days <= 0:
        return incidents
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    filtered = []
    for inc in incidents:
        ts = inc.created_at
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
        if ts >= cutoff:
            filtered.append(inc)
    return filtered


def get_dashboard_stats(db: Session, days: Optional[int] = None) -> Dict[str, Any]:
    all_incidents = _filter_by_days(db.query(Incident).all(), days)
    total = len(all_incidents)
    active = sum(1 for i in all_incidents if i.status in ("Open", "Investigating", "Mitigating", "Reopened"))
    critical = sum(1 for i in all_incidents if i.severity == "Critical" and i.status != "Resolved")
    resolved = sum(1 for i in all_incidents if i.status == "Resolved")
    with_memory = sum(1 for i in all_incidents if i.has_historical_memory)

    res_times = []
    for i in all_incidents:
        if i.resolved_at and i.created_at:
            c = i.created_at if i.created_at.tzinfo else i.created_at.replace(tzinfo=timezone.utc)
            r = i.resolved_at if i.resolved_at.tzinfo else i.resolved_at.replace(tzinfo=timezone.utc)
            mins = max(0.0, (r - c).total_seconds() / 60.0)
            res_times.append(mins)

    avg_resolution_minutes = round(sum(res_times) / len(res_times), 1) if res_times else None

    return {
        "total_incidents": total,
        "active_incidents": active,
        "critical_incidents": critical,
        "resolved_incidents": resolved,
        "avg_resolution_minutes": avg_resolution_minutes,
        "incidents_with_historical_memory": with_memory,
    }


def get_dashboard_charts(db: Session, days: Optional[int] = 30) -> Dict[str, Any]:
    incidents = _filter_by_days(db.query(Incident).all(), days)

    by_severity = Counter(i.severity for i in incidents)
    by_status = Counter(i.status for i in incidents)
    by_service = Counter(i.affected_service for i in incidents)
    by_category = Counter(i.category for i in incidents)

    date_buckets: Dict[str, int] = defaultdict(int)
    res_buckets: Dict[str, List[float]] = defaultdict(list)

    for i in incidents:
        c = i.created_at if i.created_at.tzinfo else i.created_at.replace(tzinfo=timezone.utc)
        day_str = c.strftime("%Y-%m-%d")
        date_buckets[day_str] += 1
        if i.resolved_at:
            r = i.resolved_at if i.resolved_at.tzinfo else i.resolved_at.replace(tzinfo=timezone.utc)
            res_buckets[day_str].append(max(0.0, (r - c).total_seconds() / 60.0))

    sorted_days = sorted(date_buckets.keys())
    incidents_over_time = [{"date": d, "count": date_buckets[d]} for d in sorted_days]
    resolution_time_trends = [
        {
            "date": d,
            "avg_minutes": round(sum(res_buckets[d]) / len(res_buckets[d]), 1),
        }
        for d in sorted(res_buckets.keys())
        if res_buckets[d]
    ]

    return {
        "incidents_over_time": incidents_over_time,
        "by_severity": [
            {"name": sev, "value": by_severity.get(sev, 0)}
            for sev in ["Critical", "High", "Medium", "Low"]
        ],
        "by_status": [
            {"name": st, "value": by_status.get(st, 0)}
            for st in ["Open", "Investigating", "Mitigating", "Resolved", "Reopened"]
        ],
        "top_services": [
            {"service": svc, "count": cnt}
            for svc, cnt in by_service.most_common(8)
        ],
        "by_category": [
            {"category": cat, "count": cnt}
            for cat, cnt in by_category.most_common(8)
        ],
        "resolution_time_trends": resolution_time_trends,
    }


def get_full_analytics(db: Session, days: Optional[int] = 30) -> Dict[str, Any]:
    stats = get_dashboard_stats(db, days)
    charts = get_dashboard_charts(db, days)

    resolutions = db.query(VerifiedResolution).all()
    root_causes = Counter(r.confirmed_root_cause for r in resolutions if r.confirmed_root_cause)
    step_counts = Counter()
    for r in resolutions:
        for s in r.resolution_steps or []:
            step_counts[s] += 1

    mem_ops = db.query(MemoryOperation).all()
    if days and days > 0:
        cutoff = datetime.now(timezone.utc) - timedelta(days=days)
        mem_ops = [
            m for m in mem_ops
            if (m.created_at if m.created_at.tzinfo else m.created_at.replace(tzinfo=timezone.utc)) >= cutoff
        ]

    recall_ops = [m for m in mem_ops if m.operation_type == "recall"]
    retain_ops = [m for m in mem_ops if m.operation_type == "retain"]

    return {
        "overview": stats,
        "charts": charts,
        "top_root_causes": [
            {"root_cause": rc, "count": cnt} for rc, cnt in root_causes.most_common(5)
        ],
        "top_resolutions": [
            {"step": st, "count": cnt} for st, cnt in step_counts.most_common(6)
        ],
        "memory_activity": {
            "total_recalls": len(recall_ops),
            "successful_recalls": sum(1 for m in recall_ops if m.status == "success"),
            "total_retains": len(retain_ops),
            "successful_retains": sum(1 for m in retain_ops if m.status == "success"),
            "failed_operations": sum(1 for m in mem_ops if m.status == "failed"),
        },
    }
