import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  CheckCircle2,
  Eye,
  FlaskConical,
  Hand,
  Loader2,
  Play,
  Volume2,
  XCircle,
} from "lucide-react";
import { Switch } from "@/components/ui/switch";

type SimTestResult = {
  ok: boolean;
  python?: string;
  modelReady?: boolean;
  cameraAvailable?: boolean | null;
  results?: Array<{ name: string; action: string; passed: boolean }>;
  error?: string;
};

type VirtualGesture = {
  id: string;
  name: string;
  posture: string;
  action: string;
  trigger: string;
  speech: string;
  /** Which fingers are extended: [thumb, index, middle, ring, pinky] */
  fingers: [boolean, boolean, boolean, boolean, boolean];
  pinch?: boolean;
};

const VIRTUAL_GESTURES: VirtualGesture[] = [
  {
    id: "pointer",
    name: "Index Pointer",
    posture: "Index finger extended",
    action: "move_cursor",
    trigger: "Instant continuous tracking",
    speech: "Pointing, cursor active",
    fingers: [false, true, false, false, false],
  },
  {
    id: "click",
    name: "Quick Pinch",
    posture: "Thumb + Index tap (<0.55s)",
    action: "click",
    trigger: "On quick release",
    speech: "Click",
    fingers: [false, false, false, false, false],
    pinch: true,
  },
  {
    id: "close",
    name: "Hold Pinch",
    posture: "Thumb + Index held (~0.85s)",
    action: "close_window",
    trigger: "Hold 0.85s",
    speech: "Pinch held, closing window",
    fingers: [false, false, false, false, false],
    pinch: true,
  },
  {
    id: "drag",
    name: "Index + Pinky (Drag & Move)",
    posture: "Index + Pinky extended",
    action: "drag_start / drag_move / drag_end",
    trigger: "Hold to grab & move app/folder",
    speech: "Grabbing, move to drag",
    fingers: [false, true, false, false, true],
  },
  {
    id: "scroll",
    name: "Two-Finger Scroll",
    posture: "Index + Middle up/down",
    action: "scroll",
    trigger: "Vertical motion",
    speech: "Two fingers, scrolling",
    fingers: [false, true, true, false, false],
  },
  {
    id: "right_click",
    name: "Three-Finger Right Click",
    posture: "Index + Middle + Ring (0.40s)",
    action: "right_click",
    trigger: "Hold 0.40s",
    speech: "Right click",
    fingers: [false, true, true, true, false],
  },
  {
    id: "volume_switch",
    name: "Four-Finger Volume & Switch",
    posture: "4 fingers up/down or swipe L/R",
    action: "volume_up / switch_window_next",
    trigger: "Vertical / Horizontal swipe",
    speech: "Volume up",
    fingers: [false, true, true, true, true],
  },
  {
    id: "shaka",
    name: "Thumb + Pinky (Shaka)",
    posture: "Thumb + Pinky (0.45s)",
    action: "toggle_desktop",
    trigger: "Hold 0.45s",
    speech: "Toggling desktop",
    fingers: [true, false, false, false, true],
  },
  {
    id: "palm",
    name: "Open Palm",
    posture: "All 5 fingers open (0.55s)",
    action: "open_jarvis",
    trigger: "Opens J.A.R.V.I.S. window",
    speech: "Opening Jarvis",
    fingers: [true, true, true, true, true],
  },
  {
    id: "fist",
    name: "Closed Fist",
    posture: "All fingers curled (0.45s)",
    action: "media_play_pause",
    trigger: "Hold 0.45s",
    speech: "Closed fist, play pause",
    fingers: [false, false, false, false, false],
  },
];

function HandPreviewSvg({ gesture }: { gesture: VirtualGesture }) {
  const [thumb, index, middle, ring, pinky] = gesture.fingers;
  const pinch = Boolean(gesture.pinch);
  const activeColor = "#22d3ee";
  const idleColor = "rgba(255,255,255,0.22)";

  return (
    <svg viewBox="0 0 120 120" className="size-24 shrink-0 rounded-xl border border-white/10 bg-black/40 p-2">
      {/* Palm hub */}
      <circle cx="60" cy="84" r="14" fill="rgba(34,211,238,0.12)" stroke="rgba(34,211,238,0.45)" strokeWidth="2" />
      {/* Thumb */}
      <line
        x1="48"
        y1="82"
        x2={pinch ? "44" : thumb ? "22" : "42"}
        y2={pinch ? "48" : thumb ? "62" : "70"}
        stroke={thumb || pinch ? activeColor : idleColor}
        strokeWidth="4"
        strokeLinecap="round"
      />
      {/* Index */}
      <line
        x1="50"
        y1="72"
        x2={pinch ? "44" : "46"}
        y2={pinch ? "48" : index ? "22" : "58"}
        stroke={index || pinch ? activeColor : idleColor}
        strokeWidth="4"
        strokeLinecap="round"
      />
      {/* Middle */}
      <line
        x1="58"
        y1="70"
        x2="58"
        y2={middle ? "16" : "56"}
        stroke={middle ? activeColor : idleColor}
        strokeWidth="4"
        strokeLinecap="round"
      />
      {/* Ring */}
      <line
        x1="66"
        y1="72"
        x2="68"
        y2={ring ? "22" : "58"}
        stroke={ring ? activeColor : idleColor}
        strokeWidth="4"
        strokeLinecap="round"
      />
      {/* Pinky */}
      <line
        x1="73"
        y1="76"
        x2={pinky ? "84" : "76"}
        y2={pinky ? "32" : "62"}
        stroke={pinky ? activeColor : idleColor}
        strokeWidth="4"
        strokeLinecap="round"
      />
      {pinch && <circle cx="44" cy="48" r="5" fill="#34d399" />}
    </svg>
  );
}

