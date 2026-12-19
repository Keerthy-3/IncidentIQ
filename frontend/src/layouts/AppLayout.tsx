import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertOctagon,
  BarChart3,
  Bell,
  BookOpen,
  Brain,
  ChevronLeft,
  ChevronRight,
  Cpu,
    LayoutDashboard,
  Lock,
  Menu,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Unlock,
  X,
} from "lucide-react";
import { api } from "@/services/api";
import { cn, formatRelativeTime } from "@/utils/format";
import { DemoScenarioModal } from "@/components/common/DemoScenarioModal";

const NAV_ITEMS = [
  { to: "/", label: "Overview", icon: LayoutDashboard },
  { to: "/incidents", label: "Incidents", icon: AlertOctagon },
  { to: "/investigation", label: "AI Investigation", icon: Cpu },
  { to: "/memory", label: "Memory Center", icon: Brain },
  { to: "/runbooks", label: "Runbooks", icon: BookOpen },
  { to: "/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/settings", label: "Settings", icon: Settings },
];

const PAGE_TITLES: Record<string, string> = {
  "/": "Overview Dashboard",
  "/incidents": "Incident Management",
  "/investigation": "AI Investigation Copilot",
  "/memory": "Hindsight Memory Center",
  "/runbooks": "Runbook Management",
  "/analytics": "Incident & Memory Analytics",
  "/settings": "System & Integration Settings",
};

