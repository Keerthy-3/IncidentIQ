import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Brain, CheckCircle2, Database, RefreshCw } from "lucide-react";
import { api } from "@/services/api";
import { formatDateTime } from "@/utils/format";
import { MemoryBadge } from "@/components/common/Badges";
import { useToast } from "@/components/common/ToastProvider";

export function MemoryCenterPage() {
  const qc = useQueryClient();
  const { addToast } = useToast();

  const { data: status } = useQuery({
    queryKey: ["memory", "status"],
    queryFn: api.getMemoryStatus,
  });

  const { data: activity } = useQuery({
    queryKey: ["memory", "activity"],
    queryFn: api.getMemoryActivity,
  });

  const handleRetry = async (opId: number) => {
    try {
      const res = await api.retryMemoryOperation(opId);
      qc.invalidateQueries({ queryKey: ["memory"] });
      if (res.status === "success") {
        addToast("Retention Succeeded", "Post-mortem stored in Hindsight.", "success");
      } else {
        addToast("Retry Failed", res.error || "Hindsight unavailable.", "error");
      }
    } catch (e: any) {
      addToast("Error", e.message, "error");
    }
  };

  const conn = status?.connection;
  const stats = status?.locally_tracked_stats;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-white flex items-center gap-2">
            <Brain className="h-5 w-5 text-purple-400" /> Hindsight Memory Center
          </h2>
          <p className="text-xs text-slate-400">
            Persistent AI memory bank status, recall/retain audit trail, and failed-operation retry controls.
          </p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2 text-xs">
          Bank ID: <span className="font-mono text-indigo-300">{status?.bank_id || "—"}</span>
        </div>
      </div>

      {/* Connection Banner */}
      {conn && !conn.connected && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />
          <div>
            <div className="font-semibold text-amber-100">Hindsight Service Not Connected</div>
            <p className="mt-1">{conn.error}</p>
            <p className="mt-1 text-amber-300/80">
              Configure <code>HINDSIGHT_BASE_URL</code>, <code>HINDSIGHT_API_KEY</code>, and{" "}
              <code>HINDSIGHT_BANK_ID</code> in your <code>.env</code> file.
            </p>
          </div>
        </div>
      )}

      {/* Locally Tracked Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          {
            label: "Hindsight Status",
            value: conn?.connected ? "Connected" : "Offline",
            sub: conn?.base_url || "Not configured",
          },
          {
            label: "Tracked Recalls",
            value: stats?.total_recall_operations ?? 0,
            sub: `${stats?.successful_recall_operations ?? 0} succeeded (local log)`,
          },
          {
            label: "Tracked Retains",
            value: stats?.total_retain_operations ?? 0,
            sub: `${stats?.successful_retain_operations ?? 0} succeeded (local log)`,
          },
          {
            label: "Retained Post-Mortems",
            value: activity?.retained_postmortems?.length ?? 0,
            sub: "Engineer-verified in bank",
          },
          {
            label: "Failed Operations",
            value: stats?.failed_operations ?? 0,
            sub: "Eligible for retry",
          },
        ].map((card) => (
          <div key={card.label} className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-4">
            <div className="text-xs text-slate-400">{card.label}</div>
            <div className="mt-1.5 text-xl font-bold text-white">{card.value}</div>
            <div className="mt-1 text-[11px] text-slate-500 truncate">{card.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Operations Log */}
        <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] overflow-hidden">
          <div className="border-b border-slate-800 px-5 py-3.5 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Memory Operations Timeline</h3>
            <span className="text-[11px] text-slate-400">Recall &amp; Retain Audit</span>
          </div>
          <div className="divide-y divide-slate-800/70 max-h-[480px] overflow-y-auto">
            {(activity?.operations || []).length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No Hindsight operations recorded yet. Run an AI investigation or resolve an incident.
              </div>
            ) : (
              activity!.operations.map((op) => (
                <div key={op.id} className="p-4 text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-slate-800 px-2 py-0.5 font-mono uppercase text-[10px] text-indigo-300">
                        {op.operation_type}
                      </span>
                      <span className="font-mono text-slate-200">{op.incident_key || "General"}</span>
                      <MemoryBadge status={op.status} />
                    </div>
                    <span className="text-[11px] text-slate-500">{formatDateTime(op.created_at)}</span>
                  </div>
                  <p className="text-slate-400 line-clamp-2">{op.query_or_summary}</p>
                  {op.error_message && <p className="text-red-400 text-[11px]">{op.error_message}</p>}
                  {op.operation_type === "retain" && op.status !== "success" && op.incident_id && (
                    <button
                      onClick={() => handleRetry(op.id)}
                      className="inline-flex items-center gap-1 rounded border border-indigo-500/40 bg-indigo-500/10 px-2.5 py-1 text-[11px] text-indigo-300 hover:bg-indigo-500/20"
                    >
                      <RefreshCw className="h-3 w-3" /> Retry Retention
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Retained Post-Mortems */}
        <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] overflow-hidden">
          <div className="border-b border-slate-800 px-5 py-3.5 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Database className="h-4 w-4 text-emerald-400" /> Retained Verified Post-Mortems
            </h3>
          </div>
          <div className="divide-y divide-slate-800/70 max-h-[480px] overflow-y-auto">
            {(activity?.retained_postmortems || []).length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No verified post-mortems retained in Hindsight yet.
              </div>
            ) : (
              activity!.retained_postmortems.map((pm: any) => (
                <div key={pm.incident_id} className="p-4 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5" /> {pm.incident_key}
                    </span>
                    <span className="text-slate-400">{pm.affected_service}</span>
                  </div>
                  <div className="font-medium text-slate-200">{pm.incident_title}</div>
                  <p className="text-slate-400">{pm.resolution.confirmed_root_cause}</p>
                  <div className="font-mono text-[10px] text-slate-500">
                    Doc ID: {pm.resolution.memory_document_id}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
