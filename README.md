# IncidentIQ

**AI-Powered Incident Response Agent That Learns From Every Verified Incident**

> *"IncidentIQ transforms past incident resolutions into reusable engineering knowledge, helping teams investigate recurring production failures faster."*

> **Prototype Disclaimer:** IncidentIQ is a hackathon prototype and is not a production-certified incident response platform. It never automatically executes remediation commands on production infrastructure.

---

## Overview & Problem Statement

When production systems fail, engineering teams frequently waste critical MTTR investigating issues that have already happened before. Post-mortems, root causes, and successful fixes are scattered across tickets, chat threads, and wikis.

**IncidentIQ** solves this by pairing a structured **Groq LLM** SRE investigation agent with **Hindsight** persistent agent memory:
1. Receives an incident report (symptoms, logs, service, environment, severity).
2. Queries **Hindsight** (`arecall`) for similar historical incidents and verified resolutions.
3. Matches relevant internal **Runbooks**.
4. Analyzes the combined context using **Groq** (`openai/gpt-oss-120b` / `qwen/qwen3-32b`) to generate a structured, evidence-backed investigation report.
5. **Human-in-the-loop gate:** Only after an engineer confirms the root cause and resolution does IncidentIQ store (`aretain`) the verified post-mortem in Hindsight.
6. When a similar incident recurs, Hindsight recalls that verified post-mortem and guides the new investigation.

---

## Architecture

```mermaid
flowchart LR
    UI["React + Vite + Tailwind Dashboard"] <-->|REST / JSON| API["FastAPI Backend"]
    API <--> DB[("SQLite / PostgreSQL\nIncidents, Notes, Runbooks, Audits")]
    API --> Agent["IncidentResponseAgent"]
    Agent <-->|arecall / aretain| Hindsight["Hindsight Persistent Memory\n(Vectorize)"]
    Agent <-->|Structured JSON Analysis| Groq["Groq LLM\n(gpt-oss-120b / qwen3-32b)"]
```

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide React, Recharts, React Router, TanStack Query, React Hook Form, Zod, Vitest
- **Backend:** Python 3.11, FastAPI, Pydantic v2, SQLAlchemy 2.0, Uvicorn, Pytest
- **Database:** SQLite (local dev) / PostgreSQL-compatible SQLAlchemy models
- **AI / LLM:** Groq API (`groq` Python SDK) supporting `openai/gpt-oss-120b` and `qwen/qwen3-32b`
- **Persistent Memory:** Hindsight (`hindsight-client` Python SDK)

---

## Project Structure

```text
IncidentIQ/
├── backend/
│   ├── agents/           # Structured IncidentResponseAgent
│   ├── api/routes/       # FastAPI route modules (incidents, memory, runbooks, analytics, demo, health)
│   ├── core/             # Settings & logging
│   ├── database/         # SQLAlchemy engine, session, idempotent seed logic
│   ├── models/           # ORM models
│   ├── schemas/          # Pydantic request/response schemas
│   ├── services/         # Hindsight, Groq LLM, Incident, Runbook, Analytics, Notification services
│   ├── tests/            # Pytest unit/API suite & optional live integration tests
│   └── main.py           # FastAPI application entrypoint
├── frontend/
│   └── src/
│       ├── components/   # Badges, Toasts, Guided Demo Modal
│       ├── layouts/      # Persistent Sidebar & Top Bar
│       ├── pages/        # Overview, Incidents, IncidentDetail, Investigation, MemoryCenter, Runbooks, Analytics, Settings
│       ├── services/     # Typed API client
│       ├── types/        # TypeScript interfaces
│       └── test/         # Vitest + React Testing Library tests
├── data/                 # Synthetic demonstration incidents (10 categories)
├── scripts/              # seed_database.py, setup_memory.py
├── docs/                 # Architecture, Demo Script, Hindsight Integration, API Docs
├── .env.example
├── requirements.txt
└── docker-compose.yml
```

---

## Setup & Installation

