import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Plus, RotateCcw, Search, X } from "lucide-react";
import { api } from "@/services/api";
import { formatRelativeTime } from "@/utils/format";
import { SeverityBadge, StatusBadge } from "@/components/common/Badges";
import { useToast } from "@/components/common/ToastProvider";

const createIncidentSchema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters"),
  description: z.string().min(5, "Description must be at least 5 characters"),
  affected_service: z.string().min(2, "Affected service is required"),
  environment: z.enum(["Production", "Staging", "Development"]),
  severity: z.enum(["Critical", "High", "Medium", "Low"]),
  category: z.string().min(2, "Category is required"),
  error_message: z.string().optional(),
  logs: z.string().optional(),
  additional_context: z.string().optional(),
  assigned_engineer: z.string().optional(),
  tags_raw: z.string().optional(),
});

type CreateIncidentForm = z.infer<typeof createIncidentSchema>;

export function IncidentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { addToast } = useToast();

  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [severity, setSeverity] = useState("all");
  const [status, setStatus] = useState("all");
  const [service, setService] = useState("all");
  const [days, setDays] = useState<string>("all");
  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState("desc");
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["incidents", search, severity, status, service, days, sortBy, sortOrder, page],
    queryFn: () =>
      api.listIncidents({
        search,
        severity,
        status,
        service,
        days: days === "all" ? undefined : Number(days),
        sort_by: sortBy,
        sort_order: sortOrder,
        page,
        page_size: 12,
      }),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateIncidentForm>({
    resolver: zodResolver(createIncidentSchema),
    defaultValues: {
      environment: "Production",
      severity: "High",
      category: "Database",
      assigned_engineer: "On-Call SRE",
    },
  });

  const onCreate = async (values: CreateIncidentForm) => {
    try {
      const tags = (values.tags_raw || "")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const created = await api.createIncident({
        title: values.title,
        description: values.description,
        affected_service: values.affected_service,
        environment: values.environment,
        severity: values.severity,
        category: values.category,
        error_message: values.error_message || "",
        logs: values.logs || "",
        additional_context: values.additional_context || "",
        assigned_engineer: values.assigned_engineer || "Unassigned",
        tags,
      });
      addToast("Incident Created", `${created.incident_key} persisted to database.`, "success");
      qc.invalidateQueries({ queryKey: ["incidents"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
      reset();
      setModalOpen(false);
      navigate(`/incidents/${created.id}`);
    } catch (e: any) {
      addToast("Error", e.message || "Failed to create incident", "error");
    }
  };

  const clearFilters = () => {
    setSearch("");
    setSeverity("all");
    setStatus("all");
    setService("all");
    setDays("all");
    setPage(1);
    setSearchParams({});
  };

  const items = data?.items || [];
  const total = data?.total || 0;
  const totalPages = Math.max(1, Math.ceil(total / 12));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-white">Incidents</h2>
          <p className="text-xs text-slate-400">
            Track, filter, investigate, and resolve production and staging incidents.
          </p>
        </div>
        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500"
        >
          <Plus className="h-4 w-4" /> Report Incident
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 rounded-xl border border-slate-800/80 bg-[#0d1320] p-4">
        <div className="relative lg:col-span-2">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search ID, title, service, error..."
            className="w-full rounded-lg border border-slate-800 bg-slate-900 pl-9 pr-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <select
          value={severity}
          onChange={(e) => {
            setSeverity(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200"
        >
          <option value="all">All Severities</option>
          <option value="Critical">Critical</option>
          <option value="High">High</option>
          <option value="Medium">Medium</option>
          <option value="Low">Low</option>
        </select>

        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200"
        >
          <option value="all">All Statuses</option>
          <option value="Open">Open</option>
          <option value="Investigating">Investigating</option>
          <option value="Mitigating">Mitigating</option>
          <option value="Resolved">Resolved</option>
          <option value="Reopened">Reopened</option>
        </select>

        <select
          value={days}
          onChange={(e) => {
            setDays(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200"
        >
          <option value="all">All Time</option>
          <option value="1">Last 24h</option>
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
        </select>

        <button
          onClick={clearFilters}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Clear
        </button>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-800/80 bg-[#0d1320] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 bg-slate-900/50 text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">ID</th>
                <th className="px-4 py-3 font-medium">Title</th>
                <th className="px-4 py-3 font-medium">Service</th>
                <th className="px-4 py-3 font-medium">Env</th>
                <th className="px-4 py-3 font-medium">Severity</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Memory</th>
                <th className="px-4 py-3 font-medium">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    Loading incidents...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    No incidents match the current filters.
                  </td>
                </tr>
              ) : (
                items.map((inc) => (
                  <tr
                    key={inc.id}
                    onClick={() => navigate(`/incidents/${inc.id}`)}
                    className="cursor-pointer hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="px-4 py-3 font-mono text-indigo-400 font-medium">{inc.incident_key}</td>
                    <td className="px-4 py-3 text-slate-200 max-w-xs truncate">
                      {inc.title}
                      {inc.is_demo && (
                        <span className="ml-2 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                          demo
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-300">{inc.affected_service}</td>
                    <td className="px-4 py-3 text-slate-400">{inc.environment}</td>
                    <td className="px-4 py-3"><SeverityBadge severity={inc.severity} /></td>
                    <td className="px-4 py-3"><StatusBadge status={inc.status} /></td>
                    <td className="px-4 py-3">
                      {inc.has_historical_memory ? (
                        <span className="text-purple-400 font-medium">Recalled</span>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-400">{formatRelativeTime(inc.created_at)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-slate-800 px-4 py-3 text-xs text-slate-400">
          <span>
            Showing {items.length} of {total} incidents
          </span>
          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="rounded border border-slate-700 px-2.5 py-1 disabled:opacity-40"
            >
              Prev
            </button>
            <span>
              Page {page} / {totalPages}
            </span>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded border border-slate-700 px-2.5 py-1 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Create Incident Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-2xl rounded-xl border border-slate-800 bg-[#0d1320] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <h3 className="text-sm font-semibold text-white">Report New Incident</h3>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit(onCreate)} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-slate-300 mb-1">Incident Title *</label>
                  <input
                    {...register("title")}
                    placeholder="e.g., Unable to acquire database connection on payments-api"
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  />
                  {errors.title && <p className="text-red-400 mt-1">{errors.title.message}</p>}
                </div>

                <div>
                  <label className="block text-slate-300 mb-1">Affected Service *</label>
                  <input
                    {...register("affected_service")}
                    placeholder="e.g., payments-api"
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  />
                  {errors.affected_service && (
                    <p className="text-red-400 mt-1">{errors.affected_service.message}</p>
                  )}
                </div>

                <div>
                  <label className="block text-slate-300 mb-1">Category *</label>
                  <input
                    {...register("category")}
                    placeholder="Database, Network, Memory, Auth..."
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 mb-1">Environment</label>
                  <select
                    {...register("environment")}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  >
                    <option value="Production">Production</option>
                    <option value="Staging">Staging</option>
                    <option value="Development">Development</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 mb-1">Severity</label>
                  <select
                    {...register("severity")}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  >
                    <option value="Critical">Critical</option>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-slate-300 mb-1">Description &amp; Symptoms *</label>
                  <textarea
                    {...register("description")}
                    rows={3}
                    placeholder="Describe user impact and observed symptoms..."
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  />
                  {errors.description && <p className="text-red-400 mt-1">{errors.description.message}</p>}
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-slate-300 mb-1">Error Message</label>
                  <input
                    {...register("error_message")}
                    placeholder="e.g., PoolTimeoutError: QueuePool limit reached"
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-slate-100"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-slate-300 mb-1">Application Logs</label>
                  <textarea
                    {...register("logs")}
                    rows={3}
                    placeholder="Paste relevant log lines..."
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 mb-1">Assigned Engineer</label>
                  <input
                    {...register("assigned_engineer")}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 mb-1">Tags (comma-separated)</label>
                  <input
                    {...register("tags_raw")}
                    placeholder="database, timeout, payments"
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-700 px-4 py-2 text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {isSubmitting ? "Creating..." : "Create Incident"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
