import json
import logging
import re
from typing import Any, Dict, List, Optional
from groq import AsyncGroq, APIConnectionError, APIError, AuthenticationError, RateLimitError

from backend.core.config import get_settings

logger = logging.getLogger(__name__)


SYSTEM_PROMPT = """You are IncidentIQ, a Senior Site Reliability & Incident Response Engineer.
Your job is to analyze production/staging incidents using ONLY:
1. The provided current incident details, error messages, and logs.
2. Retrieved historical incident memories from Hindsight (if any).
3. Relevant internal runbooks (if any).

STRICT RULES:
- Analyze ONLY the information provided. Do NOT invent logs, metrics, or previous incidents.
- Clearly distinguish Confirmed Evidence (directly observed in logs/errors), Historical Evidence (from Hindsight memory), Hypotheses (unconfirmed possibilities), and Unknown Information.
- Never treat a hypothesis or probability as a confirmed root cause; human engineer confirmation is required.
- Never present destructive or unsafe commands as mandatory actions; prefer diagnostic, incremental, and reversible recommendations.
- Never claim a runbook was executed if it is only being suggested.
- If Hindsight memories are provided and relevant, explicitly explain how they guide the current investigation (including referencing the historical incident ID, root cause, and resolution). If no Hindsight memories were found, state that clearly.

You MUST respond with a valid JSON object matching this exact structure:
{
  "summary": "Concise 2-3 sentence executive summary of the incident and current findings.",
  "probable_root_cause": "Clear statement of the most probable root cause (framed as a hypothesis until engineer-confirmed).",
  "root_cause_confidence": "High | Medium | Low",
  "confidence_score": 0.0,
  "evidence": ["List of direct observations from logs, error messages, and context"],
  "similar_historical_incidents": [
    {
      "incident_reference": "Historical incident ID or reference from Hindsight memory",
      "similarity_reason": "Why this historical incident is relevant",
      "historical_root_cause": "Root cause from memory",
      "historical_resolution": "Resolution from memory"
    }
  ],
  "previous_resolutions": ["List of applicable resolution steps recalled from historical memories"],
  "recommended_steps": [
    {
      "step": "Actionable diagnostic or reversible mitigation step",
      "rationale": "Why this step is relevant based on evidence or historical memory",
      "priority": "Immediate | High | Medium",
      "reversible": true
    }
  ],
  "impact_assessment": "Assessment of user/service blast radius and operational impact.",
  "risk_assessment": "Risks of inaction and risks associated with remediation steps.",
  "next_actions": ["Ordered list of immediate next actions for the on-call engineer"],
  "missing_information": ["Diagnostic data, metrics, or logs that would increase confidence"],
  "memory_explanation": "Clear explanation of whether Hindsight memory was found and how it influenced this analysis."
}"""


def _extract_json(text: str) -> Dict[str, Any]:
    """Safely parse JSON from model output, stripping markdown fences if present."""
    cleaned = text.strip()
    fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", cleaned)
    if fence_match:
        cleaned = fence_match.group(1).strip()
    return json.loads(cleaned)


