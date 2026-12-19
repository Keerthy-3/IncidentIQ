import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  AlertOctagon,
  Brain,
  CheckCircle2,
  Clock,
  Flame,
  Layers,
  Server,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "@/services/api";
import { formatRelativeTime } from "@/utils/format";
import { MemoryBadge, SeverityBadge, StatusBadge } from "@/components/common/Badges";

const SEVERITY_COLORS: Record<string, string> = {
  Critical: "#ef4444",
  High: "#f97316",
  Medium: "#eab308",
  Low: "#3b82f6",
};

const STATUS_COLORS: Record<string, string> = {
  Open: "#64748b",
  Investigating: "#6366f1",
  Mitigating: "#f59e0b",
  Resolved: "#10b981",
  Reopened: "#f43f5e",
};

export function OverviewPage() {
  const [days, setDays] = useState(30);
  const navigate = useNavigate();

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ["dashboard", "stats", days],
    queryFn: () => api.getDashboardStats(days),
  });

  const { data: charts } = useQuery({
    queryKey: ["dashboard", "charts", days],
    queryFn: () => api.getDashboardCharts(days),
  });

  const { data: recent = [] } = useQuery({
    queryKey: ["dashboard", "recent"],
    queryFn: () => api.getRecentIncidents(8),
  });

  const { data: panels } = useQuery({
    queryKey: ["dashboard", "panels"],
    queryFn: api.getOverviewPanels,
  });

  const { data: memoryStatus } = useQuery({
    queryKey: ["memory", "status"],
    queryFn: api.getMemoryStatus,
  });

  const metrics = [
    {
      label: "Total Incidents",
      value: stats?.total_incidents ?? "—",
      desc: `Last ${days} days`,
      icon: Layers,
      accent: "text-indigo-400 bg-indigo-500/10",
    },
    {
      label: "Active Incidents",
      value: stats?.active_incidents ?? "—",
      desc: "Open, Investigating or Mitigating",
      icon: Activity,
      accent: "text-amber-400 bg-amber-500/10",
    },
    {
      label: "Critical Incidents",
      value: stats?.critical_incidents ?? "—",
      desc: "Unresolved Critical severity",
      icon: Flame,
      accent: "text-red-400 bg-red-500/10",
    },
    {
      label: "Resolved Incidents",
      value: stats?.resolved_incidents ?? "—",
      desc: "Verified & closed",
      icon: CheckCircle2,
      accent: "text-emerald-400 bg-emerald-500/10",
    },
    {
      label: "Avg Resolution Time",
      value: stats?.avg_resolution_minutes != null ? `${stats.avg_resolution_minutes}m` : "N/A",
      desc: "Mean time to resolve",
      icon: Clock,
      accent: "text-sky-400 bg-sky-500/10",
    },
    {
      label: "With Historical Memory",
      value: stats?.incidents_with_historical_memory ?? "—",
      desc: "Hindsight memories recalled",
      icon: Brain,
      accent: "text-purple-400 bg-purple-500/10",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-white">Operations Command Center</h2>
          <p className="text-xs text-slate-400">
            Real-time incident telemetry, AI investigation coverage, and Hindsight memory activity.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {[7, 14, 30, 90].map((d) => (
            <button
              key={d}
              onClick={() => setDays(d)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium border transition-colors ${
                days === d
                  ? "bg-indigo-600/20 border-indigo-500/50 text-indigo-300"
                  : "bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200"
              }`}
            >
              {d}d
            </button>
          ))}
        </div>
      </div>

      {/* 6 Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {metrics.map((m) => {
          const Icon = m.icon;
          return (
            <div
              key={m.label}
              className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-4 hover:border-slate-700 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">{m.label}</span>
                <div className={`rounded-lg p-1.5 ${m.accent}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-bold text-white">
                {statsLoading ? "..." : m.value}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">{m.desc}</div>
            </div>
          );
        })}
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
        {/* 1. Incidents Over Time */}
        <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
            Incidents Over Time
          </h3>
          <div className="h-52">
            {charts?.incidents_over_time?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={charts.incidents_over_time}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="date" tick={{ fill: "#64748b", fontSize: 10 }} />
                  <YAxis tick={{ fill: "#64748b", fontSize: 10 }} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#1e293b", fontSize: 12 }} />
                  <Area type="monotone" dataKey="count" stroke="#6366f1" fill="#6366f1" fillOpacity={0.2} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">No incident data in range</div>
            )}
          </div>
        </div>

        {/* 2. Incidents by Severity */}
        <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
            Incidents by Severity
          </h3>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={charts?.by_severity || []} dataKey="value" nameKey="name" innerRadius={45} outerRadius={75} paddingAngle={3}>
                  {(charts?.by_severity || []).map((entry: any) => (
                    <Cell key={entry.name} fill={SEVERITY_COLORS[entry.name] || "#64748b"} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#1e293b", fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 3. Incidents by Status */}
        <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
            Incidents by Status
          </h3>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts?.by_status || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="name" tick={{ fill: "#64748b", fontSize: 10 }} />
                <YAxis tick={{ fill: "#64748b", fontSize: 10 }} allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#1e293b", fontSize: 12 }} />
                <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                  {(charts?.by_status || []).map((entry: any) => (
                    <Cell key={entry.name} fill={STATUS_COLORS[entry.name] || "#6366f1"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 4. Most Affected Services */}
        <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
            Most Affected Services
          </h3>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts?.top_services || []} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis type="number" tick={{ fill: "#64748b", fontSize: 10 }} allowDecimals={false} />
                <YAxis type="category" dataKey="service" width={110} tick={{ fill: "#94a3b8", fontSize: 10 }} />
                <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#1e293b", fontSize: 12 }} />
                <Bar dataKey="count" fill="#3b82f6" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 5. Resolution Time Trends */}
        <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
            Resolution Time Trends (min)
          </h3>
          <div className="h-52">
            {charts?.resolution_time_trends?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={charts.resolution_time_trends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="date" tick={{ fill: "#64748b", fontSize: 10 }} />
                  <YAxis tick={{ fill: "#64748b", fontSize: 10 }} />
                  <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#1e293b", fontSize: 12 }} />
                  <Area type="monotone" dataKey="avg_minutes" stroke="#10b981" fill="#10b981" fillOpacity={0.2} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">No resolved incidents in range</div>
            )}
          </div>
        </div>

        {/* 6. Recurring Incident Categories */}
        <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
            Recurring Categories
          </h3>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts?.by_category || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="category" tick={{ fill: "#64748b", fontSize: 10 }} />
                <YAxis tick={{ fill: "#64748b", fontSize: 10 }} allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#1e293b", fontSize: 12 }} />
                <Bar dataKey="count" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Incidents Table */}
      <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <AlertOctagon className="h-4 w-4 text-indigo-400" />
            <h3 className="text-sm font-semibold text-white">Recent Incidents</h3>
          </div>
          <button
            onClick={() => navigate("/incidents")}
            className="text-xs font-medium text-indigo-400 hover:text-indigo-300"
          >
            View all incidents →
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 bg-slate-900/50 text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Incident ID</th>
                <th className="px-4 py-3 font-medium">Title</th>
                <th className="px-4 py-3 font-medium">Service</th>
                <th className="px-4 py-3 font-medium">Severity</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Engineer</th>
                <th className="px-4 py-3 font-medium">Created</th>
                <th className="px-4 py-3 font-medium">AI Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {recent.map((inc) => (
                <tr
                  key={inc.id}
                  onClick={() => navigate(`/incidents/${inc.id}`)}
                  className="cursor-pointer hover:bg-slate-800/40 transition-colors"
                >
                  <td className="px-4 py-3 font-mono text-indigo-400 font-medium">{inc.incident_key}</td>
                  <td className="px-4 py-3 text-slate-200 max-w-xs truncate">{inc.title}</td>
                  <td className="px-4 py-3 text-slate-300">{inc.affected_service}</td>
                  <td className="px-4 py-3"><SeverityBadge severity={inc.severity} /></td>
                  <td className="px-4 py-3"><StatusBadge status={inc.status} /></td>
                  <td className="px-4 py-3 text-slate-400">{inc.assigned_engineer}</td>
                  <td className="px-4 py-3 text-slate-400">{formatRelativeTime(inc.created_at)}</td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                      {inc.ai_investigation_status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Additional Overview Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Active Incident Queue */}
        <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-4 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Active Incident Queue
          </h3>
          <div className="space-y-2">
            {(panels?.active_queue || []).length === 0 ? (
              <p className="text-xs text-slate-500">No active incidents in queue.</p>
            ) : (
              panels?.active_queue?.map((i: any) => (
                <div
                  key={i.id}
                  onClick={() => navigate(`/incidents/${i.id}`)}
                  className="cursor-pointer rounded-lg border border-slate-800 bg-slate-900/50 p-2.5 hover:border-slate-700"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-indigo-400">{i.incident_key}</span>
                    <SeverityBadge severity={i.severity} />
                  </div>
                  <p className="text-xs text-slate-200 mt-1 truncate">{i.title}</p>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Service Health Summary */}
        <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-4 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Server className="h-3.5 w-3.5 text-sky-400" /> Service Health Summary
          </h3>
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {(panels?.service_health || []).map((svc: any) => (
              <div key={svc.service} className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-900/40 px-3 py-2 text-xs">
                <span className="font-medium text-slate-200">{svc.service}</span>
                <span
                  className={`text-[11px] font-medium ${
                    svc.status === "Healthy"
                      ? "text-emerald-400"
                      : svc.status === "Critical"
                      ? "text-red-400"
                      : "text-amber-400"
                  }`}
                >
                  {svc.status} ({svc.active} active)
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Memory System Status & Recent Recalls */}
        <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-4 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Brain className="h-3.5 w-3.5 text-purple-400" /> Hindsight Memory Status
          </h3>
          <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-3 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-400">Bank ID:</span>
              <span className="font-mono text-indigo-300">{memoryStatus?.bank_id || "—"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Connection:</span>
              <span className={memoryStatus?.connection?.connected ? "text-emerald-400" : "text-amber-400"}>
                {memoryStatus?.connection?.connected ? "Connected" : "Not Connected"}
              </span>
            </div>
          </div>
          <div className="space-y-2">
            {(panels?.recent_recalls || []).slice(0, 3).map((op: any) => (
              <div key={op.id} className="flex items-center justify-between text-xs border-b border-slate-800/60 pb-1.5">
                <span className="font-mono text-slate-300">{op.incident_key || "Query"}</span>
                <MemoryBadge status={op.status} />
              </div>
            ))}
            {(panels?.recent_recalls || []).length === 0 && (
              <p className="text-xs text-slate-500">No Hindsight recall operations recorded yet.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
