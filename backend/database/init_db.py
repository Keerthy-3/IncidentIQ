import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.database.session import Base, SessionLocal, engine
from backend.models.models import (
    Incident,
    IncidentNote,
    Notification,
    Runbook,
    VerifiedResolution,
)

_BACKEND_SAMPLE_PATH = Path(__file__).resolve().parent.parent / "data" / "sample_incidents.json"
_ROOT_SAMPLE_PATH = Path(__file__).resolve().parent.parent.parent / "data" / "sample_incidents.json"
SAMPLE_DATA_PATH = _ROOT_SAMPLE_PATH if _ROOT_SAMPLE_PATH.exists() else _BACKEND_SAMPLE_PATH


DEFAULT_RUNBOOKS = [
    {
        "title": "PostgreSQL Connection Pool Exhaustion Recovery",
        "description": "Standard operating procedure for diagnosing and mitigating database connection pool exhaustion and connection leaks in production services.",
        "service": "payments-api",
        "category": "Database",
        "incident_types": ["connection_pool_exhaustion", "db_timeout", "pool_overflow"],
        "prerequisites": [
            "Read/admin access to PostgreSQL / PgBouncer metrics",
            "Kubernetes or container orchestration read access for affected service",
            "Access to application APM traces",
        ],
        "troubleshooting_steps": [
            "Inspect active, idle, and idle-in-transaction connections via pg_stat_activity",
            "Check PgBouncer pool wait queue depth and server_login/client_wait times",
            "Review recent deployments or traffic spikes affecting DB session lifecycle",
            "Verify SQLAlchemy/driver pool_size, max_overflow, and pool_timeout settings",
        ],
        "resolution_steps": [
            "Inspect connection lifecycle and identify unclosed sessions or leaks",
            "Address connection leaks in code paths missing context managers or finally blocks",
            "Correct the connection pool configuration (pool_size, max_overflow, pool_recycle)",
            "Restart affected workers in a rolling manner to clear leaked connections",
            "Monitor active connections and p99 latency for 15 minutes post-mitigation",
        ],
        "risk_information": "Rolling restarts briefly reduce available worker capacity; ensure at least 50% healthy replicas remain active. Never terminate active payment transactions blindly without checking lock state.",
        "author": "Database Reliability Engineering",
    },
    {
        "title": "API Gateway Latency Spike & Circuit Breaker Playbook",
        "description": "Diagnostic and mitigation steps for elevated p95/p99 latency and downstream retry storms.",
        "service": "catalog-gateway",
        "category": "Network",
        "incident_types": ["latency_spike", "upstream_timeout", "retry_storm"],
        "prerequisites": [
            "Access to distributed tracing (OpenTelemetry/Datadog)",
            "Ingress gateway configuration access",
        ],
        "troubleshooting_steps": [
            "Identify which downstream dependency contributes >70% of p99 span duration",
            "Check retry rate and circuit breaker state transitions",
            "Verify DNS resolution and connection keep-alive health",
        ],
        "resolution_steps": [
            "Enable or tighten circuit breaker thresholds on degraded downstream upstreams",
            "Reduce aggressive retry counts and ensure exponential backoff with jitter",
            "Enable short-TTL response caching for hot read endpoints",
        ],
        "risk_information": "Aggressive circuit breaking may return degraded responses; coordinate with product owners for user-facing fallbacks.",
        "author": "Platform Networking Team",
    },
    {
        "title": "Kubernetes Pod OOMKill & Memory Leak Triage",
        "description": "Steps to isolate heap growth, capture memory profiles, and stabilize OOMKilled services.",
        "service": "image-processor",
        "category": "Memory",
        "incident_types": ["oomkill", "memory_leak", "rss_growth"],
        "prerequisites": [
            "kubectl describe/logs permissions",
            "Prometheus container_memory_working_set_bytes dashboard",
        ],
        "troubleshooting_steps": [
            "Confirm exit code 137 in pod termination state",
            "Compare container_memory_working_set_bytes trend over 6-24 hours",
            "Inspect recent dependency upgrades or cache configuration changes",
        ],
        "resolution_steps": [
            "Capture heap snapshot from staging or canary replica before restarting",
            "Bound in-memory caches and ensure stream/buffer resources are closed",
            "Temporarily increase memory limit only as a short-term mitigation while deploying fix",
        ],
        "risk_information": "Raising memory limits without fixing the leak only delays OOMKill and risks node-level eviction.",
        "author": "Core Infrastructure SRE",
    },
    {
        "title": "Redis Cache Eviction Storm Mitigation",
        "description": "Runbook for handling Redis maxmemory exhaustion and sudden cache hit-rate drops.",
        "service": "session-store",
        "category": "Cache",
        "incident_types": ["redis_oom", "cache_eviction", "hit_rate_drop"],
        "prerequisites": [
            "Redis CLI / metrics access",
            "Primary database read capacity visibility",
        ],
        "troubleshooting_steps": [
            "Check Redis INFO memory and evicted_keys rate",
            "Run bigkeys/memkeys sampling to identify oversized key prefixes",
            "Verify TTLs are set on newly introduced key patterns",
        ],
        "resolution_steps": [
            "Compress or trim oversized session payloads",
            "Scale Redis cluster memory or shard keyspace",
            "Protect primary database with rate limiting while cache warms",
        ],
        "risk_information": "Flushing Redis keys in production will log out active users and spike database load.",
        "author": "Core Infrastructure SRE",
    },
]


