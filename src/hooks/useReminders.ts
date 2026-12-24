import { useCallback, useEffect, useRef, useState } from "react";
import type { Reminder } from "@/services/proactive";

const KEY = "rakz.assistant.reminders.v1";

/** Request browser notification permission gently on explicit timer/reminder creation. */
export async function requestDesktopAlertPermission() {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") return false;
  try {
    return (await Notification.requestPermission()) === "granted";
  } catch {
    return false;
  }
}

export function sendDesktopAlert(title: string, body: string, tag?: string) {
  if (typeof window === "undefined") return;
  try {
    navigator.vibrate?.([280, 140, 280, 140, 280]);
  } catch {
    /* ignore */
  }
  const desktop = (
    window as unknown as {
      jarvisDesktop?: {
        showNotification?: (t: string, b: string, opts?: { focusWindow?: boolean }) => void;
      };
    }
  ).jarvisDesktop;
  if (desktop?.showNotification) {
    desktop.showNotification(title, body, { focusWindow: true });
  }
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const options: NotificationOptions = {
    body,
    icon: "/favicon.png",
    requireInteraction: true,
    ...(tag ? { tag } : {}),
  };
  try {
    new Notification(title, options);
  } catch {
    // Android Chrome & some mobile PWAs disallow `new Notification(...)` and require ServiceWorkerRegistration.showNotification
    try {
      void navigator.serviceWorker
        ?.getRegistration?.()
        .then((reg) => reg?.showNotification(title, options));
    } catch {
      /* ignore */
    }
  }
}

let sharedAudioCtx: AudioContext | null = null;

function getSharedAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (sharedAudioCtx && sharedAudioCtx.state !== "closed") {
      return sharedAudioCtx;
    }
    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    sharedAudioCtx = new Ctx();
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

/** Pre-warms the shared AudioContext during a user gesture so later reminders always play sound. */
export function unlockReminderAudio() {
  const ctx = getSharedAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => {});
  }
}

/** Three-tone completion chime using WebAudio with automatic AudioContext resume. */
export function playAlertChime() {
  const ctx = getSharedAudioContext();
  if (!ctx) return;
  try {
    const play = () => {
      const now = ctx.currentTime;
      [587.33, 880, 1174.66].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.14);
        gain.gain.setValueAtTime(0.001, now + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.14 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.4);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.42);
      });
    };
    if (ctx.state === "suspended") {
      void ctx
        .resume()
        .then(play)
        .catch(() => {});
    } else {
      play();
    }
  } catch {
    /* ignore */
  }
}

/** Distinctive dual-tone repeating alarm pulse using WebAudio for fired alarms & timers. */
export function playAlarmPulse() {
  const ctx = getSharedAudioContext();
  if (!ctx) return;
  try {
    const play = () => {
      const now = ctx.currentTime;
      const notes = [880, 1174.66, 880, 1174.66];
      notes.forEach((freq, idx) => {
        const start = now + idx * 0.16;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx % 2 === 0 ? "triangle" : "sine";
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.2, start + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.15);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.16);
      });
    };
    if (ctx.state === "suspended") {
      void ctx
        .resume()
        .then(play)
        .catch(() => {});
    } else {
      play();
    }
  } catch {
    /* ignore */
  }
}

/** Persistent reminder & focus timer scheduler — fires side-effects cleanly outside state updaters. */
export function useReminders(onFire: (r: Reminder) => void, scopeKey = "local:default") {
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(
    "unsupported",
  );
  const fireRef = useRef(onFire);
  fireRef.current = onFire;
  const remindersRef = useRef<Reminder[]>([]);
  remindersRef.current = reminders;
  const firedIdsRef = useRef<Set<string>>(new Set());
  const hydratedScopeRef = useRef<string | null>(null);
  const storageKey = `${KEY}::${scopeKey}`;

  useEffect(() => {
    setLoaded(false);
    try {
      const raw =
        localStorage.getItem(storageKey) ??
        (scopeKey === "local:default" ? localStorage.getItem(KEY) : null);
      const parsed = raw ? (JSON.parse(raw) as Reminder[]).filter((r) => !r.fired) : [];
      remindersRef.current = parsed;
      setReminders(parsed);
    } catch {
      remindersRef.current = [];
      setReminders([]);
    }
    if (typeof window !== "undefined" && "Notification" in window) {
      setPermission(Notification.permission);
    }
    hydratedScopeRef.current = scopeKey;
    setLoaded(true);
  }, [scopeKey, storageKey]);

  const requestPermission = useCallback(async () => {
    const granted = await requestDesktopAlertPermission();
    if (typeof window !== "undefined" && "Notification" in window) {
      setPermission(Notification.permission);
    }
    return granted;
  }, []);

  useEffect(() => {
    if (!loaded || hydratedScopeRef.current !== scopeKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(reminders));
    } catch {
      /* ignore quota */
    }
  }, [reminders, loaded, scopeKey, storageKey]);

  useEffect(() => {
    if (!loaded || reminders.length === 0) return;

    const tick = () => {
      const now = Date.now();
      const due = remindersRef.current.filter(
        (r) => !r.fired && r.dueAt <= now && !firedIdsRef.current.has(r.id),
      );
      if (due.length === 0) return;

      due.forEach((r) => firedIdsRef.current.add(r.id));
      setReminders((list) => list.filter((r) => !firedIdsRef.current.has(r.id)));
      due.forEach((r) => {
        try {
          fireRef.current(r);
        } catch {
          /* isolate handler failures */
        }
      });
    };

    tick();
    const id = setInterval(tick, 1000);
    const nextDue = reminders.reduce((min, r) => Math.min(min, r.dueAt), Infinity);
    const delay = Number.isFinite(nextDue)
      ? Math.min(Math.max(0, nextDue - Date.now()), 3_600_000)
      : 0;
    const exactId = Number.isFinite(nextDue) ? setTimeout(tick, delay + 25) : null;
    const onWake = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(id);
      if (exactId !== null) clearTimeout(exactId);
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("focus", tick);
    };
  }, [loaded, reminders]);

  const add = useCallback(
    (text: string, dueAt: number, opts?: { kind?: "reminder" | "timer"; durationMs?: number }) => {
      const reminder: Reminder = {
        id: crypto.randomUUID(),
        text,
        dueAt,
        fired: false,
        ...(opts?.kind ? { kind: opts.kind } : {}),
        ...(opts?.durationMs ? { durationMs: opts.durationMs } : {}),
      };
      setReminders((l) => [...l, reminder].sort((a, b) => a.dueAt - b.dueAt));
      return reminder;
    },
    [],
  );

  const extend = useCallback((id: string, addMs: number) => {
    setReminders((l) =>
      l
        .map((r) =>
          r.id === id
            ? { ...r, dueAt: r.dueAt + addMs, durationMs: (r.durationMs ?? 0) + addMs }
            : r,
        )
        .sort((a, b) => a.dueAt - b.dueAt),
    );
  }, []);

  const replaceAll = useCallback(
    (list: Reminder[]) =>
      setReminders(
        [...list].filter((r) => !firedIdsRef.current.has(r.id)).sort((a, b) => a.dueAt - b.dueAt),
      ),
    [],
  );

  const remove = useCallback((id: string) => {
    firedIdsRef.current.delete(id);
    setReminders((l) => l.filter((r) => r.id !== id));
  }, []);
  const clear = useCallback(() => setReminders([]), []);

  return {
    reminders,
    add,
    extend,
    remove,
    clear,
    replaceAll,
    loaded,
    permission,
    requestPermission,
  };
}
