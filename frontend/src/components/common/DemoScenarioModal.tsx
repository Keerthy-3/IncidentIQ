import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  Brain,
  CheckCircle2,
  Loader2,
  Play,
  Sparkles,
  X,
} from "lucide-react";
import { api } from "@/services/api";
import { useToast } from "@/components/common/ToastProvider";
import type { IncidentDetail, InvestigationReport } from "@/types";

interface Props {
  open: boolean;
  onClose: () => void;
}

export function DemoScenarioModal({ open, onClose }: Props) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { addToast } = useToast();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [firstIncident, setFirstIncident] = useState<IncidentDetail | null>(null);
  const [firstReport, setFirstReport] = useState<InvestigationReport | null>(null);
  const [retainResult, setRetainResult] = useState<Record<string, any> | null>(null);
  const [secondIncident, setSecondIncident] = useState<IncidentDetail | null>(null);
  const [secondReport, setSecondReport] = useState<InvestigationReport | null>(null);

  if (!open) return null;

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ["incidents"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    qc.invalidateQueries({ queryKey: ["memory"] });
    qc.invalidateQueries({ queryKey: ["notifications"] });
  };

  const runStep1 = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.startDemo();
      setFirstIncident(res.incident);
      setFirstReport(res.investigation);
      invalidateAll();
      setStep(2);
      addToast("Step 1 Complete", "INC-DEMO-001 created and investigated.", "success");
    } catch (e: any) {
      setError(e.message || "Failed to start demo scenario");
    } finally {
      setLoading(false);
    }
  };

  const runStep2 = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.confirmDemoFirst();
      setFirstIncident(res.incident);
      setRetainResult(res.memory_retention);
      invalidateAll();
      setStep(3);
      if (res.memory_retention?.status === "success") {
        addToast("Post-Mortem Retained", "INC-DEMO-001 stored in Hindsight memory bank.", "success");
      } else {
        addToast("Retention Notice", res.memory_retention?.error || "Check Hindsight configuration.", "error");
      }
    } catch (e: any) {
      setError(e.message || "Failed to confirm first incident");
    } finally {
      setLoading(false);
    }
  };

  const runStep3 = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.analyzeDemoSecond();
      setSecondIncident(res.incident);
      setSecondReport(res.investigation);
      invalidateAll();
      addToast("Step 3 Complete", "INC-DEMO-002 investigated with Hindsight recall.", "success");
    } catch (e: any) {
      setError(e.message || "Failed to analyze second incident");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-3xl rounded-xl border border-slate-800 bg-[#0d1320] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-400">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">Guided Hindsight Learning Demo</h2>
              <p className="text-xs text-slate-400">
                Demonstrates real Hindsight retain &amp; recall across INC-DEMO-001 → INC-DEMO-002
              </p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Stepper */}
          <div className="grid grid-cols-3 gap-3">
            {[
              { num: 1, title: "1. First Incident (INC-DEMO-001)", desc: "Investigate DB pool exhaustion" },
              { num: 2, title: "2. Confirm & Retain", desc: "Store verified post-mortem in Hindsight" },
              { num: 3, title: "3. Second Incident (INC-DEMO-002)", desc: "Recall memory & guide analysis" },
            ].map((s) => (
              <div
                key={s.num}
                className={`rounded-lg border p-3 ${
                  step === s.num
                    ? "border-indigo-500/60 bg-indigo-500/10"
                    : step > s.num
                    ? "border-emerald-500/40 bg-emerald-500/10"
                    : "border-slate-800 bg-slate-900/50"
                }`}
              >
                <div className="text-xs font-semibold text-slate-200">{s.title}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">{s.desc}</div>
              </div>
            ))}
          </div>

          {error && (
            <div className="flex items-start gap-2.5 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Step 1 View */}
          {step === 1 && (
            <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4 space-y-3">
              <h3 className="text-sm font-semibold text-white">
                Step 1: Create &amp; Investigate INC-DEMO-001 (payments-api)
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Simulates a production High-severity incident where <code className="text-indigo-300">payments-api</code>{" "}
                experiences database connection pool exhaustion. IncidentIQ queries Hindsight (baseline) and runs Groq LLM
                analysis.
              </p>
              <button
                onClick={runStep1}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                {loading ? "Running Investigation..." : "Start Step 1: Investigate INC-DEMO-001"}
              </button>
            </div>
          )}

          {/* Step 2 View */}
          {step === 2 && firstIncident && (
            <div className="space-y-4">
              <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-indigo-400">{firstIncident.incident_key}</span>
                  <span className="text-xs text-slate-400">
                    AI Status: <strong className="text-slate-200">{firstReport?.status}</strong>
                  </span>
                </div>
                {firstReport?.status === "failed" ? (
                  <p className="text-xs text-amber-300">
                    LLM note: {firstReport.error_message} (You can still confirm the engineer resolution below.)
                  </p>
                ) : (
                  <p className="text-xs text-slate-300">{firstReport?.summary}</p>
                )}
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4 space-y-3">
                <h3 className="text-sm font-semibold text-white">
                  Step 2: Engineer Confirms Root Cause &amp; Retains in Hindsight
                </h3>
                <p className="text-xs text-slate-300">
                  Confirms root cause: <em>"Database connection pool exhaustion caused by connection leaks and insufficient pool configuration"</em>{" "}
                  and calls <code className="text-indigo-300">aretain()</code> to persist the verified post-mortem in Hindsight.
                </p>
                <button
                  onClick={runStep2}
                  disabled={loading}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                  {loading ? "Retaining in Hindsight..." : "Confirm Resolution & Retain Memory"}
                </button>
              </div>
            </div>
          )}

          {/* Step 3 View */}
          {step === 3 && (
            <div className="space-y-4">
              {retainResult && (
                <div
                  className={`rounded-lg border p-3.5 text-xs ${
                    retainResult.status === "success"
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                      : "border-amber-500/40 bg-amber-500/10 text-amber-200"
                  }`}
                >
                  <div className="font-semibold">
                    Hindsight Retain Status: {retainResult.status.toUpperCase()}
                  </div>
                  {retainResult.error && <div className="mt-1">{retainResult.error}</div>}
                  {retainResult.document_id && (
                    <div className="mt-1 font-mono text-[11px] opacity-80">
                      Document ID: {retainResult.document_id}
                    </div>
                  )}
                </div>
              )}

              {!secondIncident ? (
                <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4 space-y-3">
                  <h3 className="text-sm font-semibold text-white">
                    Step 3: Trigger INC-DEMO-002 &amp; Recall Historical Memory
                  </h3>
                  <p className="text-xs text-slate-300">
                    Creates a second similar incident on <code className="text-indigo-300">payments-api</code> ("Unable to
                    acquire database connection") and performs a real Hindsight <code className="text-indigo-300">arecall()</code>{" "}
                    before Groq analysis.
                  </p>
                  <button
                    onClick={runStep3}
                    disabled={loading}
                    className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                  >
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Brain className="h-4 w-4" />}
                    {loading ? "Recalling & Analyzing..." : "Run Step 3: Investigate INC-DEMO-002"}
                  </button>
                </div>
              ) : (
                <div className="rounded-lg border border-indigo-500/40 bg-indigo-500/10 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono text-indigo-300">{secondIncident.incident_key}</span>
                    <span className="text-xs text-slate-300">
                      Recalled Memories: <strong>{secondReport?.recalled_memories?.length ?? 0}</strong>
                    </span>
                  </div>
                  <p className="text-xs text-slate-200">{secondReport?.memory_explanation || secondReport?.error_message}</p>
                  <div className="flex items-center gap-3 pt-1">
                    <button
                      onClick={() => {
                        onClose();
                        navigate(`/investigation?incidentId=${secondIncident.id}`);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500"
                    >
                      Open in AI Investigation <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => {
                        onClose();
                        navigate("/memory");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
                    >
                      View Memory Center
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
