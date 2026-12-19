import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BarChart3 } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "@/services/api";

export function AnalyticsPage() {
  const [days, setDays] = useState(30);

  const { data } = useQuery({
    queryKey: ["analytics", days],
    queryFn: () => api.getAnalyticsOverview(days),
  });

  const overview = data?.overview || {};
  const charts = data?.charts || {};
  const mem = data?.memory_activity || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-white flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-indigo-400" /> Analytics &amp; Reliability Metrics
          </h2>
          <p className="text-xs text-slate-400">
            Calculated directly from persisted incident records and recorded Hindsight memory operations.
          </p>
        </div>
        <div className="flex gap-2">
          {[7, 30, 90].map((d) => (
            <button
              key={d}
              onClick={() => setDays(d)}
              className={`rounded-lg border px-3 py-1.5 text-xs ${
                days === d
                  ? "border-indigo-500/50 bg-indigo-600/20 text-indigo-300"
                  : "border-slate-800 bg-slate-900 text-slate-400"
              }`}
            >
              {d}d
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-4">
          <div className="text-xs text-slate-400">Total Incidents</div>
          <div className="text-2xl font-bold text-white mt-1">{overview.total_incidents ?? "—"}</div>
        </div>
        <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-4">
          <div className="text-xs text-slate-400">Avg Resolution Time</div>
          <div className="text-2xl font-bold text-white mt-1">
            {overview.avg_resolution_minutes != null ? `${overview.avg_resolution_minutes}m` : "N/A"}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-4">
          <div className="text-xs text-slate-400">Memory Recalls / Retains</div>
          <div className="text-2xl font-bold text-white mt-1">
            {mem.total_recalls ?? 0} / {mem.total_retains ?? 0}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-4">
          <div className="text-xs text-slate-400">Incidents With Memory</div>
          <div className="text-2xl font-bold text-white mt-1">
            {overview.incidents_with_historical_memory ?? 0}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
            Service-Wise Incident Distribution
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.top_services || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="service" tick={{ fill: "#64748b", fontSize: 10 }} />
                <YAxis tick={{ fill: "#64748b", fontSize: 10 }} allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#1e293b", fontSize: 12 }} />
                <Bar dataKey="count" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-4 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Most Common Confirmed Root Causes
          </h3>
          {(data?.top_root_causes || []).length === 0 ? (
            <p className="text-xs text-slate-500">No verified root causes recorded yet.</p>
          ) : (
            <div className="space-y-2">
              {data?.top_root_causes?.map((rc: any, i: number) => (
                <div key={i} className="flex items-start justify-between gap-3 rounded-lg border border-slate-800 bg-slate-900/50 p-3 text-xs">
                  <span className="text-slate-200">{rc.root_cause}</span>
                  <span className="rounded bg-indigo-500/20 px-2 py-0.5 text-indigo-300 font-semibold shrink-0">
                    {rc.count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