class LLMService:
    def __init__(self) -> None:
        self.settings = get_settings()

    def _get_client(self) -> AsyncGroq:
        if not self.settings.groq_configured:
            raise ValueError(
                "Groq API key is not configured. Set GROQ_API_KEY in your .env file."
            )
        return AsyncGroq(
            api_key=self.settings.GROQ_API_KEY,
            timeout=float(self.settings.GROQ_TIMEOUT_SECONDS),
        )

    async def check_health(self) -> Dict[str, Any]:
        if not self.settings.groq_configured:
            return {
                "configured": False,
                "connected": False,
                "provider": "Groq",
                "model": self.settings.GROQ_MODEL,
                "fallback_model": self.settings.GROQ_FALLBACK_MODEL,
                "available_models": [],
                "error": "GROQ_API_KEY is not configured in .env.",
            }
        try:
            client = self._get_client()
            models_resp = await client.models.list()
            model_ids = [m.id for m in getattr(models_resp, "data", [])]
            primary_available = self.settings.GROQ_MODEL in model_ids if model_ids else True
            fallback_available = self.settings.GROQ_FALLBACK_MODEL in model_ids if model_ids else True
            return {
                "configured": True,
                "connected": True,
                "provider": "Groq",
                "model": self.settings.GROQ_MODEL,
                "primary_model_available": primary_available,
                "fallback_model": self.settings.GROQ_FALLBACK_MODEL,
                "fallback_model_available": fallback_available,
                "available_models_count": len(model_ids),
                "error": None if primary_available else f"Configured model '{self.settings.GROQ_MODEL}' not found in Groq model list.",
            }
        except AuthenticationError as exc:
            return {
                "configured": True,
                "connected": False,
                "provider": "Groq",
                "model": self.settings.GROQ_MODEL,
                "error": f"Groq authentication failed: {exc}",
            }
        except Exception as exc:
            return {
                "configured": True,
                "connected": False,
                "provider": "Groq",
                "model": self.settings.GROQ_MODEL,
                "error": f"Groq connection check failed: {exc}",
            }

    def _build_user_prompt(
        self,
        incident_context: Dict[str, Any],
        recalled_memories: List[Dict[str, Any]],
        relevant_runbooks: List[Dict[str, Any]],
    ) -> str:
        sections = [
            "=== CURRENT INCIDENT ===",
            json.dumps(incident_context, indent=2, default=str),
        ]
        if recalled_memories:
            sections.append("=== RETRIEVED HINDSIGHT HISTORICAL MEMORIES ===")
            sections.append(json.dumps(recalled_memories, indent=2, default=str))
        else:
            sections.append("=== RETRIEVED HINDSIGHT HISTORICAL MEMORIES ===")
            sections.append("No relevant historical memories were retrieved from Hindsight.")

        if relevant_runbooks:
            sections.append("=== RELEVANT INTERNAL RUNBOOKS ===")
            sections.append(json.dumps(relevant_runbooks, indent=2, default=str))
        else:
            sections.append("=== RELEVANT INTERNAL RUNBOOKS ===")
            sections.append("No matching runbooks found in database.")

        sections.append(
            "Analyze the incident carefully and return ONLY the structured JSON report."
        )
        return "\n\n".join(sections)

    async def analyze_incident(
        self,
        incident_context: Dict[str, Any],
        recalled_memories: List[Dict[str, Any]],
        relevant_runbooks: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        """Call Groq LLM to produce a validated structured investigation report."""
        client = self._get_client()
        user_prompt = self._build_user_prompt(
            incident_context, recalled_memories, relevant_runbooks
        )

        models_to_try = [self.settings.GROQ_MODEL]
        if (
            self.settings.GROQ_FALLBACK_MODEL
            and self.settings.GROQ_FALLBACK_MODEL != self.settings.GROQ_MODEL
        ):
            models_to_try.append(self.settings.GROQ_FALLBACK_MODEL)

        last_error: Optional[Exception] = None

        for model_id in models_to_try:
            for attempt in range(2):
                try:
                    kwargs: Dict[str, Any] = {
                        "model": model_id,
                        "messages": [
                            {"role": "system", "content": SYSTEM_PROMPT},
                            {"role": "user", "content": user_prompt},
                        ],
                        "temperature": 0.2,
                        "max_completion_tokens": 4096,
                        "response_format": {"type": "json_object"},
                    }
                    try:
                        completion = await client.chat.completions.create(**kwargs)
                    except APIError as api_err:
                        if "json_validate_failed" in str(api_err):
                            kwargs.pop("response_format", None)
                            completion = await client.chat.completions.create(**kwargs)
                        else:
                            raise
                    raw_content = completion.choices[0].message.content or ""
                    parsed = _extract_json(raw_content)
                    parsed["_model_used"] = model_id
                    return parsed
                except AuthenticationError as exc:
                    raise RuntimeError(f"Groq authentication failed: {exc}") from exc
                except (RateLimitError, APIConnectionError, APIError) as exc:
                    last_error = exc
                    logger.warning(
                        "Groq API error on model=%s attempt=%d: %s",
                        model_id,
                        attempt + 1,
                        str(exc),
                    )
                    # If model is unavailable or rate-limited, break inner loop to try fallback model
                    if attempt == 0 and isinstance(exc, RateLimitError):
                        continue
                    break
                except (json.JSONDecodeError, ValueError) as exc:
                    last_error = exc
                    logger.warning(
                        "Malformed JSON from Groq model=%s attempt=%d: %s",
                        model_id,
                        attempt + 1,
                        str(exc),
                    )
                    continue
                except Exception as exc:
                    last_error = exc
                    logger.exception("Unexpected Groq error on model=%s", model_id)
                    break

        raise RuntimeError(
            f"Groq investigation failed across configured models ({', '.join(models_to_try)}): {last_error}"
        )
