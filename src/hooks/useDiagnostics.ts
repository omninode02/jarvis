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
  cpuPercent?: number | undefined;
  memoryMb?: number | undefined;
  gpuActive?: boolean | undefined;
  processCount?: number | undefined;
  whisperActive?: boolean | undefined;
  ollamaRunning?: boolean | undefined;
  ollamaModel?: string | undefined;
  lastDurationMs?: number | undefined;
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
  const [sysMetrics, setSysMetrics] = useState<{
    cpuPercent?: number | undefined;
    memoryMb?: number | undefined;
    gpuActive?: boolean | undefined;
    processCount?: number | undefined;
    whisperActive?: boolean | undefined;
    ollamaRunning?: boolean | undefined;
    ollamaModel?: string | undefined;
  }>({});
  const degradeCb = useRef(onDegrade);
  degradeCb.current = onDegrade;
  const lowFrames = useRef(0);
  const liteRef = useRef(false);

  // Lightweight burst FPS sampling (1s burst every 10s, paused when hidden).
  useEffect(() => {
    let raf = 0;
    let burstTimer = 0;
    let cancelled = false;

    const runBurst = () => {
      if (cancelled || document.hidden) return;
      let frames = 0;
      const start = performance.now();
      const step = (now: number) => {
        if (cancelled || document.hidden) return;
        frames += 1;
        const elapsed = now - start;
        if (elapsed >= 900) {
          const value = Math.min(120, Math.round((frames * 1000) / elapsed));
          setFps(value);
          if (value < 42) lowFrames.current += 1;
          else if (value > 52) lowFrames.current = Math.max(0, lowFrames.current - 1);

          const shouldLite = lowFrames.current >= 2;
          if (shouldLite !== liteRef.current) {
            liteRef.current = shouldLite;
            setLite(shouldLite);
            document.documentElement.classList.toggle("perf-lite", shouldLite);
            degradeCb.current?.(shouldLite);
          }
          burstTimer = window.setTimeout(runBurst, 10_000);
          return;
        }
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };

    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
        clearTimeout(burstTimer);
      } else {
        clearTimeout(burstTimer);
        burstTimer = window.setTimeout(runBurst, 800);
      }
    };

    burstTimer = window.setTimeout(runBurst, 1500);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      clearTimeout(burstTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      document.documentElement.classList.remove("perf-lite");
    };
  }, []);

  // Poll lightweight Electron process metrics & Ollama status every 6s (paused when hidden).
  useEffect(() => {
    let alive = true;
    const poll = async () => {
      if (!alive || document.hidden) return;
      const bridge = (
        window as unknown as {
          jarvisDesktop?: {
            getAppMetrics?: () => Promise<{
              ok?: boolean;
              cpuPercent?: number;
              memoryMb?: number;
              gpuActive?: boolean;
              processCount?: number;
              whisperActive?: boolean;
            }>;
            ollamaStatus?: () => Promise<{ running?: boolean; model?: string }>;
          };
        }
      ).jarvisDesktop;
      if (!bridge) return;
      try {
        const [m, o] = await Promise.all([
          bridge.getAppMetrics?.().catch(() => null),
          bridge.ollamaStatus?.().catch(() => null),
        ]);
        if (!alive) return;
        setSysMetrics({
          ...(m?.ok
            ? {
                cpuPercent: m.cpuPercent,
                memoryMb: m.memoryMb,
                gpuActive: m.gpuActive,
                processCount: m.processCount,
                whisperActive: m.whisperActive,
              }
            : {}),
          ...(o ? { ollamaRunning: Boolean(o.running), ollamaModel: o.model } : {}),
        });
      } catch {
        /* ignore telemetry errors */
      }
    };

    void poll();
    const id = window.setInterval(() => void poll(), 6000);
    const onVis = () => {
      if (!document.hidden) void poll();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      alive = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  // Global JS error & unhandled promise rejection monitoring.
  useEffect(() => {
    const onErr = (ev: ErrorEvent) => {
      console.error("[jarvis-ui] error:", ev.message || ev.error);
      setErrors((e) => e + 1);
    };
    const onRej = (ev: PromiseRejectionEvent) => {
      console.error("[jarvis-ui] unhandledrejection:", ev.reason);
      setErrors((e) => e + 1);
    };
    window.addEventListener("error", onErr);
    window.addEventListener("unhandledrejection", onRej);
    return () => {
      window.removeEventListener("error", onErr);
      window.removeEventListener("unhandledrejection", onRej);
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

  const lastTotal = samples[samples.length - 1]?.totalMs;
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
    ...sysMetrics,
    ...(typeof lastTotal === "number" ? { lastDurationMs: lastTotal } : {}),
  };

  return { diagnostics, record, reset };
}
