import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  Brain,
  CheckCircle2,
  Cpu,
  Loader2,
  RefreshCw,
  RotateCcw,
  Send,
} from "lucide-react";
import { api } from "@/services/api";
import { formatDateTime } from "@/utils/format";
import { MemoryBadge, SeverityBadge, StatusBadge } from "@/components/common/Badges";
import { useToast } from "@/components/common/ToastProvider";

export function IncidentDetailPage() {
  const { id } = useParams();
  const incidentId = Number(id);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { addToast } = useToast();

  const [analyzing, setAnalyzing] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [rootCauseInput, setRootCauseInput] = useState("");
  const [stepsInput, setStepsInput] = useState("");
  const [preventionInput, setPreventionInput] = useState("");
  const [confirmedBy, setConfirmedBy] = useState("Senior SRE");
  const [resolving, setResolving] = useState(false);

  const { data: incident, isLoading } = useQuery({
    queryKey: ["incident", incidentId],
    queryFn: () => api.getIncident(incidentId),
    enabled: !Number.isNaN(incidentId),
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["incident", incidentId] });
    qc.invalidateQueries({ queryKey: ["incidents"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    qc.invalidateQueries({ queryKey: ["memory"] });
  };

  if (isLoading) {
    return <div className="p-8 text-center text-sm text-slate-400">Loading incident details...</div>;
  }
  if (!incident) {
    return <div className="p-8 text-center text-sm text-red-400">Incident not found.</div>;
  }

  const latestReport = incident.investigations?.[0];

  const handleAnalyze = async () => {
    setAnalyzing(true);
    try {
      const report = await api.analyzeIncident(incidentId);
      refresh();
      if (report.status === "completed") {
        addToast("AI Investigation Complete", "Structured report generated.", "success");
      } else {
        addToast("Investigation Failed", report.error_message || "LLM error occurred.", "error");
      }
    } catch (e: any) {
      addToast("Error", e.message, "error");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    await api.updateIncident(incidentId, { status: newStatus });
    refresh();
    addToast("Status Updated", `Incident marked ${newStatus}.`, "info");
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    await api.addNote(incidentId, { author: "On-Call Engineer", content: noteText.trim() });
    setNoteText("");
    refresh();
  };

  const handleResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    const steps = stepsInput
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!rootCauseInput.trim() || steps.length === 0) {
      addToast("Validation Error", "Provide confirmed root cause and at least one resolution step.", "error");
      return;
    }
    setResolving(true);
    try {
      const res = await api.resolveIncident(incidentId, {
        confirmed_root_cause: rootCauseInput.trim(),
        resolution_steps: steps,
        prevention_recommendations: preventionInput.trim(),
        runbook_references: [],
        confirmed_by: confirmedBy.trim() || "Senior SRE",
      });
      refresh();
      if (res.memory_retention?.status === "success") {
        addToast("Resolved & Retained", "Verified post-mortem stored in Hindsight.", "success");
      } else {
        addToast(
          "Resolved (Memory Pending)",
          res.memory_retention?.error || "Hindsight retention failed; you can retry.",
          "error"
        );
      }
    } catch (e: any) {
      addToast("Error", e.message, "error");
    } finally {
      setResolving(false);
    }
  };

  const handleRetryMemory = async () => {
    const res = await api.retryIncidentMemory(incidentId);
    refresh();
    if (res.status === "success") {
      addToast("Memory Retained", "Post-mortem successfully stored in Hindsight.", "success");
    } else {
      addToast("Retry Failed", res.error || "Hindsight unavailable.", "error");
    }
  };

  const handleReopen = async () => {
    await api.reopenIncident(incidentId, { reason: "Issue recurred in production", author: "On-Call Engineer" });
    refresh();
    addToast("Incident Reopened", `${incident.incident_key} reopened.`, "info");
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate("/incidents")}
            className="rounded-lg border border-slate-800 bg-slate-900 p-2 text-slate-400 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="font-mono text-sm font-semibold text-indigo-400">{incident.incident_key}</span>
              <SeverityBadge severity={incident.severity} />
              <StatusBadge status={incident.status} />
            </div>
            <h2 className="text-lg font-semibold text-white mt-0.5">{incident.title}</h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={incident.status}
            onChange={(e) => handleStatusChange(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-200"
          >
            <option value="Open">Open</option>
            <option value="Investigating">Investigating</option>
            <option value="Mitigating">Mitigating</option>
            <option value="Resolved">Resolved</option>
            <option value="Reopened">Reopened</option>
          </select>

          <button
            onClick={handleAnalyze}
            disabled={analyzing}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Cpu className="h-4 w-4" />}
            {analyzing ? "Investigating..." : "Run AI Investigation"}
          </button>

          {incident.status === "Resolved" && (
            <button
              onClick={handleReopen}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reopen
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns */}
        <div className="lg:col-span-2 space-y-6">
          {/* Details & Logs */}
          <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-5 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border-b border-slate-800 pb-4">
              <div>
                <div className="text-slate-500">Service</div>
                <div className="font-medium text-slate-200 mt-0.5">{incident.affected_service}</div>
              </div>
              <div>
                <div className="text-slate-500">Environment</div>
                <div className="font-medium text-slate-200 mt-0.5">{incident.environment}</div>
              </div>
              <div>
                <div className="text-slate-500">Assigned Engineer</div>
                <div className="font-medium text-slate-200 mt-0.5">{incident.assigned_engineer}</div>
              </div>
              <div>
                <div className="text-slate-500">Created</div>
                <div className="font-medium text-slate-200 mt-0.5">{formatDateTime(incident.created_at)}</div>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">Description</h3>
              <p className="text-sm text-slate-200 leading-relaxed">{incident.description}</p>
            </div>

            {incident.error_message && (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">Error Message</h3>
                <pre className="rounded-lg border border-red-500/20 bg-red-950/20 p-3 text-xs font-mono text-red-300 overflow-x-auto">
                  {incident.error_message}
                </pre>
              </div>
            )}

            {incident.logs && (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">Logs</h3>
                <pre className="rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs font-mono text-slate-300 overflow-x-auto whitespace-pre-wrap">
                  {incident.logs}
                </pre>
              </div>
            )}
          </div>

          {/* Latest AI Investigation Report */}
          {latestReport && (
            <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-indigo-400" /> Latest AI Investigation Report
                </h3>
                <span className="text-xs text-slate-400 font-mono">{latestReport.model_used}</span>
              </div>

              {latestReport.status === "failed" ? (
                <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-300 flex items-start gap-2.5">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">Investigation Failed</div>
                    <div className="mt-1">{latestReport.error_message}</div>
                  </div>
                </div>
              ) : (
                <div className="space-y-4 text-xs">
                  <div className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 p-3.5 text-slate-200">
                    <div className="font-semibold text-indigo-300 mb-1">Memory &amp; Context Summary</div>
                    <p>{latestReport.memory_explanation}</p>
                  </div>
                  <div>
                    <div className="text-slate-400 font-semibold uppercase tracking-wider mb-1">Summary</div>
                    <p className="text-slate-200 text-sm">{latestReport.summary}</p>
                  </div>
                  <div>
                    <div className="text-slate-400 font-semibold uppercase tracking-wider mb-1">
                      Probable Root Cause ({latestReport.root_cause_confidence} Confidence)
                    </div>
                    <p className="text-slate-200">{latestReport.probable_root_cause}</p>
                  </div>
                  {latestReport.recommended_steps?.length > 0 && (
                    <div>
                      <div className="text-slate-400 font-semibold uppercase tracking-wider mb-1.5">
                        Recommended Steps
                      </div>
                      <div className="space-y-2">
                        {latestReport.recommended_steps.map((s, idx) => (
                          <div key={idx} className="rounded-lg border border-slate-800 bg-slate-900/50 p-3">
                            <div className="font-medium text-slate-200">{s.step}</div>
                            <div className="text-slate-400 mt-0.5">{s.rationale}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Engineer Resolution Confirmation & Hindsight Retention */}
          <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" /> Verified Resolution &amp; Hindsight Retention
            </h3>

            {incident.resolution ? (
              <div className="space-y-3 text-xs">
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3.5 space-y-2">
                  <div className="font-semibold text-emerald-300">
                    Confirmed Root Cause (by {incident.resolution.confirmed_by})
                  </div>
                  <p className="text-slate-200">{incident.resolution.confirmed_root_cause}</p>
                  <div className="font-semibold text-emerald-300 pt-1">Verified Steps</div>
                  <ul className="list-disc list-inside text-slate-200 space-y-0.5">
                    {incident.resolution.resolution_steps.map((st, idx) => (
                      <li key={idx}>{st}</li>
                    ))}
                  </ul>
                </div>

                <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/60 p-3">
                  <div>
                    <div className="font-medium text-slate-200">
                      Hindsight Retention:{" "}
                      {incident.resolution.memory_retained ? (
                        <span className="text-emerald-400">Retained</span>
                      ) : (
                        <span className="text-amber-400">Not Retained</span>
                      )}
                    </div>
                    {incident.resolution.memory_document_id && (
                      <div className="font-mono text-[11px] text-slate-400">
                        Doc ID: {incident.resolution.memory_document_id}
                      </div>
                    )}
                  </div>
                  <button
                    onClick={handleRetryMemory}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Retry Retain
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleResolve} className="space-y-3 text-xs">
                <p className="text-slate-400">
                  Only after engineer confirmation will IncidentIQ retain this verified post-mortem in Hindsight.
                </p>
                <div>
                  <label className="block text-slate-300 mb-1">Confirmed Root Cause *</label>
                  <textarea
                    value={rootCauseInput}
                    onChange={(e) => setRootCauseInput(e.target.value)}
                    rows={2}
                    placeholder="Enter the verified root cause..."
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Verified Resolution Steps (one per line) *</label>
                  <textarea
                    value={stepsInput}
                    onChange={(e) => setStepsInput(e.target.value)}
                    rows={3}
                    placeholder={"Inspect connection lifecycle\nAddress connection leaks\nRestart workers"}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 mb-1">Prevention Recommendations</label>
                    <input
                      value={preventionInput}
                      onChange={(e) => setPreventionInput(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1">Confirmed By</label>
                    <input
                      value={confirmedBy}
                      onChange={(e) => setConfirmedBy(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={resolving}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  {resolving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                  {resolving ? "Confirming & Retaining..." : "Confirm Resolution & Retain in Hindsight"}
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Right Column: Memory Ops & Timeline Notes */}
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Brain className="h-3.5 w-3.5 text-purple-400" /> Hindsight Operations
            </h3>
            {incident.memory_operations?.length ? (
              <div className="space-y-2">
                {incident.memory_operations.map((op) => (
                  <div key={op.id} className="rounded-lg border border-slate-800 bg-slate-900/50 p-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="uppercase font-semibold text-indigo-300">{op.operation_type}</span>
                      <MemoryBadge status={op.status} />
                    </div>
                    <div className="text-slate-400 text-[11px]">{op.error_message || `${op.results_count} result(s)`}</div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">No Hindsight operations yet for this incident.</p>
            )}
          </div>

          <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Incident Timeline &amp; Notes
            </h3>
            <form onSubmit={handleAddNote} className="flex gap-2">
              <input
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Add engineer note..."
                className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200"
              />
              <button
                type="submit"
                className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
            <div className="space-y-2.5 max-h-96 overflow-y-auto">
              {incident.notes?.map((n) => (
                <div key={n.id} className="rounded-lg border border-slate-800/70 bg-slate-900/40 p-2.5 text-xs">
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span className="font-medium text-slate-300">{n.author}</span>
                    <span>{formatDateTime(n.created_at)}</span>
                  </div>
                  <p className="text-slate-300 mt-1">{n.content}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
