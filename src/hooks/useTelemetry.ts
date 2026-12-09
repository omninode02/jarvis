import { useEffect, useState } from "react";

export type Telemetry = {
  /** Estimated CPU pressure from main-thread event-loop lag (0-100). */
  cpu: number;
  /** Render/GPU pressure from measured frame time vs a 60 FPS budget (0-100). */
  gpu: number;
  /** JS heap usage as % of the heap limit. -1 when the browser hides it. */
  ram: number;
  /** Used JS heap in MB. -1 when unavailable. */
  heapMB: number;
  /** Device RAM in GB reported by the browser. -1 when unavailable. */
  deviceMemoryGB: number;
  ramSupported: boolean;
  battery: number;
  charging: boolean;
  batterySupported: boolean;
  online: boolean;
  ping: number;
  downlink: number;
  netType: string;
  netSupported: boolean;
  fps: number;
  cores: number;
  platform: string;
  uptime: number;
};

const INITIAL: Telemetry = {
  cpu: 0,
  gpu: 0,
  ram: -1,
  heapMB: -1,
  deviceMemoryGB: -1,
  ramSupported: false,
  battery: -1,
  charging: false,
  batterySupported: false,
  online: true,
  ping: 0,
  downlink: -1,
  netType: "—",
  netSupported: false,
  fps: 0,
  cores: 0,
  platform: "—",
  uptime: 0,
};

const clamp = (n: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, n));

/* ── Shared singleton store: one sampler for the whole app ───────────────── */

let state: Telemetry = INITIAL;
const listeners = new Set<(t: Telemetry) => void>();
let stop: (() => void) | null = null;
let flushId: ReturnType<typeof setInterval> | null = null;
let dirty = false;

function patch(next: Partial<Telemetry>) {
  let changed = false;
  for (const [k, v] of Object.entries(next)) {
    if ((state as Record<string, unknown>)[k] !== v) changed = true;
  }
  if (!changed) return;
  state = { ...state, ...next };
  dirty = true;
}

/** Push at most once per second so heavy HUD panels never re-render in a storm. */
function flush() {
  if (!dirty) return;
  dirty = false;
  for (const l of listeners) l(state);
}

function startSampling() {
  if (stop) return;
  const cleanups: Array<() => void> = [];
  const startedAt = Date.now();

  const nav = navigator as unknown as {
    hardwareConcurrency?: number;
    deviceMemory?: number;
    userAgentData?: { platform?: string };
    platform?: string;
    connection?: any;
    getBattery?: () => Promise<any>;
  };

  patch({
    cores: nav.hardwareConcurrency ?? 0,
    deviceMemoryGB: nav.deviceMemory ?? -1,
    platform: nav.userAgentData?.platform || nav.platform || "Unknown",
    online: navigator.onLine,
  });

  // Frame timing → real FPS + render pressure (measured, state pushed 1×/s)
  let frames = 0;
  let last = performance.now();
  let raf = requestAnimationFrame(function loop(now: number) {
    frames += 1;
    if (now - last >= 1000) {
      const fps = Math.round((frames * 1000) / (now - last));
      const frameMs = 1000 / Math.max(fps, 1);
      frames = 0;
      last = now;
      patch({ fps, gpu: Math.round(clamp((frameMs / 16.7) * 100) * 10) / 10 });
    }
    raf = requestAnimationFrame(loop);
  });
  cleanups.push(() => cancelAnimationFrame(raf));

  // Event-loop lag → real CPU pressure
  const LAG_MS = 500;
  let expected = performance.now() + LAG_MS;
  let smooth = 0;
  const lagId = setInterval(() => {
    const drift = Math.max(0, performance.now() - expected);
    expected = performance.now() + LAG_MS;
    smooth = smooth * 0.6 + clamp((drift / 200) * 100) * 0.4;
    patch({ cpu: Math.round(smooth * 10) / 10 });
  }, LAG_MS);
  cleanups.push(() => clearInterval(lagId));

  // Memory (JS heap) + uptime
  const memId = setInterval(() => {
    const mem = (performance as unknown as {
      memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
    }).memory;
    patch({
      ramSupported: Boolean(mem),
      ram: mem ? Math.round((mem.usedJSHeapSize / mem.jsHeapSizeLimit) * 1000) / 10 : -1,
      heapMB: mem ? Math.round(mem.usedJSHeapSize / 1048576) : -1,
      uptime: Math.floor((Date.now() - startedAt) / 1000),
    });
  }, 2000);
  cleanups.push(() => clearInterval(memId));

  // Network: real latency probe + Network Information API
  const conn = nav.connection;
  let sampling = false;
  const sample = async () => {
    if (sampling || document.hidden) return;
    sampling = true;
    let ping = 0;
    try {
      const t0 = performance.now();
      await fetch(`/favicon.png?ping=${Date.now()}`, { cache: "no-store" });
      ping = Math.round(performance.now() - t0);
    } catch {
      ping = 0;
    }
    sampling = false;
    patch({
      online: navigator.onLine,
      ping: ping || state.ping,
      netSupported: Boolean(conn),
      downlink: typeof conn?.downlink === "number" ? conn.downlink : -1,
      netType: conn?.effectiveType ? String(conn.effectiveType).toUpperCase() : "—",
    });
  };
  void sample();
  const netId = setInterval(() => void sample(), 5000);
  cleanups.push(() => clearInterval(netId));

  const sync = () => patch({ online: navigator.onLine });
  window.addEventListener("online", sync);
  window.addEventListener("offline", sync);
  cleanups.push(() => {
    window.removeEventListener("online", sync);
    window.removeEventListener("offline", sync);
  });

  // Battery Status API
  nav
    .getBattery?.()
    .then((b: any) => {
      const bsync = () =>
        patch({
          batterySupported: true,
          battery: Math.round(b.level * 100),
          charging: Boolean(b.charging),
        });
      bsync();
      b.addEventListener("levelchange", bsync);
      b.addEventListener("chargingchange", bsync);
      cleanups.push(() => {
        b.removeEventListener("levelchange", bsync);
        b.removeEventListener("chargingchange", bsync);
      });
    })
    .catch(() => {});

  flushId = setInterval(flush, 1000);
  stop = () => {
    cleanups.forEach((c) => c());
    if (flushId) clearInterval(flushId);
    flushId = null;
    stop = null;
  };
}

/**
 * Real device telemetry from browser-safe signals only: event-loop lag (CPU),
 * frame time (render/GPU), JS heap (memory), Battery Status API, Network
 * Information API and a live latency probe. Unsupported metrics report as
 * unavailable — no synthetic values. One shared sampler serves all consumers.
 */
export function useTelemetry(): Telemetry {
  const [t, setT] = useState<Telemetry>(state);

  useEffect(() => {
    listeners.add(setT);
    startSampling();
    setT(state);
    return () => {
      listeners.delete(setT);
      if (listeners.size === 0) stop?.();
    };
  }, []);

  return t;
}