type GestureSimulatorTabProps = {
  isDesktop: boolean;
  gestureActive: boolean;
  gesturePermission: string;
  gestureSpeech: boolean;
  onToggleGesture?: (() => void) | undefined;
  onToggleGestureSpeech: (v: boolean) => void;
  onRequestCameraPermission?: (() => void) | undefined;
  lastGestureLabel?: string | null | undefined;
  onCloseDialog: () => void;
};

export function GestureSimulatorTab({
  isDesktop,
  gestureActive,
  gesturePermission,
  gestureSpeech,
  onToggleGesture,
  onToggleGestureSpeech,
  onRequestCameraPermission,
  lastGestureLabel,
  onCloseDialog,
}: GestureSimulatorTabProps) {
  const [simRunning, setSimRunning] = useState(false);
  const [previewOn, setPreviewOn] = useState(false);
  const [simResult, setSimResult] = useState<SimTestResult | null>(null);
  const [selected, setSelected] = useState<VirtualGesture>(VIRTUAL_GESTURES[0]!);
  const [simLog, setSimLog] = useState<string[]>([]);

  const runPythonSelfTest = async () => {
    const bridge = (
      window as unknown as {
        jarvisDesktop?: { testGestureSimulator?: () => Promise<SimTestResult> };
      }
    ).jarvisDesktop;
    if (!bridge?.testGestureSimulator) return;
    setSimRunning(true);
    try {
      const res = await bridge.testGestureSimulator();
      setSimResult(res);
    } finally {
      setSimRunning(false);
    }
  };

  const toggleGesturePreview = async () => {
    const bridge = (
      window as unknown as {
        jarvisDesktop?: { setGesturePreview?: (on: boolean) => Promise<boolean> };
      }
    ).jarvisDesktop;
    if (!bridge?.setGesturePreview) return;
    const next = !previewOn;
    await bridge.setGesturePreview(next);
    setPreviewOn(next);
  };

  const triggerVirtualGesture = (g: VirtualGesture) => {
    setSelected(g);
    const ts = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    setSimLog((prev) => [`[${ts}] ${g.name} -> ${g.action} (${g.posture})`, ...prev].slice(0, 5));
    if (gestureSpeech && typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(g.speech));
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-xl border border-border bg-white/[0.02] p-3.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-medium text-foreground">
              <Hand className="size-4 text-[color:var(--neon)]" />
              Camera Hand Gestures (Python)
            </h3>
            <p className="text-[0.65rem] text-muted-foreground">
              {isDesktop
                ? `Background MediaPipe tracking · Camera permission: ${gesturePermission}`
                : "Desktop app only — switch to J.A.R.V.I.S. for Windows to use live webcam tracking."}
            </p>
          </div>
          {isDesktop && (
            <Switch
              aria-label="Camera hand gestures"
              checked={gestureActive}
              onCheckedChange={() => onToggleGesture?.()}
            />
          )}
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm">Read Out Gestures Aloud</p>
            <p className="text-[0.65rem] text-muted-foreground">
              Speaks detected or simulated hand gestures using TTS.
            </p>
          </div>
          <Switch
            aria-label="Read out gestures aloud"
            checked={gestureSpeech}
            onCheckedChange={onToggleGestureSpeech}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isDesktop && onRequestCameraPermission && (
            <button
              type="button"
              onClick={onRequestCameraPermission}
              className="rounded-lg border border-border bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:border-white/25 hover:text-foreground"
            >
              Ask Camera Permission Again
            </button>
          )}
          {isDesktop && gestureActive && (
            <button
              type="button"
              onClick={() => void toggleGesturePreview()}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                previewOn
                  ? "border-cyan-400/60 bg-cyan-400/20 text-cyan-200"
                  : "border-white/15 bg-white/[0.04] text-muted-foreground hover:text-foreground"
              }`}
            >
              <Eye className="size-3.5" />
              {previewOn ? "Hide Camera Preview" : "Open Camera Preview"}
            </button>
          )}
          <Link
            to="/gestures-guide"
            onClick={onCloseDialog}
            className="rounded-lg border border-cyan-400/35 bg-cyan-400/10 px-3 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-400/20"
          >
            Open Gesture Guide
          </Link>
        </div>

        {lastGestureLabel && (
          <div className="flex items-center justify-between rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 py-1.5 text-xs">
            <span className="text-emerald-200">Live Gesture Detected:</span>
            <span className="font-mono font-semibold text-emerald-300">{lastGestureLabel}</span>
          </div>
        )}
      </div>

      {/* Interactive Virtual Gesture Simulator */}
      <div className="space-y-3 rounded-xl border border-cyan-400/25 bg-black/25 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <FlaskConical className="size-3.5 text-cyan-300" />
              Interactive Gesture Simulator
            </p>
            <p className="text-[0.65rem] text-muted-foreground">
              Click any posture below to simulate its hand skeleton, OS action, and TTS readout.
            </p>
          </div>
          {isDesktop && (
            <button
              type="button"
              onClick={() => void runPythonSelfTest()}
              disabled={simRunning}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[color:var(--neon)] px-3 py-1.5 font-mono text-[0.7rem] font-semibold text-black transition hover:opacity-90 disabled:opacity-60"
            >
              {simRunning && <Loader2 className="size-3 animate-spin" />}
              {simRunning ? "Testing Python…" : "Run Python Self-Test"}
            </button>
          )}
        </div>

        <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3 sm:flex-row sm:items-center">
          <HandPreviewSvg gesture={selected} />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-foreground">{selected.name}</p>
              <span className="rounded border border-cyan-400/35 bg-cyan-400/10 px-2 py-0.5 font-mono text-[0.65rem] text-cyan-200">
                {selected.action}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">Posture: {selected.posture}</p>
            <p className="text-xs text-muted-foreground">Trigger: {selected.trigger}</p>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => triggerVirtualGesture(selected)}
                className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/[0.05] px-2.5 py-1 text-[0.68rem] font-medium text-foreground transition hover:border-cyan-400/50"
              >
                <Play className="size-3 text-cyan-300" /> Simulate Action
              </button>
              <span className="inline-flex items-center gap-1 text-[0.65rem] text-muted-foreground">
                <Volume2 className="size-3" /> &ldquo;{selected.speech}&rdquo;
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {VIRTUAL_GESTURES.map((g) => {
            const active = g.id === selected.id;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => triggerVirtualGesture(g)}
                className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-[0.7rem] transition ${
                  active
                    ? "border-cyan-400/60 bg-cyan-400/15 text-foreground"
                    : "border-white/10 bg-white/[0.02] text-muted-foreground hover:border-white/25 hover:text-foreground"
                }`}
              >
                <span className="font-medium">{g.name}</span>
                <span className="font-mono text-[0.62rem] opacity-80">{g.action.split(" ")[0]}</span>
              </button>
            );
          })}
        </div>

        {simLog.length > 0 && (
          <div className="space-y-1 rounded-lg border border-white/10 bg-black/40 p-2 font-mono text-[0.64rem] text-emerald-300">
            {simLog.map((entry, idx) => (
              <div key={`${idx}-${entry}`} className="truncate">
                {entry}
              </div>
            ))}
          </div>
        )}

        {simResult && (
          <div className="space-y-2 border-t border-white/10 pt-2.5 text-[0.68rem]">
            {simResult.error ? (
              <div className="flex items-center gap-1.5 text-destructive">
                <XCircle className="size-3.5 shrink-0" />
                <span>{simResult.error}</span>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
                  <span className="flex items-center gap-1">
                    {simResult.ok ? (
                      <CheckCircle2 className="size-3.5 text-emerald-400" />
                    ) : (
                      <XCircle className="size-3.5 text-amber-400" />
                    )}
                    Python {simResult.python ?? "OK"}
                  </span>
                  <span>
                    Model:{" "}
                    <strong className={simResult.modelReady ? "text-emerald-300" : "text-destructive"}>
                      {simResult.modelReady ? "Ready" : "Missing"}
                    </strong>
                  </span>
                  <span>
                    Webcam:{" "}
                    <strong
                      className={
                        simResult.cameraAvailable === false ? "text-amber-300" : "text-emerald-300"
                      }
                    >
                      {simResult.cameraAvailable === false ? "Not Found" : "Available"}
                    </strong>
                  </span>
                </div>
                {simResult.results && (
                  <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                    {simResult.results.map((r) => (
                      <li
                        key={r.name}
                        className="flex items-center justify-between rounded border border-white/10 bg-white/[0.02] px-2 py-1"
                      >
                        <span className="truncate text-foreground/90">{r.name}</span>
                        {r.passed ? (
                          <CheckCircle2 className="size-3 shrink-0 text-emerald-400" />
                        ) : (
                          <XCircle className="size-3 shrink-0 text-destructive" />
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
