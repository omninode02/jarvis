import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Cpu, Mic, Radio, Sparkles, Terminal } from "lucide-react";
import { Orb } from "@/components/Orb/Orb";
import type { OrbState } from "@/hooks/useVoice";

type ReactorPalette = {
  id: string;
  label: string;
  hue: number;
  temp: number;
  ringAccent: string;
  swatchClass: string;
};

const DEFAULT_PALETTE: ReactorPalette = {
  id: "cyan",
  label: "Arc Cyan",
  hue: 196,
  temp: -10,
  ringAccent: "#22d3ee",
  swatchClass: "bg-cyan-400",
};

const PALETTES: ReactorPalette[] = [
  DEFAULT_PALETTE,
  {
    id: "gold",
    label: "Stark Gold",
    hue: 56,
    temp: 18,
    ringAccent: "#fbbf24",
    swatchClass: "bg-amber-400",
  },
  {
    id: "ion",
    label: "Ion Violet",
    hue: 262,
    temp: 6,
    ringAccent: "#a78bfa",
    swatchClass: "bg-violet-400",
  },
];

const DEFAULT_ORB_STATE = {
  id: "idle" as OrbState,
  label: "Standby",
  level: 0.08,
  readout: "CORE IDLE // WAKE ARMED",
};

const ORB_STATES: { id: OrbState; label: string; level: number; readout: string }[] = [
  DEFAULT_ORB_STATE,
  { id: "listening", label: "Listening", level: 0.5, readout: "MIC STREAM // VAD ACTIVE" },
  { id: "thinking", label: "Thinking", level: 0.34, readout: "FALLBACK CHAIN // ROUTING" },
  { id: "speaking", label: "Speaking", level: 0.78, readout: "VOICE SYNTH // 24KHZ PCM" },
];

const DEFAULT_SAMPLE = {
  cmd: "Hey Jarvis, start a 25m focus timer",
  route: "Proactive Scheduler · Local + Alert",
  latency: "Instant",
};

const COMMAND_SAMPLES = [
  DEFAULT_SAMPLE,
  {
    cmd: "Search live Cloudflare Workers updates",
    route: "Tavily / Brave Web Grounding",
    latency: "Streamed SSE",
  },
  {
    cmd: "Open Live Voice session",
    route: "/api/live · WebSocket Audio Relay",
    latency: "Full-Duplex",
  },
];

const WAVE_BARS = [0.35, 0.72, 0.52, 0.94, 0.64, 1, 0.78, 0.45, 0.88, 0.6, 0.4, 0.76];

