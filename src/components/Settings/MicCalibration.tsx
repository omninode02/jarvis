import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff, Check, AlertTriangle, Sparkles, Volume2 } from "lucide-react";
import {
  SoundTriggerEngine,
  computeTimeStats,
  computeSpectralFeatures,
  type SnapFingerprint,
  type SoundTriggerKind,
} from "@/services/sound-triggers";

const BARS = 24;
const SPEECH_LEVEL = 0.12;

type Props = {
  sensitivity?: number;
  onSensitivityChange?: (v: number) => void;
  deviceId?: string;
  onDeviceChange?: (id: string) => void;
  snapProfile?: SnapFingerprint | null;
  onSnapProfileChange?: (profile: SnapFingerprint | null) => void;
};

/** Self-contained mic meter, device selector, push-to-talk & snap/whistle calibration test. */
export function MicCalibration({
  sensitivity = 0.6,
  onSensitivityChange,
  deviceId = "",
  onDeviceChange,
  snapProfile = null,
  onSnapProfileChange,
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
  const [capturing, setCapturing] = useState(false);
  const [calibratingSnap, setCalibratingSnap] = useState(false);
  const [captureReport, setCaptureReport] = useState<{
    snapDetected: boolean;
    whistleDetected: boolean;
    whistleHz?: number | undefined;
    maxPeak: number;
  } | null>(null);
  const [testResult, setTestResult] = useState<{
    kind: SoundTriggerKind;
    ok: boolean;
    message: string;
  } | null>(null);

  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const captureWaveRef = useRef<number[]>([]);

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

  /** Records a 3-second in-memory sample, renders the waveform, and reports snap/whistle detections. */
  const runThreeSecondCapture = async () => {
    setError(null);
    setCaptureReport(null);
    setCapturing(true);
    captureWaveRef.current = [];
    let localStream: MediaStream | null = null;
    let localCtx: AudioContext | null = null;
    let intervalId: ReturnType<typeof setInterval> | null = null;

    try {
      localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: true,
        },
      });
      const Ctx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      localCtx = new Ctx();
      const analyser = localCtx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.2;
      localCtx.createMediaStreamSource(localStream).connect(analyser);

      const timeBuf = new Float32Array(analyser.fftSize);
      const freqBuf = new Uint8Array(analyser.frequencyBinCount);
      const engine = new SoundTriggerEngine();
      let snapDetected = false;
      let whistleDetected = false;
      let whistleHz: number | undefined;
      let maxPeak = 0;

      const drawWave = (samples: number[]) => {
        const canvas = waveCanvasRef.current;
        const g = canvas?.getContext("2d");
        if (!canvas || !g) return;
        const w = canvas.width;
        const h = canvas.height;
        g.clearRect(0, 0, w, h);
        g.fillStyle = "rgba(34, 211, 238, 0.85)";
        const barW = Math.max(2, w / Math.max(1, samples.length));
        for (let i = 0; i < samples.length; i++) {
          const amp = Math.min(1, samples[i] ?? 0);
          const barH = Math.max(2, amp * (h - 6));
          g.fillRect(i * barW, (h - barH) / 2, Math.max(1.5, barW - 1), barH);
        }
      };

      await new Promise<void>((resolve) => {
        const startedAt = Date.now();
        intervalId = setInterval(() => {
          if (!localCtx) return;
          analyser.getFloatTimeDomainData(timeBuf);
          analyser.getByteFrequencyData(freqBuf);

          let peak = 0;
          for (let i = 0; i < timeBuf.length; i++) {
            const a = Math.abs(timeBuf[i] ?? 0);
            if (a > peak) peak = a;
          }
          if (peak > maxPeak) maxPeak = peak;
          captureWaveRef.current.push(Math.min(1, peak * 2.2));
          drawWave(captureWaveRef.current);

          const hit = engine.evaluateFrame(timeBuf, freqBuf, localCtx.sampleRate, analyser.fftSize, {
            snapEnabled: true,
            whistleEnabled: true,
            sensitivity: sensRef.current,
            cooldownMs: 650,
          });
          if (hit?.kind === "snap") snapDetected = true;
          if (hit?.kind === "whistle") {
            whistleDetected = true;
            if (hit.frequencyHz) whistleHz = hit.frequencyHz;
          }
          if (Date.now() - startedAt >= 3000) {
            resolve();
          }
        }, 45);
      });

      setCaptureReport({ snapDetected, whistleDetected, whistleHz, maxPeak });
    } catch {
      setError("Could not capture 3-second mic test. Check microphone permission.");
    } finally {
      if (intervalId) clearInterval(intervalId);
      localStream?.getTracks().forEach((t) => t.stop());
      void localCtx?.close().catch(() => {});
      setCapturing(false);
    }
  };

  /** Captures a 2.5s window to learn the user's personal snap peak, high-band ratio & ZCR. */
  const calibrateMySnap = async () => {
    if (!onSnapProfileChange) return;
    setError(null);
    setCalibratingSnap(true);
    let localStream: MediaStream | null = null;
    let localCtx: AudioContext | null = null;
    let intervalId: ReturnType<typeof setInterval> | null = null;

    try {
      localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      const Ctx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      localCtx = new Ctx();
      const analyser = localCtx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.15;
      localCtx.createMediaStreamSource(localStream).connect(analyser);

      const timeBuf = new Float32Array(analyser.fftSize);
      const freqBuf = new Uint8Array(analyser.frequencyBinCount);
      let bestPeak = 0;
      let bestHighBand = 0.52;
      let bestZcr = 0.12;

      await new Promise<void>((resolve) => {
        const startedAt = Date.now();
        intervalId = setInterval(() => {
          if (!localCtx) return;
          analyser.getFloatTimeDomainData(timeBuf);
          analyser.getByteFrequencyData(freqBuf);
          const { rms, peak, zcr } = computeTimeStats(timeBuf);
          const { highBandRatio } = computeSpectralFeatures(
            freqBuf,
            localCtx.sampleRate,
            analyser.fftSize,
          );
          const crest = peak / Math.max(0.002, rms);
          if (peak > bestPeak && crest >= 2.8 && highBandRatio >= 0.4) {
            bestPeak = peak;
            bestHighBand = highBandRatio;
            bestZcr = zcr;
          }
          if (Date.now() - startedAt >= 2500) resolve();
        }, 40);
      });

      if (bestPeak < 0.08) {
        setError("No clear finger snap heard during calibration. Try snapping closer to the mic.");
      } else {
        onSnapProfileChange({
          peakMin: Math.max(0.09, Number((bestPeak * 0.7).toFixed(3))),
          highBandMin: Math.max(0.42, Number((bestHighBand * 0.82).toFixed(3))),
          zcrMin: Math.max(0.1, Number((bestZcr * 0.75).toFixed(3))),
          calibratedAt: Date.now(),
        });
      }
    } catch {
      setError("Could not access microphone for snap calibration.");
    } finally {
      if (intervalId) clearInterval(intervalId);
      localStream?.getTracks().forEach((t) => t.stop());
      void localCtx?.close().catch(() => {});
      setCalibratingSnap(false);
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
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-sm">3-Second Waveform &amp; Trigger Scan</p>
            <p className="text-[0.65rem] text-muted-foreground">
              Records 3 seconds in memory, draws the waveform, and checks for a snap-like spike or
              whistle-like tone.
            </p>
          </div>
          <button
            type="button"
            disabled={capturing}
            onClick={() => void runThreeSecondCapture()}
            className="shrink-0 rounded-lg border border-cyan-400/50 bg-cyan-400/10 px-3 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-400/20 disabled:opacity-50"
          >
            {capturing ? "Recording (3s)..." : "Record 3s Test"}
          </button>
        </div>
        <canvas
          ref={waveCanvasRef}
          width={420}
          height={56}
          className="h-14 w-full rounded-lg border border-white/10 bg-black/40"
        />
        {captureReport && (
          <div className="flex flex-wrap gap-2 text-[0.7rem]">
            <span
              className={`rounded-md border px-2 py-1 ${
                captureReport.snapDetected
                  ? "border-emerald-400/50 bg-emerald-400/10 text-emerald-200"
                  : "border-white/10 bg-white/[0.03] text-muted-foreground"
              }`}
            >
              Snap-like spike: {captureReport.snapDetected ? "Detected" : "Not detected"}
            </span>
            <span
              className={`rounded-md border px-2 py-1 ${
                captureReport.whistleDetected
                  ? "border-cyan-400/50 bg-cyan-400/10 text-cyan-200"
                  : "border-white/10 bg-white/[0.03] text-muted-foreground"
              }`}
            >
              Whistle-like tone:{" "}
              {captureReport.whistleDetected
                ? `Detected (${captureReport.whistleHz ?? ""} Hz)`
                : "Not detected"}
            </span>
          </div>
        )}
      </div>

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

        {onSnapProfileChange && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
            <div className="text-[0.65rem] text-muted-foreground">
              {snapProfile
                ? `Personal snap calibrated (min peak ${Math.round(snapProfile.peakMin * 100)}%, high-band ${Math.round(snapProfile.highBandMin * 100)}%)`
                : "Optional: calibrate to your own snap for your microphone."}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={calibratingSnap}
                onClick={() => void calibrateMySnap()}
                className="rounded-lg border border-[color:var(--neon)]/50 bg-[color:var(--neon)]/10 px-2.5 py-1 text-[0.68rem] font-medium text-[color:var(--neon)] transition hover:bg-[color:var(--neon)]/20 disabled:opacity-50"
              >
                {calibratingSnap ? "Snap Once Now..." : "Calibrate My Snap"}
              </button>
              {snapProfile && (
                <button
                  type="button"
                  onClick={() => onSnapProfileChange(null)}
                  className="rounded-lg border border-white/15 px-2 py-1 text-[0.68rem] text-muted-foreground hover:text-foreground"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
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
