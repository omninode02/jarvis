import { useCallback, useEffect, useRef, useState } from "react";

export type Sample = { at: number; totalMs: number; ttfbMs: number; ok: boolean };

export type Diagnostics = {
  samples: Sample[];
  requests: number;
  errors: number;
  avgTtfb: number;
  avgTotal: number;
  p95: number;
  fps: number;
  lite: boolean;
  online: boolean;
};

const MAX_SAMPLES = 30;

function percentile(values: number[], p: number) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx] ?? 0;
}

/** Real-time latency / health diagnostics with adaptive performance throttling. */
export function useDiagnostics(onDegrade?: (lite: boolean) => void) {
  const [samples, setSamples] = useState<Sample[]>([]);
  const [errors, setErrors] = useState(0);
  const [fps, setFps] = useState(60);
  const [lite, setLite] = useState(false);
  const [online, setOnline] = useState(true);
  const degradeCb = useRef(onDegrade);
  degradeCb.current = onDegrade;
  const lowFrames = useRef(0);
  const liteRef = useRef(false);

  // FPS sampling → adaptive lite mode when the interface can't hold frame rate.
  useEffect(() => {
    let frames = 0;
    let last = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      frames += 1;
      if (now - last >= 1000) {
        const value = Math.round((frames * 1000) / (now - last));
        frames = 0;
        last = now;
        setFps(value);
        if (value < 42) lowFrames.current += 1;
        else if (value > 52) lowFrames.current = Math.max(0, lowFrames.current - 1);

        const shouldLite = lowFrames.current >= 3;
        if (shouldLite !== liteRef.current) {
          liteRef.current = shouldLite;
          setLite(shouldLite);
          document.documentElement.classList.toggle("perf-lite", shouldLite);
          degradeCb.current?.(shouldLite);
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      document.documentElement.classList.remove("perf-lite");
    };
  }, []);

  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  const record = useCallback((s: Omit<Sample, "at">) => {
    setSamples((list) => [...list, { ...s, at: Date.now() }].slice(-MAX_SAMPLES));
    if (!s.ok) setErrors((e) => e + 1);
  }, []);

  const reset = useCallback(() => {
    setSamples([]);
    setErrors(0);
  }, []);

  const okTotals = samples.filter((s) => s.ok).map((s) => s.totalMs);
  const okTtfb = samples.filter((s) => s.ok && s.ttfbMs > 0).map((s) => s.ttfbMs);
  const mean = (v: number[]) => (v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : 0);

  const diagnostics: Diagnostics = {
    samples,
    requests: samples.length,
    errors,
    avgTtfb: mean(okTtfb),
    avgTotal: mean(okTotals),
    p95: Math.round(percentile(okTotals, 95)),
    fps,
    lite,
    online,
  };

  return { diagnostics, record, reset };
}
