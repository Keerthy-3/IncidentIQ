# Hindsight Integration Guide

IncidentIQ uses the official `hindsight-client` Python SDK (`Hindsight`) in `backend/services/hindsight_service.py` as its persistent AI memory layer.

## Configuration
Set in `.env`:
- `HINDSIGHT_BASE_URL`: `https://api.hindsight.vectorize.io` (Cloud) or `http://localhost:8888` (self-hosted)
- `HINDSIGHT_API_KEY`: Your Hindsight API key
- `HINDSIGHT_BANK_ID`: Stable bank identifier (default `incidentiq-production-memory`)

## Recall Workflow (`arecall`)
1. When an engineer triggers **Run AI Investigation**, `IncidentResponseAgent.investigate()` constructs a structured query containing the affected service, environment, title, symptoms, error message, and log excerpt.
2. `HindsightService.recall_similar_incidents()` calls `await client.arecall(bank_id=..., query=..., max_tokens=2000, budget="mid", include_chunks=True)`.
3. Every recall attempt is logged in the `memory_operations` table with its genuine status (`success`, `failed`, or `not_configured`).
4. Retrieved memories are passed into the Groq LLM prompt alongside internal runbooks.

## Retain Workflow (`aretain`)
1. Hindsight retention **never** runs on unverified AI guesses.
2. Only when an engineer confirms the root cause and resolution steps (`POST /api/incidents/{id}/resolve`) does `HindsightService.retain_verified_resolution()` call `await client.aretain(...)` with `document_id=f"incident-{incident.incident_key}"` and string metadata (`incident_id`, `service`, `environment`, `severity`, `outcome`).
3. Duplicate retention is prevented unless explicitly retried (`force=True`).
4. Failed retain operations can be retried from the Incident Detail page or the Memory Center (`POST /api/memory/operations/{op_id}/retry`).
