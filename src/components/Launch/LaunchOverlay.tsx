import { useEffect, useRef, useState } from "react";
import { Globe, ArrowUpRight, CheckCircle2, ShieldAlert, Radar } from "lucide-react";

export type LaunchTarget = {
  label: string;
  url: string;
  id: number;
  /** true = new tab opened, false = pop-up blocked (same-tab fallback used). */
  ok?: boolean;
};

type Stage = 0 | 1 | 2;

const STAGES: { title: string; hint: string; pct: number }[] = [
  { title: "RESOLVING TARGET", hint: "Locating secure endpoint", pct: 34 },
  { title: "ESTABLISHING LINK", hint: "Negotiating handshake", pct: 76 },
  { title: "PORTAL OPEN", hint: "Channel live", pct: 100 },
];

/** Cinematic warp overlay with staged progress and link success/failure status. */
export function LaunchOverlay({ target, onDone }: { target: LaunchTarget | null; onDone: () => void }) {
  const [stage, setStage] = useState<Stage>(0);
  const [progress, setProgress] = useState(0);
  const raf = useRef<number | null>(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  const id = target?.id ?? 0;

  useEffect(() => {
    if (!id) return;
    setStage(0);
    setProgress(0);
    const timers = [
      setTimeout(() => setStage(1), 320),
      setTimeout(() => setStage(2), 820),
      setTimeout(() => doneRef.current(), 1700),
    ];
    return () => timers.forEach(clearTimeout);
  }, [id]);

  // Smoothly ease the bar toward the current stage target instead of snapping.
  useEffect(() => {
    if (!id) return;
    const goal = STAGES[stage]!.pct;
    const step = () => {
      setProgress((p) => (Math.abs(goal - p) < 0.6 ? goal : p + (goal - p) * 0.22));
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [stage, id]);

  if (!target) return null;

  const host = target.url.replace(/^https?:\/\//, "").split("/")[0];
  const blocked = target.ok === false;
  const done = stage === 2;
  const failed = done && blocked;
  const tone = failed ? "var(--destructive)" : done ? "var(--success)" : "var(--neon)";

  const step = STAGES[stage]!;
  const title = failed ? "POP-UP BLOCKED" : step.title;
  const hint = failed ? "Allow pop-ups, then retry the command" : step.hint;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-50 grid place-items-center"
      style={{ animation: "launch-veil 1.5s ease-out forwards" }}
      role="status"
      aria-live="polite"
    >
      <div
        className="absolute inset-0 transition-[background] duration-500"
        style={{
          background: `radial-gradient(circle at 50% 50%, color-mix(in oklab, ${tone} 18%, transparent), transparent 62%)`,
          backdropFilter: "blur(3px)",
        }}
      />

      {/* warp rings */}
      {[0, 1, 2, 3].map((i) => (
        <span
          key={i}
          className="absolute rounded-full border"
          style={{
            width: 220,
            height: 220,
            borderColor: `color-mix(in oklab, ${tone} 55%, transparent)`,
            animation: `launch-warp 1.35s cubic-bezier(0.16, 1, 0.3, 1) ${i * 0.16}s forwards`,
            boxShadow: `0 0 30px color-mix(in oklab, ${tone} 45%, transparent)`,
          }}
        />
      ))}

      {/* horizon beam */}
      <span
        className="absolute h-px w-full"
        style={{
          background: `linear-gradient(90deg, transparent, ${tone}, transparent)`,
          animation: "launch-beam 1.1s ease-out forwards",
        }}
      />

      <div
        className="panel relative min-w-[19rem] px-5 py-3.5"
        style={{ animation: "launch-card 700ms cubic-bezier(0.16, 1, 0.3, 1) forwards" }}
      >
        <div className="flex items-center gap-3">
          <span
            className="grid size-10 place-items-center rounded-xl border transition-colors duration-300"
            style={{ borderColor: `color-mix(in oklab, ${tone} 50%, transparent)`, boxShadow: `0 0 22px color-mix(in oklab, ${tone} 35%, transparent)` }}
          >
            {failed ? (
              <ShieldAlert className="size-5" style={{ color: tone }} />
            ) : done ? (
              <CheckCircle2 className="size-5" style={{ color: tone }} />
            ) : stage === 0 ? (
              <Radar className="size-5 animate-[spin_2s_linear_infinite]" style={{ color: tone }} />
            ) : (
              <Globe className="size-5 animate-[spin_2.4s_linear_infinite]" style={{ color: tone }} />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-display text-sm tracking-[0.22em]" style={{ color: tone }}>
              {title}
            </p>
            <p className="truncate text-[0.62rem] tracking-[0.16em] text-muted-foreground uppercase">
              {target.label} · {host}
            </p>
          </div>
          <ArrowUpRight className="size-4 shrink-0" style={{ color: tone }} />
        </div>

        {/* staged progress */}
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-[color:var(--secondary)]">
          <span
            className="block h-full rounded-full"
            style={{
              width: `${failed ? 100 : progress}%`,
              background: `linear-gradient(90deg, color-mix(in oklab, ${tone} 45%, transparent), ${tone})`,
            }}
          />
        </div>
        <div className="mt-1.5 flex items-center justify-between text-[0.55rem] tracking-[0.16em] text-muted-foreground uppercase">
          <span>{hint}</span>
          <span style={{ color: tone }}>{failed ? "RETRY" : `${Math.round(progress)}%`}</span>
        </div>

        {/* stage markers */}
        <div className="mt-2 flex items-center justify-center gap-1.5">
          {STAGES.map((_, i) => (
            <span
              key={i}
              className="h-1 rounded-full transition-all duration-300"
              style={{
                width: i === stage ? 18 : 8,
                background: i <= stage ? tone : "var(--secondary)",
                opacity: i <= stage ? 1 : 0.6,
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
