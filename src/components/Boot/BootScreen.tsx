import { useEffect, useState } from "react";

const STAGES = [
  "IGNITING ARC CORE…",
  "SYNCING NEURAL MATRIX…",
  "CALIBRATING VOICE LINK…",
  "SYSTEM ONLINE",
];

const FADE_MS = 520;

export function BootScreen({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (step < STAGES.length - 1) {
      const t = setTimeout(() => setStep((s) => s + 1), step === 0 ? 380 : 340);
      return () => clearTimeout(t);
    }
    const hold = setTimeout(() => setLeaving(true), 320);
    return () => clearTimeout(hold);
  }, [step]);

  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(onDone, FADE_MS);
    return () => clearTimeout(t);
  }, [leaving, onDone]);

  const progress = Math.round(((step + 1) / STAGES.length) * 100);

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-[#040711] transition-opacity ease-out"
      style={{
        opacity: leaving ? 0 : 1,
        transitionDuration: `${FADE_MS}ms`,
        pointerEvents: leaving ? "none" : undefined,
      }}
    >
      <div
        className="flex w-full max-w-sm flex-col items-center px-6 text-center transition-transform ease-out"
        style={{
          transitionDuration: `${FADE_MS}ms`,
          transform: leaving ? "scale(1.04)" : "scale(1)",
        }}
      >
        <div className="relative mb-7 grid size-36 place-items-center">
          <svg
            aria-hidden="true"
            viewBox="0 0 160 160"
            className="size-full animate-[spin_10s_linear_infinite]"
            fill="none"
          >
            <circle
              cx="80"
              cy="80"
              r="72"
              stroke="rgba(34,211,238,0.28)"
              strokeWidth="1.5"
              strokeDasharray="18 10 6 10"
            />
            <circle
              cx="80"
              cy="80"
              r="58"
              stroke="rgba(56,189,248,0.55)"
              strokeWidth="2"
              strokeDasharray="42 18"
            />
          </svg>
          <svg
            aria-hidden="true"
            viewBox="0 0 120 120"
            className="absolute size-24 animate-[spin_6s_linear_infinite_reverse]"
            fill="none"
          >
            <circle
              cx="60"
              cy="60"
              r="46"
              stroke="rgba(251,191,36,0.6)"
              strokeWidth="1.5"
              strokeDasharray="10 12"
            />
          </svg>
          <div
            className="absolute size-11 rounded-full bg-cyan-400/90"
            style={{
              boxShadow: "0 0 36px rgba(34,211,238,0.75), inset 0 0 14px rgba(255,255,255,0.85)",
              animation: "orb-breathe 1.8s ease-in-out infinite",
            }}
          />
        </div>

        <p className="font-display text-2xl font-bold tracking-[0.34em] text-cyan-200">
          J.A.R.V.I.S.
        </p>
        <p className="mt-1 font-mono text-[0.62rem] tracking-[0.26em] text-slate-400 uppercase">
          Indus Forge · AI OS
        </p>

        <div className="mt-6 w-full max-w-[240px]">
          <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-amber-300 transition-[width] duration-300 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="mt-2.5 font-mono text-[0.68rem] tracking-[0.2em] text-cyan-300">
            {STAGES[step]}
          </p>
        </div>
      </div>
    </div>
  );
}
