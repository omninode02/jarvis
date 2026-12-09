import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff, Check, AlertTriangle } from "lucide-react";

const BARS = 24;
const SPEECH_LEVEL = 0.12;

/** Self-contained mic meter + push-to-talk detection test for Settings. */
export function MicCalibration() {
  const [active, setActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const [peak, setPeak] = useState(0);
  const [holding, setHolding] = useState(false);
  const [detected, setDetected] = useState(false);
  const [holdMs, setHoldMs] = useState(0);

  const stream = useRef<MediaStream | null>(null);
  const ctx = useRef<AudioContext | null>(null);
  const raf = useRef<number | null>(null);
  const holdStart = useRef<number | null>(null);
  const holdingRef = useRef(false);

  const stop = useCallback(() => {
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    ctx.current?.close().catch(() => {});
    ctx.current = null;
    holdStart.current = null;
    holdingRef.current = false;
    setActive(false);
    setHolding(false);
    setLevel(0);
  }, []);

  useEffect(() => stop, [stop]);

  const start = useCallback(async () => {
    setError(null);
    setPeak(0);
    setDetected(false);
    setHoldMs(0);
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      stream.current = s;
      const Ctx = window.AudioContext ?? (window as any).webkitAudioContext;
      const audio: AudioContext = new Ctx();
      ctx.current = audio;
      const analyser = audio.createAnalyser();
      analyser.fftSize = 1024;
      audio.createMediaStreamSource(s).connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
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
        raf.current = requestAnimationFrame(tick);
      };
      setActive(true);
      tick();
    } catch {
      setError("Microphone access blocked. Allow mic permission in your browser, then retry.");
      stop();
    }
  }, [stop]);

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