### Prerequisites
- Python 3.11+
- Node.js 20+ and npm
- Groq API Key (`https://groq.com/`)
- Hindsight Cloud API Key (`https://ui.hindsight.vectorize.io`) or self-hosted Hindsight server

### 1. Environment Variables
Copy `.env.example` to `.env` and fill in your credentials:
- **Windows (PowerShell):** `Copy-Item .env.example .env`
- **macOS/Linux:** `cp .env.example .env`

### 2. Backend Setup
**Windows (PowerShell):**
```powershell
py -3.11 -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements.txt
.\venv\Scripts\python.exe scripts/seed_database.py
.\venv\Scripts\python.exe -m uvicorn backend.main:app --reload --port 8000
```

**macOS / Linux:**
```bash
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python scripts/seed_database.py
uvicorn backend.main:app --reload --port 8000
```

Backend API & Swagger Docs: `http://localhost:8000/docs`

### 3. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
Frontend Dashboard: `http://localhost:5173`

---

## Running Tests

**Backend:**
```powershell
.\venv\Scripts\python.exe -m pytest backend/tests -v
```

**Frontend:**
```bash
cd frontend
npm test
```

---

## Guided Demo Scenario (`INC-DEMO-001` → `INC-DEMO-002`)

Click **Run Demo Scenario** in the top navigation bar:
1. **Step 1:** Creates `INC-DEMO-001` (`payments-api` DB connection pool exhaustion) and runs AI investigation.
2. **Step 2:** Confirms the verified root cause & resolution, calling Hindsight `aretain()` to store the post-mortem.
3. **Step 3:** Creates `INC-DEMO-002` ("Unable to acquire database connection" on `payments-api`) and calls Hindsight `arecall()`, retrieving `INC-DEMO-001` to guide the new investigation.

> Note: The hackathon challenge also requires downloading and using **Band AI** desktop (`https://www.band.ai/`) separately.

---

## Production Deployment (Vercel Full-Stack + Neon PostgreSQL)

IncidentIQ is configured via `vercel.json` (Vercel Services) to deploy both the **React/Vite frontend** and the **Python FastAPI backend** under a single Vercel project and public URL.

### 1. Database Setup (Neon PostgreSQL)
- Local development defaults to SQLite (`DATABASE_URL=sqlite:///./incidentiq.db`).
- For production on Vercel, provision a **Neon PostgreSQL** database (e.g., via Vercel Marketplace) and set `DATABASE_URL` to the Neon connection string (`postgresql://...?sslmode=require`).
- Database tables and initial demonstration runbooks/incidents are seeded idempotently on startup.

### 2. Required Production Environment Variables
Configure these in **Vercel Project Settings → Environment Variables**:
- `APP_ENV=production`
- `APP_ACCESS_KEY` — Shared workspace passcode for protecting incident creation/modification, resolution confirmation, memory retention, and settings
- `DATABASE_URL` — Neon PostgreSQL connection string
- `GROQ_API_KEY` — Groq API key
- `GROQ_MODEL` — e.g., `openai/gpt-oss-120b`
- `GROQ_FALLBACK_MODEL` — e.g., `qwen/qwen3-32b`
- `HINDSIGHT_API_KEY` — Hindsight Cloud API key
- `HINDSIGHT_BASE_URL` — `https://api.hindsight.vectorize.io`
- `HINDSIGHT_BANK_ID` — e.g., `incidentiq-production-memory`

### 3. Deploy
Connect the GitHub repository in Vercel or run `vercel --prod` from the project root.

---

## Security Considerations
- Secrets are loaded strictly from `.env` / Vercel environment variables on the backend and never exposed to the frontend.
- When `APP_ACCESS_KEY` is configured (required in production), mutating endpoints (incidents, resolutions, Hindsight memory retention, runbooks, demo actions) and `/api/settings` require authentication via the **Unlock Workspace** modal (`HttpOnly` signed session cookie) or `X-Access-Key` / `Authorization: Bearer` header.
- AI recommendations are advisory and reversible; production commands are never auto-executed.
- Only engineer-confirmed resolutions are retained in Hindsight memory.
