import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Cpu, Mic, RotateCw } from "lucide-react";

type CheckState = "checking" | "ok" | "error";

type Props = {
  onDone: () => void;
  ollamaUrl?: string;
  ollamaModel?: string;
};

type DesktopOllamaBridge = {
  isDesktop?: boolean;
  ollamaStatus?: (opts?: {
    baseUrl?: string;
    model?: string;
  }) => Promise<{ running?: boolean; installed?: boolean; error?: string }>;
  ollamaStart?: (opts?: {
    baseUrl?: string;
    model?: string;
  }) => Promise<{ ok?: boolean; status?: { running?: boolean }; error?: string }>;
};

const FADE_MS = 520;
const MIN_SPLASH_MS = 3800;

export function BootScreen({ onDone, ollamaUrl, ollamaModel }: Props) {
  const [ollamaState, setOllamaState] = useState<CheckState>("checking");
  const [micState, setMicState] = useState<CheckState>("checking");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const mountedAtRef = useRef<number>(Date.now());
  const doneCalledRef = useRef(false);

  const runChecks = useCallback(async () => {
    setOllamaState("checking");
    setMicState("checking");
    setErrorMessage(null);

    const bridge = (window as unknown as { jarvisDesktop?: DesktopOllamaBridge }).jarvisDesktop;
    const issues: string[] = [];

    // 1. Check Ollama (required on Windows/Electron desktop).
    let ollamaOk = true;
    if (bridge?.isDesktop && bridge.ollamaStatus) {
      try {
        let status = await bridge.ollamaStatus({
          ...(ollamaUrl ? { baseUrl: ollamaUrl } : {}),
          ...(ollamaModel ? { model: ollamaModel } : {}),
        });
        if (!status?.running && status?.installed && bridge.ollamaStart) {
          const started = await bridge.ollamaStart({
            ...(ollamaUrl ? { baseUrl: ollamaUrl } : {}),
            ...(ollamaModel ? { model: ollamaModel } : {}),
          });
          if (started?.ok || started?.status?.running) {
            status = { ...status, running: true };
          }
        }
        ollamaOk = Boolean(status?.running);
      } catch {
        ollamaOk = false;
      }
      if (!ollamaOk) {
        issues.push(
          "Local AI (Ollama) is not running right now. Please start Ollama on your computer and click Retry.",
        );
      }
    }
    setOllamaState(ollamaOk ? "ok" : "error");

    // 2. Check Microphone permission.
    let micOk = false;
    try {
      if (navigator.permissions?.query) {
        const perm = await navigator.permissions
          .query({ name: "microphone" as PermissionName })
          .catch(() => null);
        if (perm?.state === "granted") {
          micOk = true;
        } else if (perm?.state === "denied") {
          micOk = false;
        } else if (navigator.mediaDevices?.getUserMedia) {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          stream.getTracks().forEach((t) => t.stop());
          micOk = true;
        }
      } else if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
        micOk = true;
      }
    } catch {
      micOk = false;
    }

    if (!micOk) {
      issues.push(
        "Microphone access is needed for voice commands. Please allow microphone permission and click Retry.",
      );
    }
    setMicState(micOk ? "ok" : "error");

    if (issues.length > 0) {
      setErrorMessage(issues.join(" "));
      return;
    }

    const elapsed = Date.now() - mountedAtRef.current;
    const waitMs = Math.max(0, MIN_SPLASH_MS - elapsed);
    setTimeout(() => {
      setLeaving(true);
    }, waitMs);
  }, [ollamaModel, ollamaUrl]);

  useEffect(() => {
    void runChecks();
  }, [runChecks, attempt]);

  useEffect(() => {
    if (!leaving || doneCalledRef.current) return;
    const t = setTimeout(() => {
      if (!doneCalledRef.current) {
        doneCalledRef.current = true;
        onDone();
      }
    }, FADE_MS);
    return () => clearTimeout(t);
  }, [leaving, onDone]);

  const hasError = ollamaState === "error" || micState === "error";

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-[#040710] transition-opacity ease-out"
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
          transform: leaving ? "scale(1.03)" : "scale(1)",
        }}
      >
        {/* Minimal metallic + blue Arc-Reactor ring */}
        <div className="relative mb-6 grid size-28 place-items-center">
          <svg
            aria-hidden="true"
            viewBox="0 0 120 120"
            className="size-full animate-[spin_12s_linear_infinite]"
            fill="none"
          >
            <circle
              cx="60"
              cy="60"
              r="54"
              stroke="rgba(148,163,184,0.22)"
              strokeWidth="1"
            />
            <circle
              cx="60"
              cy="60"
              r="46"
              stroke="rgba(56,189,248,0.55)"
              strokeWidth="1.5"
              strokeDasharray="34 22"
            />
          </svg>
          <svg
            aria-hidden="true"
            viewBox="0 0 90 90"
            className="absolute size-20 animate-[spin_8s_linear_infinite_reverse]"
            fill="none"
          >
            <circle
              cx="45"
              cy="45"
              r="36"
              stroke="rgba(203,213,225,0.28)"
              strokeWidth="1"
              strokeDasharray="10 14"
            />
          </svg>
          <div
            className="absolute size-8 rounded-full bg-sky-400/85"
            style={{
              boxShadow: "0 0 28px rgba(56,189,248,0.6), inset 0 0 10px rgba(255,255,255,0.8)",
              animation: "orb-breathe 2.2s ease-in-out infinite",
            }}
          />
        </div>

        <p className="font-display text-2xl font-semibold tracking-[0.34em] text-slate-100">
          J.A.R.V.I.S.
        </p>
        <div className="my-3 h-px w-36 bg-gradient-to-r from-transparent via-sky-400/45 to-transparent" />

        {/* Two refined readiness rows */}
        <div className="mt-2 w-full space-y-2 rounded-xl border border-slate-300/15 bg-slate-900/45 p-3 text-left">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-2 text-slate-300">
              <Cpu className="size-3.5 text-sky-400" />
              Local AI (Ollama)
            </span>
            <span
              className={`font-mono text-[0.65rem] uppercase ${
                ollamaState === "ok"
                  ? "text-sky-300"
                  : ollamaState === "error"
                    ? "text-amber-300"
                    : "text-slate-400"
              }`}
            >
              {ollamaState === "ok" ? (
                <span className="inline-flex items-center gap-1">
                  <Check className="size-3" /> Ready
                </span>
              ) : ollamaState === "error" ? (
                "Offline"
              ) : (
                "Checking…"
              )}
            </span>
          </div>

          <div className="h-px bg-slate-300/10" />

          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-2 text-slate-300">
              <Mic className="size-3.5 text-sky-400" />
              Microphone Access
            </span>
            <span
              className={`font-mono text-[0.65rem] uppercase ${
                micState === "ok"
                  ? "text-sky-300"
                  : micState === "error"
                    ? "text-amber-300"
                    : "text-slate-400"
              }`}
            >
              {micState === "ok" ? (
                <span className="inline-flex items-center gap-1">
                  <Check className="size-3" /> Granted
                </span>
              ) : micState === "error"
                ? "Needed"
                : "Checking…"}
            </span>
          </div>
        </div>

        {hasError && errorMessage && (
          <div className="mt-4 w-full space-y-3 rounded-xl border border-amber-300/30 bg-amber-500/10 p-3.5 text-left">
            <p className="text-xs leading-relaxed text-slate-200">{errorMessage}</p>
            <button
              type="button"
              onClick={() => setAttempt((a) => a + 1)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-400/20 px-3 py-2 text-xs font-medium text-sky-200 transition hover:bg-sky-400/30"
            >
              <RotateCw className="size-3.5" />
              Retry Checks
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
