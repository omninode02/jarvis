import { useEffect, useState } from "react";
import { MapPin, Plus, Radio, Settings, Timer } from "lucide-react";
import { STATION } from "@/services/weather";
import { DiagnosticsPanel } from "@/components/Diagnostics/DiagnosticsPanel";
import { StatsSidebar, type AiStats } from "@/components/Stats/StatsSidebar";
import type { Diagnostics } from "@/hooks/useDiagnostics";

export type LeftQuickAction = "live" | "new-thread" | "focus" | "settings";

type Props = {
  diag: Diagnostics;
  facts: number;
  pending: number;
  stats: AiStats;
  onQuickAction?: ((action: LeftQuickAction) => void) | undefined;
};

/** Left HUD column: Node Time + Command Deck + Live Diagnostics + Hardware Metrics. */
export function LeftSidebar({ diag, facts, pending, stats, onQuickAction }: Props) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  return (
    <aside className="flex h-full w-full flex-col justify-start gap-3 overflow-y-auto pr-1">
      <section className="panel scan-line shrink-0 px-4 py-3.5">
        <header className="mb-2 flex items-center justify-between gap-2">
          <h2 className="label-hud neon-text shrink-0">Node Time</h2>
          <span className="truncate rounded-md border border-[color:var(--neon)]/40 px-2 py-0.5 text-[0.65rem] tracking-wider text-[color:var(--neon)]">
            {STATION.name}
          </span>
        </header>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-display text-xl leading-tight neon-text tabular-nums sm:text-2xl">
            {now ? now.toLocaleTimeString(undefined, { hour12: true }) : "--:--:--"}
          </p>
          <div className="flex items-center gap-1 text-[0.7rem] text-muted-foreground">
            <MapPin className="size-3.5 shrink-0 text-[color:var(--neon)]" />
            <span className="whitespace-nowrap">
              {now
                ? now.toLocaleDateString(undefined, {
                    weekday: "short",
                    day: "2-digit",
                    month: "short",
                  })
                : "—"}
            </span>
          </div>
        </div>
      </section>

      {onQuickAction && (
        <section className="panel scan-line shrink-0 px-4 py-3">
          <header className="mb-2.5 flex items-center justify-between">
            <h2 className="label-hud neon-text">Command Deck</h2>
            <span className="font-mono text-[0.6rem] tracking-wider text-muted-foreground uppercase">
              Quick
            </span>
          </header>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onQuickAction("live")}
              className="flex items-center gap-1.5 rounded-lg border border-[color:var(--neon)]/35 bg-[color:var(--neon)]/12 px-2.5 py-2 text-left font-mono text-[0.68rem] font-medium text-foreground transition hover:border-[color:var(--neon)]/70 hover:bg-[color:var(--neon)]/20"
            >
              <Radio className="size-3.5 shrink-0 text-[color:var(--neon)]" />
              <span>Jarvis Live</span>
            </button>
            <button
              type="button"
              onClick={() => onQuickAction("new-thread")}
              className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2 text-left font-mono text-[0.68rem] text-foreground transition hover:border-white/25 hover:bg-white/[0.07]"
            >
              <Plus className="size-3.5 shrink-0 text-[color:var(--neon)]" />
              <span>New Thread</span>
            </button>
            <button
              type="button"
              onClick={() => onQuickAction("focus")}
              className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2 text-left font-mono text-[0.68rem] text-foreground transition hover:border-white/25 hover:bg-white/[0.07]"
            >
              <Timer className="size-3.5 shrink-0 text-[color:var(--neon)]" />
              <span>25m Focus</span>
            </button>
            <button
              type="button"
              onClick={() => onQuickAction("settings")}
              className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2 text-left font-mono text-[0.68rem] text-foreground transition hover:border-white/25 hover:bg-white/[0.07]"
            >
              <Settings className="size-3.5 shrink-0 text-[color:var(--neon)]" />
              <span>AI &amp; Keys</span>
            </button>
          </div>
        </section>
      )}

      <DiagnosticsPanel diag={diag} facts={facts} pending={pending} />

      <StatsSidebar stats={stats} showAiStats={false} />
    </aside>
  );
}
