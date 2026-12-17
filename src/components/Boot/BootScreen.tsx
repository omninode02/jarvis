import { useEffect, useState } from "react";
import { Mic, Cpu } from "lucide-react";

type MicState = "checking" | "ready" | "standby" | "blocked";

function useVoiceReadiness() {
  const [mic, setMic] = useState<MicState>("checking");
  const [ai, setAi] = useState<"checking" | "ready" | "offline">("checking");

  useEffect(() => {
    let alive = true;
    const w = window as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
    const srSupported = Boolean(
      w.SpeechRecognition ||
      w.webkitSpeechRecognition ||
      (Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== "undefined"),
    );

    const syncMic = (state: PermissionState) => {
      if (!alive) return;
      setMic(state === "granted" ? "ready" : state === "denied" ? "blocked" : "standby");
    };

    if (!srSupported) {
      setMic("blocked");
    } else if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "microphone" as PermissionName })
        .then((status) => {
          syncMic(status.state);
          status.onchange = () => syncMic(status.state);
        })
        .catch(() => setMic("standby"));
    } else {
      setMic("standby");
    }

    const syncAi = () => {
      if (!alive) return;
      setAi(navigator.onLine && "speechSynthesis" in window ? "ready" : "offline");
    };
    syncAi();
    window.addEventListener("online", syncAi);
    window.addEventListener("offline", syncAi);
    return () => {
      alive = false;
      window.removeEventListener("online", syncAi);
      window.removeEventListener("offline", syncAi);
    };
  }, []);

  return { mic, ai };
}

function ReadinessChip({ state, labels }: { state: string; labels: Record<string, string> }) {
  const good = state === "ready";
  const bad = state === "blocked" || state === "offline";
  return (
    <span
      className={`rounded border px-1.5 py-0.5 text-[0.6rem] tracking-widest ${
        good
          ? "border-[color:var(--signal)]/50 text-[color:var(--signal)]"
          : bad
            ? "border-destructive/50 text-destructive"
            : "border-border text-muted-foreground"
      }`}
    >
      {labels[state] ?? state.toUpperCase()}
    </span>
  );
}

const LINES = [
  "INITIALIZING NEURAL CORE…",
  "MOUNTING MEMORY BANKS…",
  "LINKING LOCAL TELEMETRY…",
  "CALIBRATING VOICE ENGINE…",
  "SYSTEM ONLINE",
];

const FADE_MS = 700;

export function BootScreen({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const { mic, ai } = useVoiceReadiness();

  useEffect(() => {
    if (step < LINES.length) {
      const t = setTimeout(() => setStep((s) => s + 1), step === 0 ? 450 : 360);
      return () => clearTimeout(t);
    }
    // Hold on "SYSTEM ONLINE", then fade the veil out before unmounting so the
    // hand-off to the console is one continuous cross-fade (no snap / flash).
    const hold = setTimeout(() => setLeaving(true), 420);
    return () => clearTimeout(hold);
  }, [step]);

  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(onDone, FADE_MS);
    return () => clearTimeout(t);
  }, [leaving, onDone]);

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-[oklch(0.09_0.02_255)] transition-opacity ease-out"
      style={{
        opacity: leaving ? 0 : 1,
        transitionDuration: `${FADE_MS}ms`,
        pointerEvents: leaving ? "none" : undefined,
      }}
    >
      <div
        className="w-full max-w-md px-8 text-center transition-transform ease-out"
        style={{
          transitionDuration: `${FADE_MS}ms`,
          transform: leaving ? "scale(1.04)" : "scale(1)",
        }}
      >
        <div
          className="mx-auto mb-8 size-24 rounded-full"
          style={{
            background: "var(--gradient-orb)",
            boxShadow: "0 0 80px oklch(0.75 0.17 205 / 0.7)",
            animation: "orb-breathe 2.2s ease-in-out infinite",
          }}
        />
        <p className="font-display text-2xl tracking-[0.3em] neon-text">J.A.R.V.I.S.</p>
        <p className="mt-1 flex flex-wrap items-center justify-center gap-x-2 text-[0.6rem] tracking-[0.25em] text-muted-foreground uppercase">
          <span className="brand-mark text-[0.66rem]">Indus Forge</span>
          <span>// Roshan</span>
        </p>
        <ul className="mt-8 space-y-1.5 text-left font-mono text-xs">
          {LINES.slice(0, step).map((l) => (
            <li
              key={l}
              className="text-[color:var(--neon)]"
              style={{ animation: "flicker-in 460ms ease-out" }}
            >
              &gt; {l}
            </li>
          ))}
        </ul>
        <div className="mt-6 flex items-center justify-between rounded-lg border border-border/60 bg-background/40 px-3 py-2 font-mono text-xs">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <Mic className="size-3.5" /> Microphone
          </span>
          <ReadinessChip
            state={mic}
            labels={{
              checking: "CHECKING…",
              ready: "READY",
              standby: "STANDBY",
              blocked: "BLOCKED",
            }}
          />
        </div>
        <div className="mt-2 flex items-center justify-between rounded-lg border border-border/60 bg-background/40 px-3 py-2 font-mono text-xs">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <Cpu className="size-3.5" /> AI Core
          </span>
          <ReadinessChip
            state={ai}
            labels={{ checking: "CHECKING…", ready: "READY", offline: "OFFLINE" }}
          />
        </div>
      </div>
    </div>
  );
}
