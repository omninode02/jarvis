import { useEffect, useState } from "react";
import { Timer, Plus, X } from "lucide-react";
import { formatCountdown, type Reminder } from "@/services/proactive";

type Props = {
  timers: Reminder[];
  onStartTimer: (label: string, durationMs: number) => void;
  onExtendTimer: (id: string, addMs: number) => void;
  onCancelTimer: (id: string) => void;
};

const QUICK_TIMERS = [
  { label: "Focus 25m", name: "Pomodoro Focus", ms: 25 * 60_000 },
  { label: "10m", name: "Focus Timer", ms: 10 * 60_000 },
  { label: "Break 5m", name: "Short Break", ms: 5 * 60_000 },
] as const;

/** Compact Obsidian countdown pill under the orb for Pomodoro / focus timers. */
export function FocusTimerPill({ timers, onStartTimer, onExtendTimer, onCancelTimer }: Props) {
  const [now, setNow] = useState(() => Date.now());
  const active = timers[0];

  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);

  if (!active) {
    return (
      <div className="mb-2 flex flex-wrap items-center justify-center gap-1.5">
        <span className="flex items-center gap-1 font-mono text-[0.62rem] text-muted-foreground">
          <Timer className="size-3 text-[color:var(--neon)]" />
        </span>
        {QUICK_TIMERS.map((t) => (
          <button
            key={t.label}
            type="button"
            onClick={() => onStartTimer(t.name, t.ms)}
            className="rounded-full border border-border bg-white/[0.03] px-2.5 py-0.5 font-mono text-[0.65rem] text-muted-foreground transition hover:border-white/25 hover:bg-white/[0.07] hover:text-foreground"
          >
            {t.label}
          </button>
        ))}
      </div>
    );
  }

  const remaining = Math.max(0, active.dueAt - now);
  const total = Math.max(remaining, active.durationMs ?? 25 * 60_000);
  const pct = Math.min(100, Math.max(0, ((total - remaining) / total) * 100));

  return (
    <div className="mb-2 w-full max-w-xs overflow-hidden rounded-2xl border border-white/15 bg-white/[0.04] px-3 py-2 backdrop-blur-md">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Timer className="size-3.5 shrink-0 animate-pulse text-[color:var(--neon)]" />
          <span className="truncate text-xs font-medium text-foreground">{active.text}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="font-mono text-sm font-semibold tracking-tight text-[color:var(--neon)] tabular-nums">
            {formatCountdown(active.dueAt, now)}
          </span>
          <button
            type="button"
            onClick={() => onExtendTimer(active.id, 5 * 60_000)}
            title="Add 5 minutes"
            aria-label="Add 5 minutes to focus timer"
            className="flex items-center gap-0.5 rounded-md border border-border bg-white/[0.04] px-1.5 py-0.5 font-mono text-[0.6rem] text-muted-foreground transition hover:border-white/25 hover:text-foreground"
          >
            <Plus className="size-2.5" />
            5m
          </button>
          <button
            type="button"
            onClick={() => onCancelTimer(active.id)}
            title="Cancel timer"
            aria-label="Cancel focus timer"
            className="grid size-5 place-items-center rounded-md text-muted-foreground transition hover:bg-white/[0.08] hover:text-destructive"
          >
            <X className="size-3" />
          </button>
        </div>
      </div>
      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/[0.08]">
        <div
          className="h-full rounded-full bg-[color:var(--neon)] transition-[width] duration-1000"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
