import { cn, severityClasses, statusClasses } from "@/utils/format";

export function SeverityBadge({ severity }: { severity: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium",
        severityClasses(severity)
      )}
    >
      {severity}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium",
        statusClasses(status)
      )}
    >
      {status}
    </span>
  );
}

export function MemoryBadge({ status }: { status: string }) {
  const styles =
    status === "success"
      ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
      : status === "failed"
      ? "bg-red-500/15 text-red-400 border-red-500/30"
      : "bg-amber-500/15 text-amber-300 border-amber-500/30";
  return (
    <span className={cn("inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium", styles)}>
      {status}
    </span>
  );
}
