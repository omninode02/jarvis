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
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  try {
    new Notification(title, {
      body,
      icon: "/favicon.png",
      requireInteraction: true,
      ...(tag ? { tag } : {}),
    });
  } catch {
    /* ignore in restricted contexts */
  }
}

/** Soft two-tone completion chime using WebAudio (no external audio asset needed). */
export function playAlertChime() {
  if (typeof window === "undefined") return;
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const now = ctx.currentTime;
    [587.33, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.36);
    });
    setTimeout(() => void ctx.close().catch(() => {}), 900);
  } catch {
    /* ignore */
  }
}

/** Persistent reminder & focus timer scheduler — fires due items at exact target time & catches up after sleep/backgrounding. */
export function useReminders(onFire: (r: Reminder) => void) {
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("unsupported");
  const fireRef = useRef(onFire);
  fireRef.current = onFire;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setReminders((JSON.parse(raw) as Reminder[]).filter((r) => !r.fired));
    } catch {
      /* ignore */
    }
    if (typeof window !== "undefined" && "Notification" in window) {
      setPermission(Notification.permission);
    }
    setLoaded(true);
  }, []);

  const requestPermission = useCallback(async () => {
    const granted = await requestDesktopAlertPermission();
    if (typeof window !== "undefined" && "Notification" in window) {
      setPermission(Notification.permission);
    }
    return granted;
  }, []);

  useEffect(() => {
    if (!loaded) return;
    localStorage.setItem(KEY, JSON.stringify(reminders));
  }, [reminders, loaded]);

  useEffect(() => {
    if (!loaded || reminders.length === 0) return;
    const tick = () => {
      const now = Date.now();
      setReminders((list) => {
        const due = list.filter((r) => !r.fired && r.dueAt <= now);
        if (due.length === 0) return list;
        due.forEach((r) => fireRef.current(r));
        return list.filter((r) => !due.includes(r));
      });
    };
    tick();
    const id = setInterval(tick, 1000);
    // Also schedule an exact timeout for the earliest reminder (capped at 1h so setTimeout doesn't overflow 32-bit int)
    const nextDue = reminders.reduce((min, r) => Math.min(min, r.dueAt), Infinity);
    const delay = Number.isFinite(nextDue) ? Math.min(Math.max(0, nextDue - Date.now()), 3_600_000) : 0;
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
    (list: Reminder[]) => setReminders([...list].sort((a, b) => a.dueAt - b.dueAt)),
    [],
  );

  const remove = useCallback((id: string) => setReminders((l) => l.filter((r) => r.id !== id)), []);
  const clear = useCallback(() => setReminders([]), []);

  return { reminders, add, extend, remove, clear, replaceAll, loaded, permission, requestPermission };
}
