import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  BookOpen,
  Brain,
  CheckCircle2,
  Cpu,
  History,
  Loader2,
  Play,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { api } from "@/services/api";
import { SeverityBadge, StatusBadge } from "@/components/common/Badges";
import { useToast } from "@/components/common/ToastProvider";

export function InvestigationPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const qc = useQueryClient();
  const { addToast } = useToast();

  const { data: incidentsResp } = useQuery({
    queryKey: ["incidents", "all-for-copilot"],
    queryFn: () => api.listIncidents({ page: 1, page_size: 50 }),
  });

  const incidents = incidentsResp?.items || [];
  const paramId = Number(searchParams.get("incidentId"));
  const [selectedId, setSelectedId] = useState<number | null>(
    !Number.isNaN(paramId) && paramId > 0 ? paramId : null
  );

  useEffect(() => {
    if (!selectedId && incidents.length > 0) {
      const active = incidents.find((i) => i.status !== "Resolved") || incidents[0];
      setSelectedId(active.id);
    }
  }, [incidents, selectedId]);

  const { data: incident, isLoading } = useQuery({
    queryKey: ["incident", selectedId],
    queryFn: () => api.getIncident(selectedId!),
    enabled: Boolean(selectedId),
  });

  const [running, setRunning] = useState(false);
  const [rootCause, setRootCause] = useState("");
  const [stepsText, setStepsText] = useState("");
  const [resolving, setResolving] = useState(false);

  const report = incident?.investigations?.[0];

  useEffect(() => {
    if (report && report.status === "completed") {
      setRootCause(report.probable_root_cause || "");
      setStepsText((report.recommended_steps || []).map((s) => s.step).join("\n"));
    }
  }, [report?.id]);

  const handleInvestigate = async () => {
    if (!selectedId) return;
    setRunning(true);
    try {
      const res = await api.analyzeIncident(selectedId);
      qc.invalidateQueries({ queryKey: ["incident", selectedId] });
      qc.invalidateQueries({ queryKey: ["memory"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
      if (res.status === "completed") {
        addToast("Investigation Complete", "Groq + Hindsight analysis ready.", "success");
      } else {
        addToast("Investigation Failed", res.error_message || "Provider error.", "error");
      }
    } catch (e: any) {
      addToast("Error", e.message, "error");
    } finally {
      setRunning(false);
    }
  };

  const handleReview = async (status: "accepted" | "rejected") => {
    if (!selectedId || !report) return;
    await api.reviewInvestigation(selectedId, report.id, { review_status: status });
    qc.invalidateQueries({ queryKey: ["incident", selectedId] });
    addToast("Review Recorded", `Analysis marked as ${status}.`, "info");
  };

  const handleConfirmResolution = async () => {
    if (!selectedId) return;
    const steps = stepsText.split("\n").map((s) => s.trim()).filter(Boolean);
    if (!rootCause.trim() || steps.length === 0) {
      addToast("Required", "Enter confirmed root cause and resolution steps.", "error");
      return;
    }
    setResolving(true);
    try {
      const res = await api.resolveIncident(selectedId, {
        confirmed_root_cause: rootCause.trim(),
        resolution_steps: steps,
        prevention_recommendations: "",
        runbook_references: (report?.relevant_runbooks || []).map((r) => r.title),
        confirmed_by: "Alex Rivera",
      });
      qc.invalidateQueries({ queryKey: ["incident", selectedId] });
      qc.invalidateQueries({ queryKey: ["incidents"] });
      qc.invalidateQueries({ queryKey: ["memory"] });
      if (res.memory_retention?.status === "success") {
        addToast("Verified & Retained", "Post-mortem stored in Hindsight.", "success");
      } else {
        addToast("Resolved (Retention Notice)", res.memory_retention?.error || "Check Hindsight.", "error");
      }
    } finally {
      setResolving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* LEFT PANEL: Incident Selector & Logs */}
      <div className="xl:col-span-3 space-y-4">
        <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-4 space-y-3">
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
            Select Incident
          </label>
          <select
            value={selectedId || ""}
            onChange={(e) => {
              const next = Number(e.target.value);
              setSelectedId(next);
              setSearchParams({ incidentId: String(next) });
            }}
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100"
          >
            {incidents.map((inc) => (
              <option key={inc.id} value={inc.id}>
                {inc.incident_key} — {inc.title.slice(0, 40)}
              </option>
            ))}
          </select>

          {incident && (
            <div className="space-y-3 pt-2 text-xs">
              <div className="flex items-center gap-2 flex-wrap">
                <SeverityBadge severity={incident.severity} />
                <StatusBadge status={incident.status} />
              </div>
              <div>
                <div className="text-slate-500">Service / Env</div>
                <div className="font-medium text-slate-200">
                  {incident.affected_service} ({incident.environment})
                </div>
              </div>
              <div>
                <div className="text-slate-500">Symptoms</div>
                <p className="text-slate-300 mt-0.5 leading-relaxed">{incident.description}</p>
              </div>
              {incident.error_message && (
                <div>
                  <div className="text-slate-500 mb-1">Error</div>
                  <pre className="rounded border border-red-500/20 bg-red-950/20 p-2 font-mono text-[11px] text-red-300 whitespace-pre-wrap">
                    {incident.error_message}
                  </pre>
                </div>
              )}
              {incident.logs && (
                <div>
                  <div className="text-slate-500 mb-1">Logs</div>
                  <pre className="rounded border border-slate-800 bg-slate-950 p-2 font-mono text-[11px] text-slate-300 max-h-48 overflow-y-auto whitespace-pre-wrap">
                    {incident.logs}
                  </pre>
                </div>
              )}

              <button
                onClick={handleInvestigate}
                disabled={running}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                {running ? "Recalling & Analyzing..." : "Run AI Investigation"}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* CENTER PANEL: AI Investigation Report & Engineer Confirmation */}
      <div className="xl:col-span-5 space-y-4">
        <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-indigo-400" />
              <h3 className="text-sm font-semibold text-white">AI Investigation Report</h3>
            </div>
            {report && (
              <span className="font-mono text-[11px] text-slate-400">{report.model_used}</span>
            )}
          </div>

          {isLoading || running ? (
            <div className="py-12 flex flex-col items-center justify-center text-xs text-slate-400 gap-3">
              <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
              <span>Querying Hindsight memory &amp; running Groq SRE analysis...</span>
            </div>
          ) : !report ? (
            <div className="py-12 text-center text-xs text-slate-400">
              Click <strong>Run AI Investigation</strong> to recall Hindsight memories and analyze this incident.
            </div>
          ) : report.status === "failed" ? (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-300 space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4" /> AI Investigation Failed
              </div>
              <p>{report.error_message}</p>
              <button
                onClick={handleInvestigate}
                className="rounded border border-red-500/40 px-3 py-1.5 text-xs hover:bg-red-500/20"
              >
                Retry Investigation
              </button>
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              <div>
                <div className="text-slate-400 font-semibold uppercase tracking-wider mb-1">Executive Summary</div>
                <p className="text-slate-200 text-sm leading-relaxed">{report.summary}</p>
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3.5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-300">Probable Root Cause (Hypothesis)</span>
                  <span className="rounded bg-indigo-500/20 px-2 py-0.5 text-indigo-300 font-medium">
                    {report.root_cause_confidence} Confidence
                  </span>
                </div>
                <p className="text-slate-200">{report.probable_root_cause}</p>
              </div>

              {report.evidence?.length > 0 && (
                <div>
                  <div className="text-slate-400 font-semibold uppercase tracking-wider mb-1">Observed Evidence</div>
                  <ul className="list-disc list-inside space-y-1 text-slate-300">
                    {report.evidence.map((ev, i) => (
                      <li key={i}>{ev}</li>
                    ))}
                  </ul>
                </div>
              )}

              {report.recommended_steps?.length > 0 && (
                <div>
                  <div className="text-slate-400 font-semibold uppercase tracking-wider mb-1.5">
                    Recommended Troubleshooting &amp; Mitigation
                  </div>
                  <div className="space-y-2">
                    {report.recommended_steps.map((s, i) => (
                      <div key={i} className="rounded-lg border border-slate-800 bg-slate-900/50 p-3">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-slate-100">{s.step}</span>
                          <span className="text-[10px] rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
                            {s.priority}
                          </span>
                        </div>
                        <p className="text-slate-400 mt-1">{s.rationale}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-3">
                  <div className="font-semibold text-slate-300 mb-1">Impact Assessment</div>
                  <p className="text-slate-400">{report.impact_assessment}</p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-3">
                  <div className="font-semibold text-slate-300 mb-1">Risk Assessment</div>
                  <p className="text-slate-400">{report.risk_assessment}</p>
                </div>
              </div>

              {/* Engineer Review */}
              <div className="flex items-center justify-between border-t border-slate-800 pt-3">
                <span className="text-slate-400">
                  Review status: <strong className="text-slate-200">{report.engineer_review_status}</strong>
                </span>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleReview("accepted")}
                    className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-emerald-300 hover:bg-emerald-500/20"
                  >
                    <ThumbsUp className="h-3.5 w-3.5" /> Accept
                  </button>
                  <button
                    onClick={() => handleReview("rejected")}
                    className="inline-flex items-center gap-1 rounded border border-red-500/40 bg-red-500/10 px-2.5 py-1 text-red-300 hover:bg-red-500/20"
                  >
                    <ThumbsDown className="h-3.5 w-3.5" /> Reject
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Confirm & Retain Box */}
        {incident && incident.status !== "Resolved" && (
          <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-5 space-y-3 text-xs">
            <h4 className="text-sm font-semibold text-white flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" /> Confirm Root Cause &amp; Retain Memory
            </h4>
            <textarea
              value={rootCause}
              onChange={(e) => setRootCause(e.target.value)}
              rows={2}
              placeholder="Confirmed root cause..."
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
            />
            <textarea
              value={stepsText}
              onChange={(e) => setStepsText(e.target.value)}
              rows={3}
              placeholder="Verified resolution steps (one per line)..."
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
            />
            <button
              onClick={handleConfirmResolution}
              disabled={resolving}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {resolving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              Confirm Resolution &amp; Retain in Hindsight
            </button>
          </div>
        )}
      </div>

      {/* RIGHT PANEL: Hindsight Memories & Runbooks */}
      <div className="xl:col-span-4 space-y-4">
        <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-4 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Brain className="h-4 w-4 text-purple-400" /> Hindsight Historical Memory
          </h3>
          {report?.memory_explanation ? (
            <div className="rounded-lg border border-purple-500/30 bg-purple-500/10 p-3 text-xs text-purple-100">
              {report.memory_explanation}
            </div>
          ) : (
            <p className="text-xs text-slate-500">Run investigation to query Hindsight memory bank.</p>
          )}

          {report?.similar_historical_incidents?.length ? (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-slate-400 flex items-center gap-1">
                <History className="h-3.5 w-3.5" /> Similar Historical Incidents
              </div>
              {report.similar_historical_incidents.map((sim, i) => (
                <div key={i} className="rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-xs space-y-1">
                  <div className="font-mono font-semibold text-indigo-300">{sim.incident_reference}</div>
                  <div className="text-slate-400">{sim.similarity_reason}</div>
                  <div className="text-slate-200">
                    <strong>Root Cause:</strong> {sim.historical_root_cause}
                  </div>
                  <div className="text-emerald-300">
                    <strong>Resolution:</strong> {sim.historical_resolution}
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {report?.recalled_memories?.length ? (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-slate-400">Raw Recalled Hindsight Items</div>
              {report.recalled_memories.map((mem, i) => (
                <div key={i} className="rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-[11px] text-slate-300 whitespace-pre-wrap">
                  {String(mem.text || JSON.stringify(mem))}
                </div>
              ))}
            </div>
          ) : null}
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-4 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <BookOpen className="h-4 w-4 text-sky-400" /> Referenced Runbooks
          </h3>
          {report?.relevant_runbooks?.length ? (
            <div className="space-y-2">
              {report.relevant_runbooks.map((rb) => (
                <div key={rb.id} className="rounded-lg border border-slate-800 bg-slate-900/50 p-3 text-xs">
                  <div className="font-medium text-slate-200">{rb.title}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {rb.service} • {rb.category}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">No runbooks matched yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}