export function ArcReactorHero({ fxPaused }: { fxPaused: boolean }) {
  const [paletteId, setPaletteId] = useState<string>("cyan");
  const [orbState, setOrbState] = useState<OrbState>("listening");
  const [activeCmdIdx, setActiveCmdIdx] = useState(0);

  const palette = PALETTES.find((p) => p.id === paletteId) ?? DEFAULT_PALETTE;
  const stateMeta = ORB_STATES.find((s) => s.id === orbState) ?? DEFAULT_ORB_STATE;
  const sample = COMMAND_SAMPLES[activeCmdIdx] ?? DEFAULT_SAMPLE;

  const isReactive = orbState === "listening" || orbState === "speaking";

  return (
    <div className="hud-panel p-4 sm:p-6">
      {/* Top Telemetry Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-400/15 pb-3 font-mono text-[0.68rem] tracking-widest uppercase">
        <span className="inline-flex items-center gap-2 text-cyan-300">
          <span
            aria-hidden="true"
            className="size-2 rounded-full bg-cyan-400 shadow-[0_0_10px_#22d3ee]"
          />
          {stateMeta.readout}
        </span>
        <span className="text-amber-300/90">ARC-RIG // 01</span>
      </div>

      {/* Concentric Arc Reactor Gimbal + Live Particle Orb */}
      <div className="relative mx-auto my-4 grid h-[300px] w-[300px] max-w-full place-items-center sm:my-5 sm:h-[360px] sm:w-[360px]">
        {/* Cardinal angle markers */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 font-mono text-[0.62rem] tracking-widest text-cyan-300/65"
        >
          000°
        </span>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 font-mono text-[0.62rem] tracking-widest text-amber-300/65"
        >
          090°
        </span>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 font-mono text-[0.62rem] tracking-widest text-cyan-300/65"
        >
          180°
        </span>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 font-mono text-[0.62rem] tracking-widest text-amber-300/65"
        >
          270°
        </span>

        {/* Outer rotating segmented telemetry ring */}
        <svg
          aria-hidden="true"
          viewBox="0 0 400 400"
          className="hud-ring-cw pointer-events-none absolute inset-0 size-full"
        >
          <circle
            cx="200"
            cy="200"
            r="190"
            fill="none"
            stroke="rgba(34, 211, 238, 0.22)"
            strokeWidth="1.5"
            strokeDasharray="18 10 4 10"
          />
          <circle
            cx="200"
            cy="200"
            r="176"
            fill="none"
            stroke={palette.ringAccent}
            strokeOpacity="0.45"
            strokeWidth="2.5"
            strokeDasharray="58 42 14 42"
            strokeLinecap="round"
          />
        </svg>

        {/* Counter-rotating brass/amber power coil ring */}
        <svg
          aria-hidden="true"
          viewBox="0 0 400 400"
          className="hud-ring-ccw pointer-events-none absolute inset-[7%] size-[86%]"
        >
          <circle
            cx="200"
            cy="200"
            r="182"
            fill="none"
            stroke="rgba(251, 191, 36, 0.34)"
            strokeWidth="2"
            strokeDasharray="24 28 8 28"
          />
          <circle
            cx="200"
            cy="200"
            r="164"
            fill="none"
            stroke="rgba(34, 211, 238, 0.2)"
            strokeWidth="1"
            strokeDasharray="2 8"
          />
        </svg>

        {/* Fast inner harmonic collar */}
        <svg
          aria-hidden="true"
          viewBox="0 0 400 400"
          className="hud-ring-fast pointer-events-none absolute inset-[14%] size-[72%]"
        >
          <circle
            cx="200"
            cy="200"
            r="185"
            fill="none"
            stroke={palette.ringAccent}
            strokeOpacity="0.6"
            strokeWidth="2"
            strokeDasharray="36 86"
            strokeLinecap="round"
          />
        </svg>

        {/* Actual Live Particle Orb Component */}
        <div className="relative z-10 grid place-items-center">
          <Orb
            state={orbState}
            hue={palette.hue}
            level={stateMeta.level}
            speed={fxPaused ? 0 : isReactive ? 1.35 : 0.9}
            temp={palette.temp}
            pulse={isReactive ? 1.3 : 1}
            bloom={1.15}
            size={236}
          />
        </div>
      </div>

      {/* Interactive Reactive Waveform Strip */}
      <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-cyan-400/15 bg-slate-950/70 px-3 py-2">
        <div className="flex items-center gap-2 font-mono text-[0.68rem] text-cyan-200">
          {orbState === "speaking" ? (
            <Radio className="size-3.5 text-amber-300" aria-hidden="true" />
          ) : orbState === "thinking" ? (
            <Cpu className="size-3.5 text-cyan-300" aria-hidden="true" />
          ) : (
            <Mic className="size-3.5 text-cyan-300" aria-hidden="true" />
          )}
          <span>SIGNAL</span>
        </div>

        <div
          aria-hidden="true"
          className="flex h-6 flex-1 items-end justify-center gap-1 overflow-hidden px-2"
        >
          {WAVE_BARS.map((height, idx) => (
            <span
              key={idx}
              className="hud-wave-bar w-1.5 rounded-full transition-colors"
              style={
                {
                  height: `${Math.round((isReactive ? height : height * 0.45) * 100)}%`,
                  background: idx % 3 === 0 ? "#fbbf24" : palette.ringAccent,
                  opacity: isReactive ? 0.92 : 0.48,
                  "--wave-dur": `${0.75 + (idx % 4) * 0.22}s`,
                  "--wave-delay": `${idx * 0.08}s`,
                } as React.CSSProperties
              }
            />
          ))}
        </div>

        <span className="font-mono text-[0.66rem] tracking-wider text-slate-300 uppercase">
          {orbState}
        </span>
      </div>

      {/* Controls: State & Reactor Spectrum */}
      <div className="space-y-3 border-t border-cyan-400/15 pt-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[0.66rem] tracking-wider text-slate-300 uppercase">
            Core Mode
          </span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Neural core state">
            {ORB_STATES.map((s) => {
              const active = s.id === orbState;
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setOrbState(s.id)}
                  className={`min-h-[30px] rounded border px-2.5 py-1 font-mono text-[0.68rem] transition ${
                    active
                      ? "border-cyan-400 bg-cyan-400/20 text-cyan-100 shadow-[0_0_16px_-4px_rgba(34,211,238,0.6)]"
                      : "border-white/15 bg-white/[0.03] text-slate-300 hover:border-cyan-400/50 hover:text-white"
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[0.66rem] tracking-wider text-slate-300 uppercase">
            Spectrum
          </span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Reactor color spectrum">
            {PALETTES.map((p) => {
              const active = p.id === paletteId;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPaletteId(p.id)}
                  className={`inline-flex min-h-[30px] items-center gap-1.5 rounded border px-2.5 py-1 font-mono text-[0.68rem] transition ${
                    active
                      ? "border-amber-300/80 bg-amber-400/15 text-amber-100"
                      : "border-white/15 bg-white/[0.03] text-slate-300 hover:border-white/35 hover:text-white"
                  }`}
                >
                  <span aria-hidden="true" className={`size-2 rounded-full ${p.swatchClass}`} />
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Sample Command Routing Strip */}
      <div className="mt-4 rounded-lg border border-white/10 bg-black/45 p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[0.65rem] tracking-wider text-amber-300 uppercase">
            <Terminal className="size-3.5" aria-hidden="true" />
            Command Router Preview
          </span>
          <div className="flex gap-1" role="group" aria-label="Sample prompts">
            {COMMAND_SAMPLES.map((item, idx) => (
              <button
                key={item.cmd}
                type="button"
                aria-pressed={idx === activeCmdIdx}
                onClick={() => setActiveCmdIdx(idx)}
                className={`min-h-[24px] rounded px-2 py-0.5 font-mono text-[0.62rem] transition ${
                  idx === activeCmdIdx
                    ? "bg-cyan-400/25 text-cyan-100"
                    : "bg-white/[0.04] text-slate-400 hover:text-white"
                }`}
              >
                0{idx + 1}
              </button>
            ))}
          </div>
        </div>
        <p className="font-mono text-xs text-slate-100">&gt; &ldquo;{sample.cmd}&rdquo;</p>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[0.7rem]">
          <span className="font-mono text-cyan-300">{sample.route}</span>
          <Link
            to="/app"
            className="inline-flex items-center gap-1 font-mono text-amber-300 transition hover:text-amber-200"
          >
            <Sparkles className="size-3" aria-hidden="true" />
            Execute in Console
            <ArrowUpRight className="size-3" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}
