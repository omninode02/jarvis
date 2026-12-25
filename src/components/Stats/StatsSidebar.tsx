import { useTelemetry } from "@/hooks/useTelemetry";

export type AiStats = {
  model: string;
  responseMs: number;
  voiceMs: number;
  tokens: number;
  search: string;
  confidence: number;
  memory: string;
};

function Panel({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="panel scan-line shrink-0 p-4">
      <header className="mb-3 flex items-center justify-between">
        <h2 className="label-hud neon-text">{title}</h2>
        {right}
      </header>
      {children}
    </section>
  );
}

function Meter({ label, value }: { label: string; value: number }) {
  return (
    <div className="mb-3 last:mb-0">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="text-[color:var(--neon)]">{value.toFixed(1)}%</span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[color:var(--secondary)]">
        <div
          className="h-full rounded-full transition-[width] duration-700"
          style={{
            width: `${value}%`,
            background: "linear-gradient(90deg, var(--neon-soft), var(--neon))",
            boxShadow: "var(--shadow-neon)",
          }}
        />
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <li className="flex items-center justify-between text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-[color:var(--neon)]">{value}</span>
    </li>
  );
}

export function StatsSidebar({
  stats,
  showAiStats = true,
}: {
  stats: AiStats;
  showAiStats?: boolean | undefined;
}) {
  const t = useTelemetry();

  if (!showAiStats) return null;

  return (
    <div className="flex w-full shrink-0 flex-col gap-3">
      <Panel
        title="AI Statistics"
        right={<span className="text-[0.62rem] text-muted-foreground">Updated</span>}
      >
        <ul className="space-y-2.5">
          <Row label="AI Model" value={stats.model} />
          <Row label="Response Latency" value={`${stats.responseMs} ms`} />
          <Row label="Voice Latency" value={`${stats.voiceMs} ms`} />
          <Row label="Tokens Used" value={stats.tokens.toLocaleString()} />
          <Row label="Search Status" value={stats.search} />
          <Row label="Confidence Level" value={`${stats.confidence.toFixed(1)}%`} />
          <Row label="Memory Status" value={stats.memory} />
          <Row label="Internet Latency" value={`${t.ping} ms`} />
          <Row
            label="Network"
            value={
              t.online
                ? t.downlink > 0
                  ? `${t.downlink} Mb/s · ${t.netType}`
                  : "Online"
                : "Offline"
            }
          />
        </ul>
      </Panel>
    </div>
  );
}
