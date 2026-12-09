import { useEffect, useState } from "react";
import { MapPin } from "lucide-react";
import { STATION } from "@/services/weather";
import { DiagnosticsPanel } from "@/components/Diagnostics/DiagnosticsPanel";
import { StatsSidebar, type AiStats } from "@/components/Stats/StatsSidebar";
import type { Diagnostics } from "@/hooks/useDiagnostics";

type Props = {
  diag: Diagnostics;
  facts: number;
  pending: number;
  stats: AiStats;
};

/** Left HUD column: Node Time + Live Diagnostics + Hardware Metrics (without AI Statistics bar). */
export function LeftSidebar({ diag, facts, pending, stats }: Props) {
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
                ? now.toLocaleDateString(undefined, { weekday: "short", day: "2-digit", month: "short" })
                : "—"}
            </span>
          </div>
        </div>
      </section>

      <DiagnosticsPanel diag={diag} facts={facts} pending={pending} />

      <StatsSidebar stats={stats} showAiStats={false} />
    </aside>
  );
}
