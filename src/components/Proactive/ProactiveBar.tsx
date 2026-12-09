import { useEffect, useState } from "react";
import { Sparkles, BellRing, Bell, Plus, Clock, X } from "lucide-react";
import {
  formatDue,
  formatReminderTime,
  type Reminder,
  type Suggestion,
} from "@/services/proactive";

type Props = {
  suggestions: Suggestion[];
  reminders: Reminder[];
  firedAlerts?: Reminder[] | undefined;
  alertPermission?: NotificationPermission | "unsupported" | undefined;
  onEnableAlerts?: (() => Promise<boolean> | void) | undefined;
  onAddReminder?: ((text: string, dueAt: number) => void) | undefined;
  onSnoozeAlert?: ((alert: Reminder, addMs: number) => void) | undefined;
  onDismissAlert?: ((id: string) => void) | undefined;
  onRun: (command: string) => void;
  onDismissReminder: (id: string) => void;
};

function defaultTimeValue(): string {
  const d = new Date(Date.now() + 15 * 60_000);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

/** Proactive strip: fired alert banners, quick reminder composer, live scheduled reminders, and suggestions. */
export function ProactiveBar({
  suggestions,
  reminders,
  firedAlerts = [],
  alertPermission,
  onEnableAlerts,
  onAddReminder,
  onSnoozeAlert,
  onDismissAlert,
  onRun,
  onDismissReminder,
}: Props) {
  const nonTimers = reminders.filter((r) => r.kind !== "timer");
  const [now, setNow] = useState(() => Date.now());
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [timeStr, setTimeStr] = useState(defaultTimeValue);

  useEffect(() => {
    if (nonTimers.length === 0) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [nonTimers.length]);

  const submitQuickOffset = (offsetMs: number) => {
    const clean = title.trim();
    if (!clean || !onAddReminder) return;
    onAddReminder(clean, Date.now() + offsetMs);
    setTitle("");
    setAdding(false);
  };

  const submitQuickReminder = () => {
    const clean = title.trim();
    if (!clean || !onAddReminder) return;
    const [hh, mm] = timeStr.split(":").map(Number);
    if (hh === undefined || mm === undefined || Number.isNaN(hh) || Number.isNaN(mm)) return;
    const target = new Date();
    target.setHours(hh, mm, 0, 0);
    if (target.getTime() <= Date.now()) target.setDate(target.getDate() + 1);
    onAddReminder(clean, target.getTime());
    setTitle("");
    setAdding(false);
  };

  return (
    <div className="mb-2 w-full space-y-2">
      {firedAlerts.map((a) => (
        <div
          key={a.id}
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-2 text-xs text-amber-100 shadow-lg backdrop-blur-md"
        >
          <div className="flex min-w-0 items-center gap-2">
            <BellRing className="size-4 shrink-0 animate-bounce text-amber-300" />
            <span className="truncate font-medium">
              {a.kind === "timer" ? "Timer Done:" : "Reminder Due:"} {a.text}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {onSnoozeAlert && (
              <button
                type="button"
                onClick={() => onSnoozeAlert(a, 5 * 60_000)}
                className="rounded-lg border border-amber-300/35 bg-black/30 px-2 py-0.5 text-[0.65rem] font-medium text-amber-100 transition hover:bg-black/50"
              >
                +5m snooze
              </button>
            )}
            {onDismissAlert && (
              <button
                type="button"
                onClick={() => onDismissAlert(a.id)}
                aria-label="Dismiss due reminder"
                className="rounded-lg border border-white/15 bg-black/30 px-2 py-0.5 text-[0.65rem] text-foreground transition hover:bg-black/50"
              >
                Dismiss
              </button>
            )}
          </div>
        </div>
      ))}

      {onAddReminder && (
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (!adding) setTimeStr(defaultTimeValue());
              setAdding((v) => !v);
            }}
            className="inline-flex items-center gap-1 rounded-full border border-border bg-white/[0.03] px-2.5 py-0.5 text-[0.65rem] text-muted-foreground transition hover:border-[color:var(--neon)]/50 hover:text-foreground"
          >
            <Plus className="size-3 text-[color:var(--neon)]" />
            Remind me
          </button>
          {nonTimers.length > 0 && alertPermission === "default" && onEnableAlerts && (
            <button
              type="button"
              onClick={() => void onEnableAlerts()}
              className="inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-500/10 px-2.5 py-0.5 text-[0.65rem] text-amber-200 transition hover:bg-amber-500/20"
            >
              <Bell className="size-3" />
              Enable desktop alerts
            </button>
          )}
          {nonTimers.length > 0 && alertPermission === "denied" && (
            <span className="inline-flex items-center gap-1 rounded-full border border-destructive/35 bg-destructive/10 px-2.5 py-0.5 text-[0.62rem] text-destructive">
              Desktop notifications blocked in browser settings (in-app alert + sound active)
            </span>
          )}
        </div>
      )}

      {adding && onAddReminder && (
        <div className="space-y-1.5 rounded-xl border border-white/15 bg-white/[0.04] p-2 backdrop-blur-md">
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  submitQuickReminder();
                }
              }}
              placeholder="Reminder (e.g. Drink water)"
              aria-label="Reminder description"
              className="min-w-0 flex-1 rounded-lg border border-border bg-black/40 px-2.5 py-1 text-xs text-foreground placeholder:text-muted-foreground focus:border-[color:var(--neon)]/60 focus:outline-none"
            />
            <label className="flex items-center gap-1 rounded-lg border border-border bg-black/40 px-2 py-1 text-xs text-foreground">
              <Clock className="size-3 text-muted-foreground" />
              <input
                type="time"
                value={timeStr}
                onChange={(e) => setTimeStr(e.target.value)}
                aria-label="Reminder time"
                className="bg-transparent font-mono text-xs text-foreground focus:outline-none"
              />
            </label>
            <button
              type="button"
              onClick={submitQuickReminder}
              disabled={!title.trim()}
              className="rounded-lg bg-[color:var(--neon)] px-2.5 py-1 text-xs font-medium text-black transition hover:opacity-90 disabled:opacity-40"
            >
              Set
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-[0.6rem] text-muted-foreground">Quick:</span>
            {[
              { label: "+1m", ms: 60_000 },
              { label: "+5m", ms: 5 * 60_000 },
              { label: "+15m", ms: 15 * 60_000 },
              { label: "+1h", ms: 3_600_000 },
            ].map((q) => (
              <button
                key={q.label}
                type="button"
                disabled={!title.trim()}
                onClick={() => submitQuickOffset(q.ms)}
                className="rounded-md border border-border bg-white/[0.03] px-1.5 py-0.5 font-mono text-[0.6rem] text-muted-foreground transition hover:border-[color:var(--neon)]/50 hover:text-foreground disabled:opacity-40"
              >
                {q.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {suggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="flex items-center gap-1 text-[0.55rem] tracking-[0.2em] text-muted-foreground uppercase">
            <Sparkles className="size-3 text-[color:var(--neon)]" /> Next
          </span>
          {suggestions.map((s) => (
            <button
              key={s.label}
              onClick={() => onRun(s.command)}
              className="rounded-full border border-border px-2.5 py-1 text-[0.62rem] transition hover:border-[color:var(--neon)]/60 hover:text-[color:var(--neon)]"
            >
              {s.label}
            </button>
          ))}
        </div>
      )}

      {nonTimers.slice(0, 3).map((r) => (
        <div
          key={r.id}
          className="flex items-center gap-2 rounded-xl border border-[color:var(--neon)]/40 bg-white/[0.03] px-3 py-1.5 text-[0.65rem]"
        >
          <BellRing className="size-3 shrink-0 text-[color:var(--neon)]" />
          <span className="min-w-0 flex-1 truncate font-medium text-foreground">{r.text}</span>
          <span className="shrink-0 font-mono text-[0.62rem] text-muted-foreground tabular-nums">
            {formatReminderTime(r.dueAt, now)} · in {formatDue(r.dueAt, now)}
          </span>
          <button onClick={() => onDismissReminder(r.id)} aria-label="Dismiss reminder">
            <X className="size-3 text-muted-foreground hover:text-destructive" />
          </button>
        </div>
      ))}
    </div>
  );
}
