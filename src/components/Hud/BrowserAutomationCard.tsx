import { Check, Globe, Loader2, ShieldAlert, X } from "lucide-react";
import type { BrowserAutomationProgress } from "@/services/browser-planner";

type Props = {
  task: BrowserAutomationProgress;
  onCancel: () => void;
  onConfirm: (approved: boolean) => void;
  onDismiss: () => void;
};

const STATUS_STYLES: Record<
  BrowserAutomationProgress["status"],
  { label: string; badgeCls: string }
> = {
  connecting: {
    label: "Connecting",
    badgeCls: "border-cyan-400/40 bg-cyan-400/10 text-cyan-200",
  },
  running: {
    label: "Automating",
    badgeCls: "border-[color:var(--neon)]/50 bg-[color:var(--neon)]/15 text-[color:var(--neon)]",
  },
  awaiting_confirmation: {
    label: "Needs Approval",
    badgeCls: "border-amber-400/50 bg-amber-400/15 text-amber-200",
  },
  completed: {
    label: "Completed",
    badgeCls: "border-emerald-400/45 bg-emerald-400/15 text-emerald-200",
  },
  cancelled: {
    label: "Cancelled",
    badgeCls: "border-white/20 bg-white/[0.06] text-muted-foreground",
  },
  error: {
    label: "Failed",
    badgeCls: "border-destructive/50 bg-destructive/15 text-destructive",
  },
};

export function BrowserAutomationCard({ task, onCancel, onConfirm, onDismiss }: Props) {
  const style = STATUS_STYLES[task.status];
  const pct =
    task.totalSteps > 0 ? Math.min(100, Math.round((task.progress / task.totalSteps) * 100)) : 0;
  const isActive =
    task.status === "connecting" ||
    task.status === "running" ||
    task.status === "awaiting_confirmation";

  return (
    <div
      role="status"
      aria-live="polite"
      className="panel w-full max-w-2xl border-[color:var(--neon)]/30 bg-black/55 px-4 py-3 backdrop-blur-xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {isActive ? (
            <Loader2 className="size-3.5 shrink-0 animate-spin text-[color:var(--neon)]" />
          ) : (
            <Globe className="size-3.5 shrink-0 text-[color:var(--neon)]" />
          )}
          <span className="truncate text-xs font-semibold text-foreground">{task.label}</span>
          <span
            className={`rounded-full border px-2 py-0.5 font-mono text-[0.6rem] uppercase ${style.badgeCls}`}
          >
            {style.label}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {isActive ? (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1 rounded-lg border border-destructive/40 bg-destructive/10 px-2.5 py-1 text-[0.68rem] font-medium text-destructive transition hover:bg-destructive/20"
            >
              <X className="size-3" />
              Cancel
            </button>
          ) : (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss browser automation status"
              className="rounded-lg border border-white/10 bg-white/[0.04] p-1 text-muted-foreground transition hover:text-foreground"
            >
              <X className="size-3" />
            </button>
          )}
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[0.7rem] text-muted-foreground">
        <span className="truncate">
          {task.currentSite ? `${task.currentSite} · ` : ""}
          {task.currentStep}
        </span>
        <span className="font-mono text-[0.65rem]">
          {task.progress}/{task.totalSteps}
        </span>
      </div>

      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
        <div
          className="h-full rounded-full bg-[color:var(--neon)] transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      {task.status === "awaiting_confirmation" && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/35 bg-amber-400/10 px-3 py-2">
          <span className="inline-flex items-center gap-1.5 text-xs text-amber-100">
            <ShieldAlert className="size-3.5 shrink-0 text-amber-300" />
            Approve this consequential browser action?
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onConfirm(false)}
              className="rounded-lg border border-white/15 bg-black/40 px-2.5 py-1 text-xs text-muted-foreground transition hover:text-foreground"
            >
              Decline
            </button>
            <button
              type="button"
              onClick={() => onConfirm(true)}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 text-xs font-semibold text-slate-950 transition hover:bg-amber-300"
            >
              <Check className="size-3" />
              Approve
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
