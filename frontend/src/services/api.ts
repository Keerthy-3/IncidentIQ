import type {
  DashboardStats,
  IncidentDetail,
  IncidentListItem,
  InvestigationReport,
  MemoryOperation,
  NotificationItem,
  Runbook,
} from "@/types";

const BASE = import.meta.env.VITE_API_BASE_URL || "";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    if (res.status === 401 && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("incidentiq:auth-required"));
    }
    let message = `Request failed (${res.status})`;
    try {
      const errData = await res.json();
      message = errData.detail || errData.message || message;
    } catch {
      // ignore json parse error
    }
    throw new Error(message);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

export const api = {
  // Health & Settings
  getHealth: () => request<{
    status: string;
    app: string;
    environment: string;
    database: { connected: boolean; error?: string | null };
    llm_configured: boolean;
    memory_configured: boolean;
  }>("/health"),
  getLlmHealth: () => request<{
    configured: boolean;
    connected: boolean;
    provider: string;
    model: string;
    fallback_model?: string;
    error?: string | null;
  }>("/health/llm"),
  getMemoryHealth: () => request<{
    configured: boolean;
    connected: boolean;
    base_url: string;
    bank_id: string;
    version?: string;
    error?: string | null;
  }>("/health/memory"),
  getSettings: () => request<Record<string, any>>("/api/settings"),

  // Dashboard
  getDashboardStats: (days?: number) =>
    request<DashboardStats>(`/api/dashboard/stats${days ? `?days=${days}` : ""}`),
  getRecentIncidents: (limit = 10) =>
    request<IncidentListItem[]>(`/api/dashboard/recent-incidents?limit=${limit}`),
  getDashboardCharts: (days = 30) =>
    request<Record<string, any>>(`/api/dashboard/charts?days=${days}`),
  getOverviewPanels: () => request<Record<string, any>>("/api/dashboard/overview-panels"),

  // Incidents
  listIncidents: (params: Record<string, string | number | undefined>) => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== "" && v !== "all") sp.set(k, String(v));
    });
    return request<{
      items: IncidentListItem[];
      total: number;
      page: number;
      page_size: number;
    }>(`/api/incidents?${sp.toString()}`);
  },
  getIncident: (id: number) => request<IncidentDetail>(`/api/incidents/${id}`),
  createIncident: (body: Record<string, unknown>) =>
    request<IncidentDetail>("/api/incidents", { method: "POST", body: JSON.stringify(body) }),
  updateIncident: (id: number, body: Record<string, unknown>) =>
    request<IncidentDetail>(`/api/incidents/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  addNote: (id: number, body: { author: string; content: string }) =>
    request(`/api/incidents/${id}/notes`, { method: "POST", body: JSON.stringify(body) }),
  analyzeIncident: (id: number) =>
    request<InvestigationReport>(`/api/incidents/${id}/analyze`, { method: "POST" }),
  reviewInvestigation: (id: number, reportId: number, body: { review_status: "accepted" | "rejected"; notes?: string }) =>
    request<InvestigationReport>(`/api/incidents/${id}/investigations/${reportId}/review`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  resolveIncident: (
    id: number,
    body: {
      confirmed_root_cause: string;
      resolution_steps: string[];
      prevention_recommendations: string;
      runbook_references: string[];
      confirmed_by: string;
    }
  ) =>
    request<{ incident: IncidentDetail; memory_retention: Record<string, any> }>(
      `/api/incidents/${id}/resolve`,
      { method: "POST", body: JSON.stringify(body) }
    ),
  reopenIncident: (id: number, body: { reason: string; author: string }) =>
    request<IncidentDetail>(`/api/incidents/${id}/reopen`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  retryIncidentMemory: (id: number) =>
    request<Record<string, any>>(`/api/incidents/${id}/retry-memory`, { method: "POST" }),

  // Memory Center
  getMemoryStatus: () => request<Record<string, any>>("/api/memory/status"),
  getMemoryActivity: () => request<{
    operations: MemoryOperation[];
    retained_postmortems: Record<string, any>[];
  }>("/api/memory/activity"),
  retryMemoryOperation: (opId: number) =>
    request<Record<string, any>>(`/api/memory/operations/${opId}/retry`, { method: "POST" }),

  // Runbooks
  listRunbooks: (params?: { search?: string; service?: string; category?: string }) => {
    const sp = new URLSearchParams();
    if (params?.search) sp.set("search", params.search);
    if (params?.service && params.service !== "all") sp.set("service", params.service);
    if (params?.category && params.category !== "all") sp.set("category", params.category);
    return request<Runbook[]>(`/api/runbooks?${sp.toString()}`);
  },
  createRunbook: (body: Record<string, unknown>) =>
    request<Runbook>("/api/runbooks", { method: "POST", body: JSON.stringify(body) }),
  updateRunbook: (id: number, body: Record<string, unknown>) =>
    request<Runbook>(`/api/runbooks/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  deleteRunbook: (id: number) =>
    request<void>(`/api/runbooks/${id}`, { method: "DELETE" }),

  // Analytics
  getAnalyticsOverview: (days = 30) =>
    request<Record<string, any>>(`/api/analytics/overview?days=${days}`),

  // Notifications
  getNotifications: () => request<NotificationItem[]>("/api/notifications"),
  markNotificationRead: (id: number) =>
    request<NotificationItem>(`/api/notifications/${id}/read`, { method: "PATCH" }),
  markAllNotificationsRead: () =>
    request<{ marked_read: number }>("/api/notifications/read-all", { method: "POST" }),

  // Auth
  getAuthStatus: () =>
    request<{ auth_required: boolean; authenticated: boolean }>("/api/auth/status"),
  verifyAccessKey: (accessKey: string) =>
    request<{ authenticated: boolean; auth_required: boolean }>("/api/auth/verify", {
      method: "POST",
      body: JSON.stringify({ access_key: accessKey }),
    }),
  logoutAuth: () =>
    request<{ authenticated: boolean }>("/api/auth/logout", { method: "POST" }),

  // Guided Demo
  getDemoStatus: () => request<{
    first_incident: IncidentDetail | null;
    second_incident: IncidentDetail | null;
  }>("/api/demo/status"),
  startDemo: () => request<{ incident: IncidentDetail; investigation: InvestigationReport }>("/api/demo/start", { method: "POST" }),
  confirmDemoFirst: () => request<{ incident: IncidentDetail; memory_retention: Record<string, any> }>("/api/demo/first-incident/confirm", { method: "POST" }),
  analyzeDemoSecond: () => request<{ incident: IncidentDetail; investigation: InvestigationReport }>("/api/demo/second-incident/analyze", { method: "POST" }),
};
