import { Activity, Gauge, Zap, AlertTriangle, WifiOff, Brain } from "lucide-react";
import type { Diagnostics } from "@/hooks/useDiagnostics";

type Props = { diag: Diagnostics; facts: number; pending: number };

function Row({ label, value, tone }: { label: string; value: string; tone?: "ok" | "warn" | "bad" }) {
  const color =
    tone === "bad"
      ? "text-destructive"
      : tone === "warn"
        ? "text-[color:var(--foreground)]"
        : "text-[color:var(--neon)]";
  return (
    <li className="flex items-center justify-between text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span className={color}>{value}</span>
    </li>
  );
}

/** Real-time link diagnostics: time-to-first-token, p95, error rate, frame health. */
export function DiagnosticsPanel({ diag, facts, pending }: Props) {
  const bars = diag.samples.slice(-18);
  const peak = Math.max(600, ...bars.map((s) => s.totalMs));
  const errorRate = diag.requests ? (diag.errors / diag.requests) * 100 : 0;

  return (
    <section className="panel shrink-0 p-4">
      <header className="mb-3 flex items-center justify-between">
        <h2 className="label-hud neon-text flex items-center gap-1.5">
          <Activity className="size-3" /> Live Diagnostics
        </h2>
        <span
          className={`text-[0.6rem] ${diag.online ? "text-[color:var(--signal)]" : "text-destructive"}`}
        >
          {diag.online ? "LINKED" : "OFFLINE"}
        </span>
      </header>

      <div className="mb-3 flex h-12 items-end gap-[3px]">
        {bars.length === 0 && (
          <p className="text-[0.6rem] text-muted-foreground">Awaiting first request…</p>
        )}
        {bars.map((s, i) => (
          <span
            key={`${s.at}-${i}`}
            title={`${s.totalMs} ms total · ${s.ttfbMs} ms first token`}
            className="flex-1 rounded-sm"
            style={{
              height: `${Math.max(8, (s.totalMs / peak) * 100)}%`,
              background: s.ok ? "var(--neon)" : "var(--destructive)",
              boxShadow: s.ok ? "0 0 6px var(--neon)" : "none",
            }}
          />
        ))}
      </div>

      <ul className="space-y-2.5">
        <Row label="First token (avg)" value={diag.avgTtfb ? `${diag.avgTtfb} ms` : "—"} />
        <Row label="Full reply (avg)" value={diag.avgTotal ? `${diag.avgTotal} ms` : "—"} />
        <Row label="p95 latency" value={diag.p95 ? `${diag.p95} ms` : "—"} />
        <Row
          label="Error rate"
          value={`${errorRate.toFixed(0)}% (${diag.errors}/${diag.requests})`}
          tone={errorRate > 20 ? "bad" : "ok"}
        />
        <Row label="Interface FPS" value={`${diag.fps}`} tone={diag.fps < 42 ? "warn" : "ok"} />
        {typeof diag.cpuPercent === "number" && (
          <Row
            label="App CPU / RAM"
            value={`${diag.cpuPercent}% · ${diag.memoryMb ?? 0} MB`}
            tone={diag.cpuPercent > 50 ? "warn" : "ok"}
          />
        )}
        {typeof diag.gpuActive === "boolean" && (
          <Row
            label="GPU / Workers"
            value={`${diag.gpuActive ? "Active" : "Software"} · ${diag.whisperActive ? "Whisper On" : "Idle"}`}
          />
        )}
        {typeof diag.ollamaRunning === "boolean" && (
          <Row
            label="Ollama Core"
            value={diag.ollamaRunning ? `Online (${diag.ollamaModel || "local"})` : "Offline"}
            tone={diag.ollamaRunning ? "ok" : "warn"}
          />
        )}
        <Row label="Long-term memory" value={`${facts} facts`} />
        <Row label="Scheduled tasks" value={`${pending}`} />
      </ul>

      <div className="mt-3 space-y-1.5 border-t border-border pt-3 text-[0.62rem]">
        <p className="flex items-center gap-1.5 text-muted-foreground">
          {diag.lite ? (
            <>
              <Gauge className="size-3 text-[color:var(--foreground)]" /> Adaptive mode: LITE — visuals throttled to
              protect responsiveness.
            </>
          ) : (
            <>
              <Zap className="size-3 text-[color:var(--neon)]" /> Adaptive mode: FULL — streaming replies, all effects
              on.
            </>
          )}
        </p>
        {!diag.online && (
          <p className="flex items-center gap-1.5 text-destructive">
            <WifiOff className="size-3" /> Network down — commands will queue as errors.
          </p>
        )}
        {errorRate > 20 && diag.requests > 2 && (
          <p className="flex items-center gap-1.5 text-destructive">
            <AlertTriangle className="size-3" /> Elevated failures on the neural link.
          </p>
        )}
        <p className="flex items-center gap-1.5 text-muted-foreground">
          <Brain className="size-3 text-[color:var(--neon)]" /> Context: 3-day recall + persistent facts.
        </p>
      </div>
    </section>
  );
}
