from datetime import datetime, timezone
import logging
from typing import Any, Dict, List
from sqlalchemy.orm import Session

from backend.models.models import (
    Incident,
    IncidentNote,
    InvestigationReport,
    VerifiedResolution,
)
from backend.schemas.schemas import IncidentResolveRequest
from backend.services.hindsight_service import HindsightService
from backend.services.llm_service import LLMService
from backend.services.notification_service import create_notification
from backend.services.runbook_service import find_relevant_runbooks

logger = logging.getLogger(__name__)


class IncidentResponseAgent:
    """
    Structured AI Incident Investigation Agent:
    1. Normalizes incident context.
    2. Recalls relevant historical incidents from Hindsight.
    3. Finds relevant internal runbooks.
    4. Invokes Groq LLM for structured root-cause & remediation analysis.
    5. Persists InvestigationReport (or genuine failure report if LLM fails).
    6. Retains verified post-mortems in Hindsight ONLY after engineer confirmation.
    """

    def __init__(
        self,
        hindsight_service: HindsightService | None = None,
        llm_service: LLMService | None = None,
    ) -> None:
        self.hindsight = hindsight_service or HindsightService()
        self.llm = llm_service or LLMService()

    def _normalize_incident_context(self, incident: Incident) -> Dict[str, Any]:
        return {
            "incident_id": incident.incident_key,
            "title": incident.title,
            "description": incident.description,
            "affected_service": incident.affected_service,
            "environment": incident.environment,
            "severity": incident.severity,
            "category": incident.category,
            "error_message": incident.error_message,
            "logs": incident.logs,
            "additional_context": incident.additional_context,
            "tags": incident.tags or [],
            "timestamp": incident.incident_timestamp.isoformat()
            if incident.incident_timestamp
            else None,
        }

    async def investigate(self, db: Session, incident: Incident) -> InvestigationReport:
        if incident.status == "Open":
            incident.status = "Investigating"

        incident_context = self._normalize_incident_context(incident)

        # Step 1: Real Hindsight Recall
        recall_result = await self.hindsight.recall_similar_incidents(db, incident)
        recalled_memories: List[Dict[str, Any]] = recall_result.get("memories", [])

        # Step 2: Find relevant runbooks
        search_blob = f"{incident.title} {incident.description} {incident.error_message} {incident.logs}"
        runbooks = find_relevant_runbooks(
            db, incident.affected_service, incident.category, search_blob
        )
        runbook_dicts = [
            {
                "id": rb.id,
                "title": rb.title,
                "service": rb.service,
                "category": rb.category,
                "troubleshooting_steps": rb.troubleshooting_steps,
                "resolution_steps": rb.resolution_steps,
                "risk_information": rb.risk_information,
            }
            for rb in runbooks
        ]

        # Step 3: Call Groq LLM
        try:
            analysis = await self.llm.analyze_incident(
                incident_context=incident_context,
                recalled_memories=recalled_memories,
                relevant_runbooks=runbook_dicts,
            )

            memory_explanation = analysis.get("memory_explanation", "")
            if recall_result["status"] == "not_configured" and not memory_explanation:
                memory_explanation = (
                    "Hindsight memory is not configured; analysis was performed without historical memory."
                )
            elif recall_result["status"] == "failed":
                memory_explanation = (
                    f"Hindsight recall failed ({recall_result.get('error')}); analysis proceeded using current incident data and runbooks only."
                )

            report = InvestigationReport(
                incident_id=incident.id,
                summary=analysis.get("summary", ""),
                probable_root_cause=analysis.get("probable_root_cause", ""),
                root_cause_confidence=analysis.get("root_cause_confidence", "Medium"),
                confidence_score=float(analysis.get("confidence_score", 0.5) or 0.5),
                evidence=analysis.get("evidence", []),
                similar_historical_incidents=analysis.get("similar_historical_incidents", []),
                previous_resolutions=analysis.get("previous_resolutions", []),
                recommended_steps=analysis.get("recommended_steps", []),
                impact_assessment=analysis.get("impact_assessment", ""),
                risk_assessment=analysis.get("risk_assessment", ""),
                next_actions=analysis.get("next_actions", []),
                missing_information=analysis.get("missing_information", []),
                relevant_runbooks=[
                    {"id": rb.id, "title": rb.title, "service": rb.service, "category": rb.category}
                    for rb in runbooks
                ],
                memory_explanation=memory_explanation,
                recalled_memories=recalled_memories,
                model_used=analysis.get("_model_used", ""),
                status="completed",
                error_message=None,
                engineer_review_status="pending",
            )
            incident.ai_investigation_status = "completed"
            db.add(report)
            db.add(
                IncidentNote(
                    incident_id=incident.id,
                    author="IncidentIQ Agent",
                    content=(
                        f"AI investigation completed using {report.model_used}. "
                        f"Hindsight recall status: {recall_result['status']} ({len(recalled_memories)} memories)."
                    ),
                    note_type="ai_review",
                )
            )
            create_notification(
                db=db,
                title=f"AI Investigation Complete ({incident.incident_key})",
                message=f"Structured root-cause report ready ({report.root_cause_confidence} confidence).",
                notification_type="investigation_completed",
                incident_id=incident.id,
                incident_key=incident.incident_key,
            )
            db.commit()
            db.refresh(report)
            return report

        except Exception as exc:
            logger.exception("AI investigation failed for %s", incident.incident_key)
            err_msg = str(exc)
            report = InvestigationReport(
                incident_id=incident.id,
                summary="AI investigation could not be completed due to an LLM provider error.",
                probable_root_cause="",
                root_cause_confidence="Low",
                confidence_score=0.0,
                evidence=[],
                similar_historical_incidents=[],
                previous_resolutions=[],
                recommended_steps=[],
                impact_assessment="",
                risk_assessment="",
                next_actions=[],
                missing_information=[],
                relevant_runbooks=[
                    {"id": rb.id, "title": rb.title, "service": rb.service, "category": rb.category}
                    for rb in runbooks
                ],
                memory_explanation=(
                    f"Hindsight recall status: {recall_result['status']} ({len(recalled_memories)} memories retrieved)."
                ),
                recalled_memories=recalled_memories,
                model_used=self.llm.settings.GROQ_MODEL,
                status="failed",
                error_message=err_msg,
                engineer_review_status="pending",
            )
            incident.ai_investigation_status = "failed"
            db.add(report)
            db.commit()
            db.refresh(report)
            return report

    async def confirm_and_retain(
        self, db: Session, incident: Incident, payload: IncidentResolveRequest
    ) -> Dict[str, Any]:
        """Confirm root cause & resolution, mark incident Resolved, and retain in Hindsight."""
        now = datetime.now(timezone.utc)
        incident.status = "Resolved"
        incident.resolved_at = now

        resolution = (
            db.query(VerifiedResolution)
            .filter(VerifiedResolution.incident_id == incident.id)
            .first()
        )
        if resolution:
            resolution.confirmed_root_cause = payload.confirmed_root_cause
            resolution.resolution_steps = payload.resolution_steps
            resolution.prevention_recommendations = payload.prevention_recommendations
            resolution.runbook_references = payload.runbook_references
            resolution.confirmed_by = payload.confirmed_by
            resolution.confirmed_at = now
        else:
            resolution = VerifiedResolution(
                incident_id=incident.id,
                confirmed_root_cause=payload.confirmed_root_cause,
                resolution_steps=payload.resolution_steps,
                prevention_recommendations=payload.prevention_recommendations,
                runbook_references=payload.runbook_references,
                confirmed_by=payload.confirmed_by,
                outcome="Resolved",
                memory_retained=False,
                memory_document_id="",
                confirmed_at=now,
            )
            db.add(resolution)

        db.add(
            IncidentNote(
                incident_id=incident.id,
                author=payload.confirmed_by,
                content=f"Resolution confirmed. Root cause: {payload.confirmed_root_cause}",
                note_type="status_change",
            )
        )
        create_notification(
            db=db,
            title=f"Incident Resolved ({incident.incident_key})",
            message=f"Root cause confirmed by {payload.confirmed_by}.",
            notification_type="resolution_confirmed",
            incident_id=incident.id,
            incident_key=incident.incident_key,
        )
        db.commit()
        db.refresh(resolution)

        # Retain verified post-mortem in Hindsight
        retain_result = await self.hindsight.retain_verified_resolution(
            db=db, incident=incident, resolution=resolution
        )
        db.refresh(incident)
        db.refresh(resolution)
        return {
            "incident": incident,
            "resolution": resolution,
            "memory_retention": retain_result,
        }
