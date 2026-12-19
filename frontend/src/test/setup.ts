import "@testing-library/jest-dom";
import { vi } from "vitest";

// Mock ResizeObserver for Recharts in jsdom
class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
window.ResizeObserver = ResizeObserverMock;

// Default fetch mock so pages render cleanly in unit tests
globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
  const url = String(input);
  let body: any = {};
  if (url.includes("/health")) {
    body = { status: "healthy", app: "IncidentIQ", database: { connected: true }, llm_configured: false, memory_configured: false };
  } else if (url.includes("/api/notifications")) {
    body = [];
  } else if (url.includes("/api/dashboard/stats")) {
    body = { total_incidents: 10, active_incidents: 3, critical_incidents: 1, resolved_incidents: 7, avg_resolution_minutes: 35, incidents_with_historical_memory: 2 };
  } else if (url.includes("/api/dashboard/charts")) {
    body = { incidents_over_time: [], by_severity: [], by_status: [], top_services: [], by_category: [], resolution_time_trends: [] };
  } else if (url.includes("/api/dashboard/recent-incidents")) {
    body = [];
  } else if (url.includes("/api/dashboard/overview-panels")) {
    body = { active_queue: [], recently_resolved: [], latest_investigations: [], recent_recalls: [], service_health: [], recent_notifications: [] };
  } else if (url.includes("/api/memory/status")) {
    body = { bank_id: "incidentiq-production-memory", connection: { connected: false, error: "Not configured" }, locally_tracked_stats: { total_recall_operations: 0, successful_recall_operations: 0, total_retain_operations: 0, successful_retain_operations: 0, failed_operations: 0 } };
  } else if (url.includes("/api/memory/activity")) {
    body = { operations: [], retained_postmortems: [] };
  } else if (url.includes("/api/incidents")) {
    body = { items: [], total: 0, page: 1, page_size: 12 };
  } else if (url.includes("/api/runbooks")) {
    body = [];
  }
  return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
}) as any;
