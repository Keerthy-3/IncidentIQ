import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from hindsight_client import Hindsight
from sqlalchemy.orm import Session

from backend.core.config import get_settings
from backend.models.models import Incident, MemoryOperation, VerifiedResolution
from backend.services.notification_service import create_notification

logger = logging.getLogger(__name__)


class HindsightService:
    """Persistent AI memory service backed by Hindsight (hindsight-client)."""

    def __init__(self) -> None:
        self.settings = get_settings()

    def _create_client(self) -> Hindsight:
        if not self.settings.hindsight_configured:
            raise ValueError(
                "Hindsight is not configured. Set HINDSIGHT_BASE_URL, HINDSIGHT_API_KEY, and HINDSIGHT_BANK_ID in .env."
            )
        return Hindsight(
            base_url=self.settings.HINDSIGHT_BASE_URL.rstrip("/"),
            api_key=self.settings.HINDSIGHT_API_KEY or None,
            timeout=float(self.settings.HINDSIGHT_TIMEOUT_SECONDS),
        )

    async def check_health(self) -> Dict[str, Any]:
        if not self.settings.hindsight_configured:
            return {
                "configured": False,
                "connected": False,
                "base_url": self.settings.HINDSIGHT_BASE_URL,
                "bank_id": self.settings.HINDSIGHT_BANK_ID,
                "error": "Hindsight is not configured. Set HINDSIGHT_BASE_URL and HINDSIGHT_API_KEY in .env.",
            }
        client = self._create_client()
        try:
            version_info = await client.aget_version()
            return {
                "configured": True,
                "connected": True,
                "base_url": self.settings.HINDSIGHT_BASE_URL,
                "bank_id": self.settings.HINDSIGHT_BANK_ID,
                "version": str(version_info) if version_info else "connected",
                "error": None,
            }
        except Exception as exc:
            return {
                "configured": True,
                "connected": False,
                "base_url": self.settings.HINDSIGHT_BASE_URL,
                "bank_id": self.settings.HINDSIGHT_BANK_ID,
                "error": f"Hindsight connection failed: {exc}",
            }
        finally:
            try:
                await client.aclose()
            except Exception:
                pass

    def build_recall_query(self, incident: Incident) -> str:
        parts = [
            f"Service: {incident.affected_service}",
            f"Environment: {incident.environment}",
            f"Title: {incident.title}",
            f"Symptoms: {incident.description}",
        ]
        if incident.error_message:
            parts.append(f"Error: {incident.error_message}")
        if incident.logs:
            parts.append(f"Logs excerpt: {incident.logs[:500]}")
        return "\n".join(parts)

    async def recall_similar_incidents(
        self, db: Session, incident: Incident
    ) -> Dict[str, Any]:
        """Query Hindsight for similar historical incidents and verified resolutions."""
        bank_id = self.settings.HINDSIGHT_BANK_ID
        query = self.build_recall_query(incident)

        if not self.settings.hindsight_configured:
            err = "Hindsight is not configured. Set HINDSIGHT_BASE_URL, HINDSIGHT_API_KEY, and HINDSIGHT_BANK_ID in .env."
            op = MemoryOperation(
                incident_id=incident.id,
                incident_key=incident.incident_key,
                operation_type="recall",
                bank_id=bank_id or "unconfigured",
                query_or_summary=query[:500],
                status="not_configured",
                results_count=0,
                error_message=err,
                payload_snapshot={},
            )
            db.add(op)
            db.commit()
            return {
                "status": "not_configured",
                "memories": [],
                "error": err,
                "operation_id": op.id,
            }

        client = self._create_client()
        try:
            response = await client.arecall(
                bank_id=bank_id,
                query=query,
                max_tokens=2000,
                budget="mid",
                include_chunks=True,
            )
            raw_results = getattr(response, "results", []) or []
            memories: List[Dict[str, Any]] = []
            for item in raw_results:
                mem_dict: Dict[str, Any] = {
                    "text": getattr(item, "text", str(item)),
                    "type": getattr(item, "type", "experience"),
                }
                for optional_attr in ("document_id", "context", "metadata", "occurred_start"):
                    val = getattr(item, optional_attr, None)
                    if val is not None:
                        mem_dict[optional_attr] = val
                memories.append(mem_dict)

            op = MemoryOperation(
                incident_id=incident.id,
                incident_key=incident.incident_key,
                operation_type="recall",
                bank_id=bank_id,
                query_or_summary=query[:500],
                status="success",
                results_count=len(memories),
                error_message=None,
                payload_snapshot={"memories": memories[:10]},
            )
            db.add(op)

            if memories:
                incident.has_historical_memory = True
                create_notification(
                    db=db,
                    title=f"Hindsight Memory Recalled ({incident.incident_key})",
                    message=f"Retrieved {len(memories)} historical memory item(s) from bank '{bank_id}'.",
                    notification_type="memory_recalled",
                    incident_id=incident.id,
                    incident_key=incident.incident_key,
                )

            db.commit()
            return {
                "status": "success",
                "memories": memories,
                "error": None,
                "operation_id": op.id,
            }
        except Exception as exc:
            logger.exception("Hindsight recall failed for %s", incident.incident_key)
            err_msg = f"Hindsight recall failed: {exc}"
            op = MemoryOperation(
                incident_id=incident.id,
                incident_key=incident.incident_key,
                operation_type="recall",
                bank_id=bank_id,
                query_or_summary=query[:500],
                status="failed",
                results_count=0,
                error_message=err_msg,
                payload_snapshot={},
            )
            db.add(op)
            db.commit()
            return {
                "status": "failed",
                "memories": [],
                "error": err_msg,
                "operation_id": op.id,
            }
        finally:
            try:
                await client.aclose()
            except Exception:
                pass

    def _build_postmortem_content(
        self, incident: Incident, resolution: VerifiedResolution
    ) -> str:
        steps_text = "\n".join(
            f"- {step}" for step in (resolution.resolution_steps or [])
        )
        runbooks_text = ", ".join(resolution.runbook_references or []) or "None"
        return (
            f"VERIFIED INCIDENT POST-MORTEM\n"
            f"Incident ID: {incident.incident_key}\n"
            f"Title: {incident.title}\n"
            f"Affected Service: {incident.affected_service}\n"
            f"Environment: {incident.environment}\n"
            f"Severity: {incident.severity}\n"
            f"Symptoms: {incident.description}\n"
            f"Error Messages: {incident.error_message or 'N/A'}\n"
            f"Confirmed Root Cause: {resolution.confirmed_root_cause}\n"
            f"Verified Resolution Steps:\n{steps_text}\n"
            f"Prevention Recommendations: {resolution.prevention_recommendations or 'N/A'}\n"
            f"Runbook References: {runbooks_text}\n"
            f"Outcome: {resolution.outcome}\n"
            f"Confirmed By: {resolution.confirmed_by}\n"
            f"Confirmed At: {resolution.confirmed_at.isoformat() if resolution.confirmed_at else datetime.now(timezone.utc).isoformat()}"
        )

    async def retain_verified_resolution(
        self,
        db: Session,
        incident: Incident,
        resolution: VerifiedResolution,
        force: bool = False,
    ) -> Dict[str, Any]:
        """Retain an engineer-verified post-mortem in Hindsight."""
        if incident.status != "Resolved" or not resolution.confirmed_root_cause:
            raise ValueError(
                "Only engineer-confirmed resolved incidents can be retained in Hindsight."
            )

        bank_id = self.settings.HINDSIGHT_BANK_ID
        document_id = f"incident-{incident.incident_key}"

        if not force and resolution.memory_retained:
            return {
                "status": "already_retained",
                "document_id": resolution.memory_document_id or document_id,
                "error": None,
            }

        content = self._build_postmortem_content(incident, resolution)

        if not self.settings.hindsight_configured:
            err = "Hindsight is not configured. Set HINDSIGHT_BASE_URL, HINDSIGHT_API_KEY, and HINDSIGHT_BANK_ID in .env."
            op = MemoryOperation(
                incident_id=incident.id,
                incident_key=incident.incident_key,
                operation_type="retain",
                bank_id=bank_id or "unconfigured",
                document_id=document_id,
                query_or_summary=f"Retain post-mortem for {incident.incident_key}: {incident.title}",
                status="not_configured",
                results_count=0,
                error_message=err,
                payload_snapshot={"document_id": document_id},
            )
            db.add(op)
            create_notification(
                db=db,
                title=f"Memory Retention Not Configured ({incident.incident_key})",
                message=err,
                notification_type="memory_failed",
                incident_id=incident.id,
                incident_key=incident.incident_key,
            )
            db.commit()
            return {
                "status": "not_configured",
                "document_id": document_id,
                "error": err,
                "operation_id": op.id,
            }

        client = self._create_client()
        try:
            # Ensure bank exists (idempotent in Hindsight if supported, otherwise retain creates it)
            try:
                await client.acreate_bank(
                    bank_id=bank_id,
                    name="IncidentIQ Production Memory",
                    mission="Store and recall verified production incident post-mortems, root causes, and resolutions.",
                )
            except Exception:
                pass

            await client.aretain(
                bank_id=bank_id,
                content=content,
                context="verified-incident-postmortem",
                document_id=document_id,
                metadata={
                    "incident_id": str(incident.incident_key),
                    "service": str(incident.affected_service),
                    "environment": str(incident.environment),
                    "severity": str(incident.severity),
                    "outcome": str(resolution.outcome),
                },
                tags=[
                    f"service:{incident.affected_service}",
                    f"severity:{incident.severity.lower()}",
                    "verified-postmortem",
                ],
            )

            resolution.memory_retained = True
            resolution.memory_document_id = document_id

            op = MemoryOperation(
                incident_id=incident.id,
                incident_key=incident.incident_key,
                operation_type="retain",
                bank_id=bank_id,
                document_id=document_id,
                query_or_summary=f"Retained verified post-mortem for {incident.incident_key}",
                status="success",
                results_count=1,
                error_message=None,
                payload_snapshot={
                    "document_id": document_id,
                    "root_cause": resolution.confirmed_root_cause,
                    "service": incident.affected_service,
                },
            )
            db.add(op)
            create_notification(
                db=db,
                title=f"Post-Mortem Retained in Hindsight ({incident.incident_key})",
                message=f"Verified resolution for {incident.affected_service} stored in bank '{bank_id}'.",
                notification_type="memory_retained",
                incident_id=incident.id,
                incident_key=incident.incident_key,
            )
            db.commit()
            return {
                "status": "success",
                "document_id": document_id,
                "error": None,
                "operation_id": op.id,
            }
        except Exception as exc:
            logger.exception("Hindsight retain failed for %s", incident.incident_key)
            err_msg = f"Hindsight retention failed: {exc}"
            resolution.memory_retained = False
            op = MemoryOperation(
                incident_id=incident.id,
                incident_key=incident.incident_key,
                operation_type="retain",
                bank_id=bank_id,
                document_id=document_id,
                query_or_summary=f"Retain post-mortem for {incident.incident_key}",
                status="failed",
                results_count=0,
                error_message=err_msg,
                payload_snapshot={"document_id": document_id},
            )
            db.add(op)
            create_notification(
                db=db,
                title=f"Memory Retention Failed ({incident.incident_key})",
                message=err_msg,
                notification_type="memory_failed",
                incident_id=incident.id,
                incident_key=incident.incident_key,
            )
            db.commit()
            return {
                "status": "failed",
                "document_id": document_id,
                "error": err_msg,
                "operation_id": op.id,
            }
        finally:
            try:
                await client.aclose()
            except Exception:
                pass
