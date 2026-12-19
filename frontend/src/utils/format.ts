import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return date.toLocaleDateString();
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString();
}

export function severityClasses(severity: string): string {
  switch (severity) {
    case "Critical":
      return "bg-red-500/15 text-red-400 border-red-500/30";
    case "High":
      return "bg-orange-500/15 text-orange-400 border-orange-500/30";
    case "Medium":
      return "bg-amber-500/15 text-amber-300 border-amber-500/30";
    default:
      return "bg-blue-500/15 text-blue-400 border-blue-500/30";
  }
}

export function statusClasses(status: string): string {
  switch (status) {
    case "Resolved":
      return "bg-emerald-500/15 text-emerald-400 border-emerald-500/30";
    case "Investigating":
      return "bg-indigo-500/15 text-indigo-400 border-indigo-500/30";
    case "Mitigating":
      return "bg-amber-500/15 text-amber-300 border-amber-500/30";
    case "Reopened":
      return "bg-rose-500/15 text-rose-400 border-rose-500/30";
    default:
      return "bg-slate-700/50 text-slate-300 border-slate-600/50";
  }
}
