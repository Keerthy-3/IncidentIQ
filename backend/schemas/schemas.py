from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field


EnvironmentType = Literal["Production", "Staging", "Development"]
SeverityType = Literal["Critical", "High", "Medium", "Low"]
StatusType = Literal["Open", "Investigating", "Mitigating", "Resolved", "Reopened"]


class IncidentNoteCreate(BaseModel):
    author: str = Field(default="On-Call Engineer", min_length=1, max_length=120)
    content: str = Field(..., min_length=1, max_length=5000)
    note_type: str = Field(default="note", max_length=40)


class IncidentNoteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    incident_id: int
    author: str
    content: str
    note_type: str
    created_at: datetime


class InvestigationReportOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    incident_id: int
    summary: str
    probable_root_cause: str
    root_cause_confidence: str
    confidence_score: float
    evidence: List[str]
    similar_historical_incidents: List[Dict[str, Any]]
    previous_resolutions: List[str]
    recommended_steps: List[Dict[str, Any]]
    impact_assessment: str
    risk_assessment: str
    next_actions: List[str]
    missing_information: List[str]
    relevant_runbooks: List[Dict[str, Any]]
    memory_explanation: str
    recalled_memories: List[Dict[str, Any]]
    model_used: str
    status: str
    error_message: Optional[str] = None
    engineer_review_status: str
    created_at: datetime


class VerifiedResolutionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    incident_id: int
    confirmed_root_cause: str
    resolution_steps: List[str]
    prevention_recommendations: str
    runbook_references: List[str]
    confirmed_by: str
    outcome: str
    memory_retained: bool
    memory_document_id: str
    confirmed_at: datetime


class MemoryOperationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    incident_id: Optional[int] = None
    incident_key: Optional[str] = None
    operation_type: str
    bank_id: str
    document_id: Optional[str] = None
    query_or_summary: str
    status: str
    results_count: int
    error_message: Optional[str] = None
    payload_snapshot: Dict[str, Any] = Field(default_factory=dict)
    created_at: datetime


class IncidentCreate(BaseModel):
    incident_key: Optional[str] = Field(default=None, max_length=50)
    title: str = Field(..., min_length=3, max_length=255)
    description: str = Field(..., min_length=5)
    affected_service: str = Field(..., min_length=2, max_length=120)
    environment: EnvironmentType = "Production"
    severity: SeverityType = "High"
    category: str = Field(default="General", max_length=80)
    error_message: str = Field(default="")
    logs: str = Field(default="")
    additional_context: str = Field(default="")
    assigned_engineer: str = Field(default="Unassigned", max_length=120)
    tags: List[str] = Field(default_factory=list)
    incident_timestamp: Optional[datetime] = None


class IncidentUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=3, max_length=255)
    description: Optional[str] = Field(default=None, min_length=5)
    affected_service: Optional[str] = Field(default=None, min_length=2, max_length=120)
    environment: Optional[EnvironmentType] = None
    severity: Optional[SeverityType] = None
    status: Optional[StatusType] = None
    category: Optional[str] = Field(default=None, max_length=80)
    error_message: Optional[str] = None
    logs: Optional[str] = None
    additional_context: Optional[str] = None
    assigned_engineer: Optional[str] = Field(default=None, max_length=120)
    tags: Optional[List[str]] = None


class IncidentListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    incident_key: str
    title: str
    description: str
    affected_service: str
    environment: str
    severity: str
    status: str
    category: str
    assigned_engineer: str
    tags: List[str]
    is_demo: bool
    has_historical_memory: bool
    ai_investigation_status: str
    incident_timestamp: datetime
    created_at: datetime
    updated_at: datetime
    resolved_at: Optional[datetime] = None


class IncidentDetail(IncidentListItem):
    error_message: str
    logs: str
    additional_context: str
    notes: List[IncidentNoteOut] = Field(default_factory=list)
    investigations: List[InvestigationReportOut] = Field(default_factory=list)
    resolution: Optional[VerifiedResolutionOut] = None
    memory_operations: List[MemoryOperationOut] = Field(default_factory=list)


class IncidentResolveRequest(BaseModel):
    confirmed_root_cause: str = Field(..., min_length=5)
    resolution_steps: List[str] = Field(..., min_length=1)
    prevention_recommendations: str = Field(default="")
    runbook_references: List[str] = Field(default_factory=list)
    confirmed_by: str = Field(default="Senior SRE", min_length=1, max_length=120)


class IncidentReopenRequest(BaseModel):
    reason: str = Field(default="Incident recurred", min_length=3)
    author: str = Field(default="On-Call Engineer", max_length=120)


class InvestigationReviewRequest(BaseModel):
    review_status: Literal["accepted", "rejected"]
    notes: Optional[str] = None


class RunbookCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=255)
    description: str = Field(..., min_length=5)
    service: str = Field(..., min_length=2, max_length=120)
    category: str = Field(..., min_length=2, max_length=80)
    incident_types: List[str] = Field(default_factory=list)
    prerequisites: List[str] = Field(default_factory=list)
    troubleshooting_steps: List[str] = Field(default_factory=list)
    resolution_steps: List[str] = Field(default_factory=list)
    risk_information: str = Field(default="")
    author: str = Field(default="Platform Engineering", max_length=120)


class RunbookUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=3, max_length=255)
    description: Optional[str] = None
    service: Optional[str] = None
    category: Optional[str] = None
    incident_types: Optional[List[str]] = None
    prerequisites: Optional[List[str]] = None
    troubleshooting_steps: Optional[List[str]] = None
    resolution_steps: Optional[List[str]] = None
    risk_information: Optional[str] = None
    author: Optional[str] = None


class RunbookOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    description: str
    service: str
    category: str
    incident_types: List[str]
    prerequisites: List[str]
    troubleshooting_steps: List[str]
    resolution_steps: List[str]
    risk_information: str
    author: str
    created_at: datetime
    updated_at: datetime


class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    message: str
    notification_type: str
    incident_id: Optional[int] = None
    incident_key: Optional[str] = None
    is_read: bool
    created_at: datetime
