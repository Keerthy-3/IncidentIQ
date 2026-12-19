# IncidentIQ Live Demo Script

1. **Open Overview Dashboard** (`http://localhost:5173`): Highlight live metrics, 6 Recharts visualizations, and synthetic incident queue.
2. **Click "Run Demo Scenario"** in the top bar.
3. **Step 1 — Baseline Incident (`INC-DEMO-001`):** Show `payments-api` experiencing database connection pool exhaustion. Run AI investigation.
4. **Step 2 — Engineer Confirmation & Retain:** Confirm the root cause and 5 resolution steps. Show the Hindsight `aretain()` success badge and inspect it in **Memory Center**.
5. **Step 3 — Recurring Incident (`INC-DEMO-002`):** Trigger the second `payments-api` connection timeout incident. Show **AI Investigation Copilot** retrieving `INC-DEMO-001` via `arecall()` and explaining how the historical post-mortem guides the new investigation.
6. **Show Failure & Retry Safety:** Point out that if Hindsight or Groq credentials are missing or fail, IncidentIQ surfaces genuine error states and allows safe retries without fabricating results.