export function AppLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [accessKeyInput, setAccessKeyInput] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const location = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data: health } = useQuery({
    queryKey: ["health"],
    queryFn: api.getHealth,
    refetchInterval: 30000,
  });

  const { data: notifications = [] } = useQuery({
    queryKey: ["notifications"],
    queryFn: api.getNotifications,
    refetchInterval: 15000,
  });

  const { data: authStatus } = useQuery({
    queryKey: ["auth-status"],
    queryFn: () =>
      api.getAuthStatus().catch(() => ({ auth_required: false, authenticated: true })),
    staleTime: 30000,
  });

  useEffect(() => {
    const onAuthRequired = () => setAuthModalOpen(true);
    window.addEventListener("incidentiq:auth-required", onAuthRequired);
    return () => window.removeEventListener("incidentiq:auth-required", onAuthRequired);
  }, []);

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      await api.verifyAccessKey(accessKeyInput);
      setAccessKeyInput("");
      setAuthModalOpen(false);
      qc.invalidateQueries({ queryKey: ["auth-status"] });
      qc.invalidateQueries({ queryKey: ["settings"] });
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Invalid access key");
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLockWorkspace = async () => {
    await api.logoutAuth();
    qc.invalidateQueries({ queryKey: ["auth-status"] });
    qc.invalidateQueries({ queryKey: ["settings"] });
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const pageTitle =
    PAGE_TITLES[location.pathname] ||
    (location.pathname.startsWith("/incidents/") ? "Incident Details" : "IncidentIQ");

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/incidents?search=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const handleMarkRead = async (id: number) => {
    await api.markNotificationRead(id);
    qc.invalidateQueries({ queryKey: ["notifications"] });
  };

  const handleMarkAllRead = async () => {
    await api.markAllNotificationsRead();
    qc.invalidateQueries({ queryKey: ["notifications"] });
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-[#070b13] border-r border-slate-800/80">
      {/* Brand */}
      <div className="flex h-16 items-center justify-between px-4 border-b border-slate-800/80">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-md shadow-indigo-950/50">
            <ShieldAlert className="h-5 w-5" />
          </div>
          {!collapsed && (
            <div className="truncate">
              <div className="text-sm font-bold tracking-tight text-white">IncidentIQ</div>
              <div className="text-[10px] font-medium uppercase tracking-wider text-indigo-400">
                AI SRE Agent
              </div>
            </div>
          )}
        </div>
        <button
          onClick={() => setCollapsed((c) => !c)}
          className="hidden lg:flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-800 hover:text-white"
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 p-3 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-indigo-600/15 text-indigo-300 border border-indigo-500/30"
                    : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-100 border border-transparent"
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </NavLink>
          );
        })}
      </nav>

      {/* Connection Status Footer */}
      {!collapsed && (
        <div className="border-t border-slate-800/80 p-3 space-y-2 text-xs">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 px-1">
            System Status
          </div>
          <div className="space-y-1.5 rounded-lg bg-slate-900/60 border border-slate-800/80 p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Backend API</span>
              <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                {health ? "Online" : "Checking"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Hindsight</span>
              <span
                className={cn(
                  "flex items-center gap-1.5 font-medium",
                  health?.memory_configured ? "text-emerald-400" : "text-amber-400"
                )}
              >
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    health?.memory_configured ? "bg-emerald-400" : "bg-amber-400"
                  )}
                />
                {health?.memory_configured ? "Configured" : "Needs Setup"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Groq LLM</span>
              <span
                className={cn(
                  "flex items-center gap-1.5 font-medium",
                  health?.llm_configured ? "text-emerald-400" : "text-amber-400"
                )}
              >
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    health?.llm_configured ? "bg-emerald-400" : "bg-amber-400"
                  )}
                />
                {health?.llm_configured ? "Configured" : "Needs Key"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 px-1 pt-1">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-semibold text-indigo-300 border border-indigo-500/30">
              AR
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-medium text-slate-200">Alex Rivera</div>
              <div className="truncate text-[11px] text-slate-500">Senior SRE On-Call</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[#090d16] text-slate-100">
      {/* Desktop Sidebar */}
      <aside className={cn("hidden lg:block transition-all duration-200 shrink-0", collapsed ? "w-16" : "w-64")}>
        <SidebarContent />
      </aside>

      {/* Mobile Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <div className="relative w-64 max-w-xs z-50">
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        {/* Top Bar */}
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-slate-800/80 bg-[#0b101b]/90 px-4 lg:px-6 backdrop-blur">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold text-white">{pageTitle}</h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Global Search */}
            <form onSubmit={handleSearch} className="hidden md:flex items-center relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search incidents, services..."
                className="w-60 rounded-lg border border-slate-800 bg-slate-900/80 pl-9 pr-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </form>

            {/* Run Demo Scenario */}
            <button
              onClick={() => setDemoOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600/20 border border-indigo-500/40 px-3 py-1.5 text-xs font-medium text-indigo-300 hover:bg-indigo-600/30 transition-colors"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Run Demo Scenario</span>
            </button>

            {/* Workspace Access Lock/Unlock (shown when APP_ACCESS_KEY is enabled) */}
            {authStatus?.auth_required && (
              authStatus.authenticated ? (
                <button
                  onClick={handleLockWorkspace}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 transition-colors"
                  title="Workspace unlocked — click to lock"
                >
                  <Unlock className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Unlocked</span>
                </button>
              ) : (
                <button
                  onClick={() => setAuthModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/20 transition-colors"
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Unlock Workspace</span>
                </button>
              )
            )}

            {/* Connection Pill */}
            <div className="hidden xl:flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/70 px-2.5 py-1 text-[11px] text-slate-300">
              <Activity className="h-3.5 w-3.5 text-emerald-400" />
              <span>{health?.status === "healthy" ? "All Systems Nominal" : "Check Settings"}</span>
            </div>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((o) => !o)}
                className="relative rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute right-1.5 top-1.5 flex h-2 w-2 rounded-full bg-indigo-500" />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-slate-800 bg-[#0d1320] shadow-2xl z-50 overflow-hidden">
                  <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
                    <span className="text-xs font-semibold text-white">
                      Notifications ({unreadCount} unread)
                    </span>
                    <div className="flex items-center gap-2">
                      {unreadCount > 0 && (
                        <button
                          onClick={handleMarkAllRead}
                          className="text-[11px] text-indigo-400 hover:text-indigo-300"
                        >
                          Mark all read
                        </button>
                      )}
                      <button onClick={() => setNotifOpen(false)} className="text-slate-400 hover:text-white">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-800/70">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-500">No notifications yet.</div>
                    ) : (
                      notifications.slice(0, 12).map((n) => (
                        <div
                          key={n.id}
                          onClick={() => {
                            if (!n.is_read) handleMarkRead(n.id);
                            if (n.incident_id) {
                              setNotifOpen(false);
                              navigate(`/incidents/${n.incident_id}`);
                            }
                          }}
                          className={cn(
                            "p-3 cursor-pointer hover:bg-slate-800/50 transition-colors",
                            !n.is_read && "bg-indigo-500/5"
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-slate-200">{n.title}</span>
                            <span className="text-[10px] text-slate-500 shrink-0">
                              {formatRelativeTime(n.created_at)}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">{n.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Settings Shortcut */}
            <button
              onClick={() => navigate("/settings")}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
              aria-label="Settings"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 overflow-y-auto p-4 lg:p-6">
          <Outlet />
        </main>
      </div>

      <DemoScenarioModal open={demoOpen} onClose={() => setDemoOpen(false)} />

      {authModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#0d1320] p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-amber-400" />
                <h2 className="text-sm font-semibold text-white">Unlock IncidentIQ Workspace</h2>
              </div>
              <button
                onClick={() => setAuthModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-slate-400 mb-4">
              Enter the shared workspace access key to create or modify incidents, run AI investigations, confirm resolutions, retain Hindsight memories, or view settings.
            </p>
            <form onSubmit={handleUnlockSubmit} className="space-y-3">
              <input
                type="password"
                value={accessKeyInput}
                onChange={(e) => setAccessKeyInput(e.target.value)}
                placeholder="Enter workspace access key..."
                autoFocus
                required
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
              />
              {authError && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                  {authError}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(false)}
                  className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                >
                  Read-Only Mode
                </button>
                <button
                  type="submit"
                  disabled={authSubmitting || !accessKeyInput.trim()}
                  className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {authSubmitting ? "Verifying..." : "Unlock"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
