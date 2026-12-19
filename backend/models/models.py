from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from backend.database.session import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Incident(Base):
    __tablename__ = "incidents"

    id = Column(Integer, primary_key=True, index=True)
    incident_key = Column(String(50), unique=True, index=True, nullable=False)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=False)
    affected_service = Column(String(120), index=True, nullable=False)
    environment = Column(String(50), default="Production", nullable=False)
    severity = Column(String(30), index=True, default="High", nullable=False)
    status = Column(String(30), index=True, default="Open", nullable=False)
    category = Column(String(80), default="General", nullable=False)
    error_message = Column(Text, default="", nullable=False)
    logs = Column(Text, default="", nullable=False)
    additional_context = Column(Text, default="", nullable=False)
    assigned_engineer = Column(String(120), default="Unassigned", nullable=False)
    tags = Column(JSON, default=list, nullable=False)
    is_demo = Column(Boolean, default=False, nullable=False)
    has_historical_memory = Column(Boolean, default=False, nullable=False)
    ai_investigation_status = Column(String(30), default="not_started", nullable=False)
    incident_timestamp = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)
    resolved_at = Column(DateTime(timezone=True), nullable=True)

    notes = relationship("IncidentNote", back_populates="incident", cascade="all, delete-orphan", order_by="IncidentNote.created_at.desc()")
    investigations = relationship("InvestigationReport", back_populates="incident", cascade="all, delete-orphan", order_by="InvestigationReport.created_at.desc()")
    resolution = relationship("VerifiedResolution", back_populates="incident", uselist=False, cascade="all, delete-orphan")
    memory_operations = relationship("MemoryOperation", back_populates="incident", cascade="all, delete-orphan", order_by="MemoryOperation.created_at.desc()")


class IncidentNote(Base):
    __tablename__ = "incident_notes"

    id = Column(Integer, primary_key=True, index=True)
    incident_id = Column(Integer, ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True)
    author = Column(String(120), default="On-Call Engineer", nullable=False)
    content = Column(Text, nullable=False)
    note_type = Column(String(40), default="note", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    incident = relationship("Incident", back_populates="notes")


class InvestigationReport(Base):
    __tablename__ = "investigation_reports"

    id = Column(Integer, primary_key=True, index=True)
    incident_id = Column(Integer, ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True)
    summary = Column(Text, default="", nullable=False)
    probable_root_cause = Column(Text, default="", nullable=False)
    root_cause_confidence = Column(String(40), default="Low", nullable=False)
    confidence_score = Column(Float, default=0.0, nullable=False)
    evidence = Column(JSON, default=list, nullable=False)
    similar_historical_incidents = Column(JSON, default=list, nullable=False)
    previous_resolutions = Column(JSON, default=list, nullable=False)
    recommended_steps = Column(JSON, default=list, nullable=False)
    impact_assessment = Column(Text, default="", nullable=False)
    risk_assessment = Column(Text, default="", nullable=False)
    next_actions = Column(JSON, default=list, nullable=False)
    missing_information = Column(JSON, default=list, nullable=False)
    relevant_runbooks = Column(JSON, default=list, nullable=False)
    memory_explanation = Column(Text, default="", nullable=False)
    recalled_memories = Column(JSON, default=list, nullable=False)
    model_used = Column(String(120), default="", nullable=False)
    status = Column(String(30), default="completed", nullable=False)
    error_message = Column(Text, nullable=True)
    engineer_review_status = Column(String(30), default="pending", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    incident = relationship("Incident", back_populates="investigations")


class VerifiedResolution(Base):
    __tablename__ = "verified_resolutions"

    id = Column(Integer, primary_key=True, index=True)
    incident_id = Column(Integer, ForeignKey("incidents.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    confirmed_root_cause = Column(Text, nullable=False)
    resolution_steps = Column(JSON, default=list, nullable=False)
    prevention_recommendations = Column(Text, default="", nullable=False)
    runbook_references = Column(JSON, default=list, nullable=False)
    confirmed_by = Column(String(120), default="Senior SRE", nullable=False)
    outcome = Column(String(60), default="Resolved", nullable=False)
    memory_retained = Column(Boolean, default=False, nullable=False)
    memory_document_id = Column(String(150), default="", nullable=False)
    confirmed_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    incident = relationship("Incident", back_populates="resolution")


class Runbook(Base):
    __tablename__ = "runbooks"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=False)
    service = Column(String(120), index=True, nullable=False)
    category = Column(String(80), index=True, nullable=False)
    incident_types = Column(JSON, default=list, nullable=False)
    prerequisites = Column(JSON, default=list, nullable=False)
    troubleshooting_steps = Column(JSON, default=list, nullable=False)
    resolution_steps = Column(JSON, default=list, nullable=False)
    risk_information = Column(Text, default="", nullable=False)
    author = Column(String(120), default="Platform Engineering", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class MemoryOperation(Base):
    __tablename__ = "memory_operations"

    id = Column(Integer, primary_key=True, index=True)
    incident_id = Column(Integer, ForeignKey("incidents.id", ondelete="SET NULL"), nullable=True, index=True)
    incident_key = Column(String(50), nullable=True)
    operation_type = Column(String(20), index=True, nullable=False)  # recall | retain
    bank_id = Column(String(150), nullable=False)
    document_id = Column(String(150), nullable=True)
    query_or_summary = Column(Text, default="", nullable=False)
    status = Column(String(30), index=True, nullable=False)  # success | failed | not_configured
    results_count = Column(Integer, default=0, nullable=False)
    error_message = Column(Text, nullable=True)
    payload_snapshot = Column(JSON, default=dict, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    incident = relationship("Incident", back_populates="memory_operations")


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    message = Column(Text, nullable=False)
    notification_type = Column(String(50), index=True, nullable=False)
    incident_id = Column(Integer, nullable=True)
    incident_key = Column(String(50), nullable=True)
    is_read = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