def init_db() -> None:
    """Create all database tables if they do not exist."""
    Base.metadata.create_all(bind=engine)


def seed_database(db: Session) -> dict:
    """Idempotently seed synthetic incidents, runbooks, and initial notifications."""
    created_incidents = 0
    created_runbooks = 0

    if db.query(Runbook).count() == 0:
        for rb in DEFAULT_RUNBOOKS:
            db.add(Runbook(**rb))
            created_runbooks += 1
        db.flush()

    if db.query(Incident).count() == 0 and SAMPLE_DATA_PATH.exists():
        raw_items = json.loads(SAMPLE_DATA_PATH.read_text(encoding="utf-8"))
        now = datetime.now(timezone.utc)
        for item in raw_items:
            hours_ago = item.get("hours_ago", 24)
            created_at = now - timedelta(hours=hours_ago)
            res_mins = item.get("resolution_minutes")
            resolved_at = (
                created_at + timedelta(minutes=res_mins)
                if res_mins is not None and item.get("status") == "Resolved"
                else None
            )

            inc = Incident(
                incident_key=item["incident_key"],
                title=item["title"],
                description=item["description"],
                affected_service=item["affected_service"],
                environment=item["environment"],
                severity=item["severity"],
                status=item["status"],
                category=item["category"],
                error_message=item.get("error_message", ""),
                logs=item.get("logs", ""),
                additional_context=item.get("additional_context", ""),
                assigned_engineer=item.get("assigned_engineer", "Unassigned"),
                tags=item.get("tags", []),
                is_demo=True,
                has_historical_memory=False,
                ai_investigation_status="not_started",
                incident_timestamp=created_at,
                created_at=created_at,
                updated_at=resolved_at or created_at,
                resolved_at=resolved_at,
            )
            db.add(inc)
            db.flush()

            db.add(
                IncidentNote(
                    incident_id=inc.id,
                    author="IncidentIQ Seed",
                    content=f"Synthetic demonstration incident seeded for {inc.affected_service}.",
                    note_type="system",
                    created_at=created_at,
                )
            )

            if item.get("status") == "Resolved" and item.get("confirmed_root_cause"):
                db.add(
                    VerifiedResolution(
                        incident_id=inc.id,
                        confirmed_root_cause=item["confirmed_root_cause"],
                        resolution_steps=item.get("resolution_steps", []),
                        prevention_recommendations=item.get("prevention_recommendations", ""),
                        runbook_references=[],
                        confirmed_by=item.get("assigned_engineer", "Senior SRE"),
                        outcome="Resolved",
                        memory_retained=False,
                        memory_document_id="",
                        confirmed_at=resolved_at or created_at,
                    )
                )

            created_incidents += 1

        db.add(
            Notification(
                title="Synthetic Demo Workspace Ready",
                message=f"Seeded {created_incidents} synthetic incidents and {created_runbooks} runbooks for demonstration.",
                notification_type="incident_created",
                is_read=False,
            )
        )

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        return {"created_incidents": 0, "created_runbooks": 0}
    return {"created_incidents": created_incidents, "created_runbooks": created_runbooks}


def initialize_and_seed() -> dict:
    init_db()
    db = SessionLocal()
    try:
        return seed_database(db)
    finally:
        db.close()
