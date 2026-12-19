export type EnvironmentType = "Production" | "Staging" | "Development";
export type SeverityType = "Critical" | "High" | "Medium" | "Low";
export type StatusType = "Open" | "Investigating" | "Mitigating" | "Resolved" | "Reopened";

export interface IncidentNote {
  id: number;
  incident_id: number;
  author: string;
  content: string;
  note_type: string;
  created_at: string;
}

export interface RecommendedStep {
  step: string;
  rationale: string;
  priority: string;
  reversible: boolean;
}

export interface SimilarHistoricalIncident {
  incident_reference: string;
  similarity_reason: string;
  historical_root_cause: string;
  historical_resolution: string;
}

export interface InvestigationReport {
  id: number;
  incident_id: number;
  summary: string;
  probable_root_cause: string;
  root_cause_confidence: string;
  confidence_score: number;
  evidence: string[];
  similar_historical_incidents: SimilarHistoricalIncident[];
  previous_resolutions: string[];
  recommended_steps: RecommendedStep[];
  impact_assessment: string;
  risk_assessment: string;
  next_actions: string[];
  missing_information: string[];
  relevant_runbooks: { id: number; title: string; service: string; category: string }[];
  memory_explanation: string;
  recalled_memories: Record<string, unknown>[];
  model_used: string;
  status: "completed" | "failed";
  error_message?: string | null;
  engineer_review_status: "pending" | "accepted" | "rejected";
  created_at: string;
}

export interface VerifiedResolution {
  id: number;
  incident_id: number;
  confirmed_root_cause: string;
  resolution_steps: string[];
  prevention_recommendations: string;
  runbook_references: string[];
  confirmed_by: string;
  outcome: string;
  memory_retained: boolean;
  memory_document_id: string;
  confirmed_at: string;
}

export interface MemoryOperation {
  id: number;
  incident_id?: number | null;
  incident_key?: string | null;
  operation_type: "recall" | "retain";
  bank_id: string;
  document_id?: string | null;
  query_or_summary: string;
  status: "success" | "failed" | "not_configured";
  results_count: number;
  error_message?: string | null;
  payload_snapshot: Record<string, unknown>;
  created_at: string;
}

export interface IncidentListItem {
  id: number;
  incident_key: string;
  title: string;
  description: string;
  affected_service: string;
  environment: EnvironmentType;
  severity: SeverityType;
  status: StatusType;
  category: string;
  assigned_engineer: string;
  tags: string[];
  is_demo: boolean;
  has_historical_memory: boolean;
  ai_investigation_status: string;
  incident_timestamp: string;
  created_at: string;
  updated_at: string;
  resolved_at?: string | null;
}

export interface IncidentDetail extends IncidentListItem {
  error_message: string;
  logs: string;
  additional_context: string;
  notes: IncidentNote[];
  investigations: InvestigationReport[];
  resolution?: VerifiedResolution | null;
  memory_operations: MemoryOperation[];
}

export interface Runbook {
  id: number;
  title: string;
  description: string;
  service: string;
  category: string;
  incident_types: string[];
  prerequisites: string[];
  troubleshooting_steps: string[];
  resolution_steps: string[];
  risk_information: string;
  author: string;
  created_at: string;
  updated_at: string;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  notification_type: string;
  incident_id?: number | null;
  incident_key?: string | null;
  is_read: boolean;
  created_at: string;
}

export interface DashboardStats {
  total_incidents: number;
  active_incidents: number;
  critical_incidents: number;
  resolved_incidents: number;
  avg_resolution_minutes: number | null;
  incidents_with_historical_memory: number;
}
