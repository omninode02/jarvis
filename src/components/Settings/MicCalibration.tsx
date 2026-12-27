import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff, Check, AlertTriangle, Sparkles, Volume2 } from "lucide-react";
import { SoundTriggerEngine, type SoundTriggerKind } from "@/services/sound-triggers";

const BARS = 24;
const SPEECH_LEVEL = 0.12;

type Props = {
  sensitivity?: number;
  onSensitivityChange?: (v: number) => void;
  deviceId?: string;
  onDeviceChange?: (id: string) => void;
};

/** Self-contained mic meter, device selector, push-to-talk & snap/whistle calibration test. */
export function MicCalibration({
  sensitivity = 0.6,
  onSensitivityChange,
  deviceId = "",
  onDeviceChange,
}: Props) {
  const [active, setActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const [peak, setPeak] = useState(0);
  const [holding, setHolding] = useState(false);
  const [detected, setDetected] = useState(false);
  const [holdMs, setHoldMs] = useState(0);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [testingKind, setTestingKind] = useState<SoundTriggerKind | null>(null);
  const [testResult, setTestResult] = useState<{
    kind: SoundTriggerKind;
    ok: boolean;
    message: string;
  } | null>(null);

  const stream = useRef<MediaStream | null>(null);
  const ctx = useRef<AudioContext | null>(null);
  const raf = useRef<number | null>(null);
  const holdStart = useRef<number | null>(null);
  const holdingRef = useRef(false);
  const testingKindRef = useRef<SoundTriggerKind | null>(null);
  const sensRef = useRef(sensitivity);
  sensRef.current = sensitivity;

  const stop = useCallback(() => {
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    ctx.current?.close().catch(() => {});
    ctx.current = null;
    holdStart.current = null;
    holdingRef.current = false;
    testingKindRef.current = null;
    setActive(false);
    setHolding(false);
    setTestingKind(null);
    setLevel(0);
  }, []);

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) return;
    const refresh = () => {
      void navigator.mediaDevices
        .enumerateDevices()
        .then((list) => setDevices(list.filter((d) => d.kind === "audioinput")))
        .catch(() => {});
    };
    refresh();
    navigator.mediaDevices.addEventListener?.("devicechange", refresh);
    return () => navigator.mediaDevices.removeEventListener?.("devicechange", refresh);
  }, []);

  useEffect(() => stop, [stop]);

  const start = useCallback(async () => {
    setError(null);
    setPeak(0);
    setDetected(false);
    setHoldMs(0);
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: {
          ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: true,
        },
      });
      stream.current = s;
      const list = await navigator.mediaDevices.enumerateDevices().catch(() => []);
      setDevices(list.filter((d) => d.kind === "audioinput"));
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audio: AudioContext = new Ctx();
      ctx.current = audio;
      const analyser = audio.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.25;
      audio.createMediaStreamSource(s).connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const timeBuf = new Float32Array(analyser.fftSize);
      const freqBuf = new Uint8Array(analyser.frequencyBinCount);
      const engine = new SoundTriggerEngine();
      let lastDspAt = 0;

      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i]! - 128) / 128;
          sum += v * v;
        }
        const rms = Math.min(1, Math.sqrt(sum / data.length) * 6);
        setLevel((p) => p * 0.6 + rms * 0.4);
        setPeak((p) => Math.max(p, rms));
        if (holdingRef.current) {
          if (rms > SPEECH_LEVEL) setDetected(true);
          if (holdStart.current) setHoldMs(Date.now() - holdStart.current);
        }

        const now = Date.now();
        if (testingKindRef.current && now - lastDspAt >= 50) {
          lastDspAt = now;
          analyser.getFloatTimeDomainData(timeBuf);
          analyser.getByteFrequencyData(freqBuf);
          const hit = engine.evaluateFrame(
            timeBuf,
            freqBuf,
            audio.sampleRate,
            analyser.fftSize,
            {
              snapEnabled: testingKindRef.current === "snap",
              whistleEnabled: testingKindRef.current === "whistle",
              sensitivity: sensRef.current,
              cooldownMs: 700,
            },
            now,
          );
          if (hit) {
            const confPct = Math.round(hit.confidence * 100);
            const detail =
              hit.kind === "whistle" && hit.frequencyHz
                ? `Mouth whistle detected at ${hit.frequencyHz} Hz (${confPct}% confidence).`
                : `Finger snap detected (${confPct}% confidence).`;
            setTestResult({ kind: hit.kind, ok: true, message: detail });
            testingKindRef.current = null;
            setTestingKind(null);
          }
        }
        raf.current = requestAnimationFrame(tick);
      };
      setActive(true);
      tick();
    } catch {
      setError("Microphone access blocked or device unavailable. Allow mic permission and retry.");
      stop();
    }
  }, [deviceId, stop]);

  const startSoundTest = async (kind: SoundTriggerKind) => {
    setTestResult(null);
    testingKindRef.current = kind;
    setTestingKind(kind);
    if (!active) {
      await start();
    }
  };

  const beginHold = () => {
    if (!active) return;
    holdingRef.current = true;
    holdStart.current = Date.now();
    setDetected(false);
    setHoldMs(0);
    setHolding(true);
  };
  const endHold = () => {
    holdingRef.current = false;
    setHolding(false);
  };

  const quality =
    peak > 0.55 ? "Strong" : peak > 0.28 ? "Good" : peak > 0.12 ? "Low — speak louder or move closer" : "No signal yet";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
        <div>
          <p className="text-sm">Microphone Test</p>
          <p className="text-[0.65rem] text-muted-foreground">
            Start the test, speak normally and watch the level meter.
          </p>
        </div>
        <button
          onClick={active ? stop : start}
          className="flex items-center gap-1.5 rounded-lg border border-[color:var(--neon)]/50 px-3 py-1.5 text-xs text-[color:var(--neon)]"
        >
          {active ? <MicOff className="size-3" /> : <Mic className="size-3" />}
          {active ? "Stop" : "Start"}
        </button>
      </div>

      {error && (
        <p className="flex items-start gap-2 rounded-xl border border-destructive/50 p-3 text-[0.7rem] text-destructive">
          <AlertTriangle className="mt-0.5 size-3 shrink-0" />
          {error}
        </p>
      )}

      <div className="space-y-2 rounded-xl border border-border p-3">
        <div className="flex items-end gap-[3px] h-14">
          {Array.from({ length: BARS }).map((_, i) => {
            const on = level * BARS > i;
            return (
              <span
                key={i}
                className="flex-1 rounded-sm transition-[height,opacity] duration-75"
                style={{
                  height: `${on ? 18 + (i / BARS) * 82 : 8}%`,
                  background: on ? "var(--neon)" : "color-mix(in oklab, var(--foreground) 14%, transparent)",
                  boxShadow: on ? "0 0 8px var(--neon)" : "none",
                }}
              />
            );
          })}
        </div>
        <div className="flex justify-between text-[0.62rem] text-muted-foreground">
          <span>Input {Math.round(level * 100)}%</span>
          <span>Peak {Math.round(peak * 100)}% · {quality}</span>
        </div>
      </div>

      {devices.length > 0 && onDeviceChange && (
        <label className="block space-y-1">
          <span className="text-[0.65rem] text-muted-foreground">Microphone Input Device</span>
          <select
            value={deviceId}
            onChange={(e) => {
              onDeviceChange(e.target.value);
              if (active) stop();
            }}
            className="h-9 w-full rounded-xl border border-input bg-white/[0.04] px-3 text-xs text-foreground outline-none"
          >
            <option value="">System Default Microphone</option>
            {devices.map((d, idx) => (
              <option key={d.deviceId || idx} value={d.deviceId}>
                {d.label || `Microphone ${idx + 1}`}
              </option>
            ))}
          </select>
        </label>
      )}

      {onSensitivityChange && (
        <label className="block space-y-1.5 rounded-xl border border-border p-3">
          <div className="flex items-center justify-between text-xs">
            <span>Sound Trigger Sensitivity</span>
            <span className="font-mono text-[color:var(--neon)]">
              {Math.round(sensitivity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.2}
            max={0.95}
            step={0.05}
            value={sensitivity}
            onChange={(e) => onSensitivityChange(Number(e.target.value))}
            className="w-full accent-[color:var(--neon)]"
          />
          <p className="text-[0.62rem] text-muted-foreground">
            Lower if ordinary speech triggers accidentally; raise if quiet snaps or whistles are
            missed.
          </p>
        </label>
      )}

      <div className="space-y-3 rounded-xl border border-border p-3">
        <div>
          <p className="text-sm">Calibrate Snap &amp; Whistle (In-Memory Only)</p>
          <p className="text-[0.65rem] text-muted-foreground">
            Test each sound separately before enabling. Audio is processed locally in memory and
            never saved.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void startSoundTest("snap")}
            className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-medium transition ${
              testingKind === "snap"
                ? "border-[color:var(--neon)] bg-[color:var(--neon)]/15 text-[color:var(--neon)]"
                : "border-border hover:border-[color:var(--neon)]/50"
            }`}
          >
            <Sparkles className="size-3.5" />
            {testingKind === "snap" ? "Snap Now..." : "Test Finger Snap"}
          </button>
          <button
            type="button"
            onClick={() => void startSoundTest("whistle")}
            className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-medium transition ${
              testingKind === "whistle"
                ? "border-cyan-400 bg-cyan-400/15 text-cyan-200"
                : "border-border hover:border-cyan-400/50"
            }`}
          >
            <Volume2 className="size-3.5" />
            {testingKind === "whistle" ? "Whistle Now..." : "Test Mouth Whistle"}
          </button>
        </div>
        {testResult && (
          <p className="flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-400/10 px-2.5 py-2 text-[0.7rem] text-emerald-200">
            <Check className="size-3.5 shrink-0" />
            <span>{testResult.message}</span>
          </p>
        )}
      </div>

      <div className="space-y-3 rounded-xl border border-border p-3">
        <div>
          <p className="text-sm">Push-to-talk check</p>
          <p className="text-[0.65rem] text-muted-foreground">
            Hold the button below and say something — it confirms hold detection and voice pickup.
          </p>
        </div>
        <button
          disabled={!active}
          onPointerDown={beginHold}
          onPointerUp={endHold}
          onPointerLeave={endHold}
          onPointerCancel={endHold}
          className={`w-full rounded-xl border py-3 font-display text-xs tracking-[0.2em] transition disabled:opacity-40 ${
            holding ? "border-[color:var(--neon)]/80 bg-[color:var(--neon)]/10" : "border-border"
          }`}
        >
          {holding ? "LISTENING — RELEASE TO FINISH" : "HOLD TO TEST"}
        </button>
        <p className="flex items-center gap-1.5 text-[0.68rem]">
          {detected ? (
            <>
              <Check className="size-3 text-[color:var(--neon)]" />
              <span>
                Voice detected while holding ({(holdMs / 1000).toFixed(1)}s) — push-to-talk is working.
              </span>
            </>
          ) : (
            <span className="text-muted-foreground">
              {active ? "Waiting for a hold with audible speech…" : "Start the test first."}
            </span>
          )}
        </p>
      </div>
    </div>
  );
}
