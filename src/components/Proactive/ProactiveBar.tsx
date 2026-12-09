import { Sparkles, BellRing, X } from "lucide-react";
import { formatDue, type Reminder, type Suggestion } from "@/services/proactive";

type Props = {
  suggestions: Suggestion[];
  reminders: Reminder[];
  onRun: (command: string) => void;
  onDismissReminder: (id: string) => void;
};

/** Proactive strip: next-step suggestions and pending scheduled reminders (timers live in FocusTimerPill). */
export function ProactiveBar({ suggestions, reminders, onRun, onDismissReminder }: Props) {
  const nonTimers = reminders.filter((r) => r.kind !== "timer");
  if (suggestions.length === 0 && nonTimers.length === 0) return null;

  return (
    <div className="mb-2 w-full space-y-2">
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

      {nonTimers.slice(0, 2).map((r) => (
        <div
          key={r.id}
          className="flex items-center gap-2 rounded-xl border border-[color:var(--neon)]/40 px-3 py-1.5 text-[0.65rem]"
        >
          <BellRing className="size-3 shrink-0 text-[color:var(--neon)]" />
          <span className="min-w-0 flex-1 truncate">{r.text}</span>
          <span className="text-muted-foreground">in {formatDue(r.dueAt)}</span>
          <button onClick={() => onDismissReminder(r.id)} aria-label="Dismiss reminder">
            <X className="size-3 text-muted-foreground hover:text-destructive" />
          </button>
        </div>
      ))}
    </div>
  );
}
