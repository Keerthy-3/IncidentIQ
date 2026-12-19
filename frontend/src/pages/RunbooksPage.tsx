import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Plus, Search, Trash2, X } from "lucide-react";
import { api } from "@/services/api";
import { formatDateTime } from "@/utils/format";
import { useToast } from "@/components/common/ToastProvider";

export function RunbooksPage() {
  const qc = useQueryClient();
  const { addToast } = useToast();

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [service, setService] = useState("");
  const [rbCategory, setRbCategory] = useState("Database");
  const [troubleshooting, setTroubleshooting] = useState("");
  const [resolution, setResolution] = useState("");
  const [risk, setRisk] = useState("");

  const { data: runbooks = [], isLoading } = useQuery({
    queryKey: ["runbooks", search, category],
    queryFn: () => api.listRunbooks({ search, category }),
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !service.trim() || !description.trim()) {
      addToast("Validation", "Title, service, and description are required.", "error");
      return;
    }
    await api.createRunbook({
      title: title.trim(),
      description: description.trim(),
      service: service.trim(),
      category: rbCategory,
      incident_types: [],
      prerequisites: [],
      troubleshooting_steps: troubleshooting.split("\n").map((s) => s.trim()).filter(Boolean),
      resolution_steps: resolution.split("\n").map((s) => s.trim()).filter(Boolean),
      risk_information: risk.trim(),
      author: "Platform SRE",
    });
    qc.invalidateQueries({ queryKey: ["runbooks"] });
    setModalOpen(false);
    setTitle("");
    setDescription("");
    setService("");
    setTroubleshooting("");
    setResolution("");
    setRisk("");
    addToast("Runbook Created", "Saved to runbook library.", "success");
  };

  const handleDelete = async (id: number) => {
    await api.deleteRunbook(id);
    qc.invalidateQueries({ queryKey: ["runbooks"] });
    addToast("Deleted", "Runbook removed.", "info");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-white flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-sky-400" /> Runbook Library
          </h2>
          <p className="text-xs text-slate-400">
            Operational playbooks referenced by the AI Investigation Agent (never auto-executed).
          </p>
        </div>
        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500"
        >
          <Plus className="h-4 w-4" /> Create Runbook
        </button>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search runbooks..."
            className="w-full rounded-lg border border-slate-800 bg-slate-900 pl-9 pr-3 py-2 text-xs text-slate-200"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200"
        >
          <option value="all">All Categories</option>
          <option value="Database">Database</option>
          <option value="Network">Network</option>
          <option value="Memory">Memory</option>
          <option value="Cache">Cache</option>
        </select>
      </div>

      {isLoading ? (
        <div className="text-xs text-slate-400">Loading runbooks...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {runbooks.map((rb) => (
            <div key={rb.id} className="rounded-xl border border-slate-800/80 bg-[#0d1320] p-5 space-y-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-white">{rb.title}</h3>
                  <div className="text-[11px] text-indigo-400 mt-0.5">
                    {rb.service} • {rb.category} • Updated {formatDateTime(rb.updated_at)}
                  </div>
                </div>
                <button
                  onClick={() => handleDelete(rb.id)}
                  className="rounded p-1.5 text-slate-500 hover:bg-slate-800 hover:text-red-400"
                  title="Delete runbook"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <p className="text-slate-300">{rb.description}</p>
              {rb.resolution_steps?.length > 0 && (
                <div>
                  <div className="font-semibold text-slate-400 mb-1">Resolution Steps</div>
                  <ol className="list-decimal list-inside space-y-0.5 text-slate-300">
                    {rb.resolution_steps.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ol>
                </div>
              )}
              {rb.risk_information && (
                <div className="rounded border border-amber-500/20 bg-amber-500/5 p-2.5 text-amber-200/90">
                  <strong>Risk Note:</strong> {rb.risk_information}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-800 bg-[#0d1320] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Create Runbook</h3>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Runbook title *"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  value={service}
                  onChange={(e) => setService(e.target.value)}
                  placeholder="Service (e.g., payments-api) *"
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                />
                <input
                  value={rbCategory}
                  onChange={(e) => setRbCategory(e.target.value)}
                  placeholder="Category"
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                />
              </div>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                placeholder="Description *"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
              />
              <textarea
                value={troubleshooting}
                onChange={(e) => setTroubleshooting(e.target.value)}
                rows={2}
                placeholder="Troubleshooting steps (one per line)"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
              />
              <textarea
                value={resolution}
                onChange={(e) => setResolution(e.target.value)}
                rows={2}
                placeholder="Resolution steps (one per line)"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
              />
              <input
                value={risk}
                onChange={(e) => setRisk(e.target.value)}
                placeholder="Risk information"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-700 px-4 py-2 text-slate-300"
                >
                  Cancel
                </button>
                <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white">
                  Save Runbook
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
