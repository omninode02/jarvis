import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Mic, MicOff, PhoneOff, PictureInPicture2, Radio, Sparkles, X } from "lucide-react";
import type { OrbState } from "@/hooks/useVoice";

type DesktopBridge = {
  setLiveEyeOverlay?: (payload: { active: boolean; state?: OrbState; muted?: boolean }) => void;
  ollamaStatus?: (opts?: {
    baseUrl?: string;
    model?: string;
  }) => Promise<{ running: boolean; installed: boolean; modelAvailable: boolean; model: string }>;
};
type PipApi = { requestWindow: (o: { width: number; height: number }) => Promise<Window> };

function desktop(): DesktopBridge | undefined {
  return (window as unknown as { jarvisDesktop?: DesktopBridge }).jarvisDesktop;
}
function pipApi(): PipApi | undefined {
  return (window as unknown as { documentPictureInPicture?: PipApi }).documentPictureInPicture;
}

export type LiveVoiceController = {
  listening: boolean;
  speaking: boolean;
  level: number;
  startListening: (onResult: (text: string) => void) => Promise<boolean>;
  stopListening: () => void;
  stopSpeaking: () => void;
};

/** Futuristic glowing Robotic Eyes inside an orbital live ring. */
function RoboticEyesVisor({
  state,
  level,
  size,
  muted = false,
}: {
  state: OrbState;
  level: number;
  size: number;
  muted?: boolean;
}) {
  const active = !muted && state !== "idle";
  const ringSize = Math.round(size * 0.9);
  const coreSize = Math.round(size * 0.7);
  const dotSize = Math.max(7, Math.round(size * 0.055));
  const accent = muted
    ? "#94a3b8"
    : state === "speaking"
      ? "#38bdf8"
      : state === "thinking"
        ? "#a78bfa"
        : "#22d3ee";
  const glowPx = active ? Math.round(20 + level * 38) : 14;
  const eyeScaleY = muted ? 0.25 : state === "speaking" ? 1.15 : state === "thinking" ? 0.72 : 1;
  const eyeW = Math.round(coreSize * 0.64);
  const eyeH = Math.round(coreSize * 0.36);

  return (
    <div
      className="relative grid select-none place-items-center"
      style={{ width: size, height: size }}
    >
      {/* Outer pulse halo */}
      {active && (
        <span
          className="pointer-events-none absolute rounded-full border"
          style={{
            width: ringSize,
            height: ringSize,
            borderColor: `${accent}55`,
            animation: "pulse-ring 2.2s ease-out infinite",
          }}
        />
      )}

      {/* Subtle dashed HUD ring */}
      <div
        className="pointer-events-none absolute rounded-full border border-dashed"
        style={{
          width: Math.round(size * 0.8),
          height: Math.round(size * 0.8),
          borderColor: `${accent}35`,
          animation: active ? "spin 14s linear infinite" : undefined,
        }}
      />

      {/* Core dark visor */}
      <div
        className="grid place-items-center rounded-full border bg-slate-950/95 backdrop-blur-xl"
        style={{
          width: coreSize,
          height: coreSize,
          borderColor: `${accent}88`,
          transform: `scale(${1 + (active ? level * 0.08 : 0)})`,
          transition:
            "transform 120ms ease-out, box-shadow 150ms ease-out, border-color 180ms ease",
          boxShadow: `0 0 ${glowPx}px ${accent}55, inset 0 0 ${Math.round(glowPx * 0.7)}px ${accent}25`,
        }}
      >
        <svg
          width={eyeW}
          height={eyeH}
          viewBox="0 0 64 34"
          fill="none"
          aria-hidden="true"
          style={{
            transform: `scaleY(${eyeScaleY})`,
            transition: "transform 160ms ease",
          }}
        >
          <rect
            x="5"
            y="5"
            width="20"
            height="24"
            rx="10"
            fill={accent}
            style={{ filter: active ? `drop-shadow(0 0 10px ${accent})` : undefined }}
          />
          <rect
            x="39"
            y="5"
            width="20"
            height="24"
            rx="10"
            fill={accent}
            style={{ filter: active ? `drop-shadow(0 0 10px ${accent})` : undefined }}
          />
          <circle cx="15" cy="14" r="3.5" fill="#ecfeff" opacity={active ? 0.95 : 0.45} />
          <circle cx="49" cy="14" r="3.5" fill="#ecfeff" opacity={active ? 0.95 : 0.45} />
        </svg>
      </div>

      {/* Orbiting Live Dot */}
      <div
        className="pointer-events-none absolute rounded-full"
        style={{
          width: ringSize,
          height: ringSize,
          animation: active
            ? `spin ${state === "speaking" ? "2.2s" : state === "thinking" ? "1.6s" : "3.8s"} linear infinite`
            : undefined,
          transition: "opacity 200ms ease",
          opacity: active ? 1 : 0,
        }}
      >
        <span
          className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            width: dotSize,
            height: dotSize,
            background: accent,
            boxShadow: `0 0 12px ${accent}`,
          }}
        />
      </div>
    </div>
  );
}

/** Reactive audio equalizer bars for the Live HUD. */
function VoiceBars({ active, level }: { active: boolean; level: number }) {
  const weights = [0.45, 0.75, 1, 0.85, 0.6, 0.9, 0.5];
  return (
    <div className="flex h-6 items-center justify-center gap-1" aria-hidden="true">
      {weights.map((w, idx) => {
        const height = active ? Math.max(5, Math.round((0.25 + level * 0.95) * w * 24)) : 4;
        return (
          <span
            key={idx}
            className="w-1 rounded-full bg-cyan-400/80 transition-all duration-100"
            style={{
              height,
              opacity: active ? 0.45 + w * 0.5 : 0.25,
            }}
          />
        );
      })}
    </div>
  );
}

/** Gemini-Live style hands-free conversation with a cross-tab Robotic Eyes overlay. */
export function LiveMode({
  open,
  onOpen,
  onClose,
  voice,
  busy,
  lastUserText,
  lastReply,
  onSendTurn,
  onLiveChange,
  aiMode = "local",
  ollamaUrl = "http://localhost:11434",
  ollamaModel = "llama3.2:1b",
}: {
  open: boolean;
  onOpen?: () => void;
  onClose: () => void;
  hue: number;
  voice: LiveVoiceController;
  busy: boolean;
  lastUserText: string;
  lastReply: string;
  onSendTurn: (text: string) => void;
  onLiveChange?: (live: boolean) => void;
  aiMode?: "local" | "cloud";
  ollamaUrl?: string;
  ollamaModel?: string;
}) {
  const [live, setLive] = useState(false);
  const [muted, setMuted] = useState(false);
  const [pip, setPip] = useState<Window | null>(null);
  const [ollamaReady, setOllamaReady] = useState<
    "checking" | "ready" | "offline" | "missing-model" | null
  >(null);
  const [badgeOffset, setBadgeOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ active: false, moved: false, startX: 0, startY: 0, origX: 0, origY: 0 });
  const pipRef = useRef<Window | null>(null);

  const onSendRef = useRef(onSendTurn);
  onSendRef.current = onSendTurn;
  const voiceRef = useRef(voice);
  voiceRef.current = voice;

  useEffect(() => {
    if (!open || aiMode !== "local") {
      setOllamaReady(null);
      return;
    }
    const bridge = desktop();
    if (!bridge?.ollamaStatus) {
      setOllamaReady(null);
      return;
    }
    let cancelled = false;
    setOllamaReady("checking");
    void bridge
      .ollamaStatus({ baseUrl: ollamaUrl, model: ollamaModel })
      .then((res) => {
        if (cancelled) return;
        if (!res.running) setOllamaReady("offline");
        else if (!res.modelAvailable) setOllamaReady("missing-model");
        else setOllamaReady("ready");
      })
      .catch(() => {
        if (!cancelled) setOllamaReady("offline");
      });
    return () => {
      cancelled = true;
    };
  }, [open, aiMode, ollamaUrl, ollamaModel]);

  const closePip = useCallback(() => {
    pipRef.current?.close();
    pipRef.current = null;
    setPip(null);
  }, []);

  const orbState: OrbState = !live
    ? "idle"
    : voice.speaking
      ? "speaking"
      : busy
        ? "thinking"
        : voice.listening
          ? "listening"
          : "idle";

  const statusText = !live
    ? "READY"
    : muted
      ? "MUTED"
      : voice.speaking
        ? "SPEAKING"
        : busy
          ? "THINKING"
          : voice.listening
            ? "LISTENING"
            : "STANDBY";

  const popOut = useCallback(async () => {
    if (desktop()?.setLiveEyeOverlay) {
      desktop()?.setLiveEyeOverlay?.({
        active: true,
        state: orbState,
        muted,
      });
      return;
    }
    const api = pipApi();
    if (!api || pipRef.current) return;
    try {
      const w = await api.requestWindow({ width: 196, height: 224 });
      for (const sheet of Array.from(document.styleSheets)) {
        try {
          const css = Array.from(sheet.cssRules)
            .map((r) => r.cssText)
            .join("\n");
          const s = w.document.createElement("style");
          s.textContent = css;
          w.document.head.appendChild(s);
        } catch {
          if (sheet.href) {
            const l = w.document.createElement("link");
            l.rel = "stylesheet";
            l.href = sheet.href;
            w.document.head.appendChild(l);
          }
        }
      }
      w.document.documentElement.className = document.documentElement.className;
      w.document.body.style.margin = "0";
      w.addEventListener("pagehide", () => {
        pipRef.current = null;
        setPip(null);
      });
      pipRef.current = w;
      setPip(w);
    } catch {
      /* user dismissed or unsupported */
    }
  }, [muted, orbState]);

  const startTurnCapture = useCallback(() => {
    void voiceRef.current.startListening((transcript) => {
      const clean = transcript.trim();
      if (!clean) return;
      onSendRef.current(clean);
    });
  }, []);

  const start = () => {
    setLive(true);
    setMuted(false);
    onLiveChange?.(true);
    voice.stopSpeaking();
    startTurnCapture();
    if (pipApi() && !desktop()?.setLiveEyeOverlay) {
      void popOut();
    }
  };

  const end = () => {
    setLive(false);
    setMuted(false);
    onLiveChange?.(false);
    voice.stopListening();
    voice.stopSpeaking();
    closePip();
    desktop()?.setLiveEyeOverlay?.({ active: false });
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (next) {
      voice.stopListening();
    } else if (live && !busy && !voice.speaking) {
      startTurnCapture();
    }
  };

  const interruptAndSpeak = () => {
    if (!live) {
      start();
      return;
    }
    setMuted(false);
    voice.stopSpeaking();
    startTurnCapture();
  };

  // Continuous hands-free loop: automatically resume listening once Jarvis finishes speaking.
  useEffect(() => {
    if (!live || muted || busy || voice.speaking || voice.listening) return;
    const t = setTimeout(() => {
      startTurnCapture();
    }, 380);
    return () => clearTimeout(t);
  }, [live, muted, busy, voice.speaking, voice.listening, startTurnCapture]);

  // Keep Electron's floating transparent Robotic Eyes window synced while Live is active.
  useEffect(() => {
    const bridge = desktop();
    if (!bridge?.setLiveEyeOverlay) return;
    if (!live) {
      bridge.setLiveEyeOverlay({ active: false });
      return;
    }
    bridge.setLiveEyeOverlay({ active: true, state: orbState, muted });
  }, [live, orbState, muted]);

  // Close floating Live PiP / Desktop overlay immediately when the entire tab or app closes.
  useEffect(() => {
    const cleanupOnClose = () => {
      try {
        pipRef.current?.close();
      } catch {
        /* ignore */
      }
      pipRef.current = null;
      desktop()?.setLiveEyeOverlay?.({ active: false });
    };
    window.addEventListener("pagehide", cleanupOnClose);
    window.addEventListener("beforeunload", cleanupOnClose);
    return () => {
      window.removeEventListener("pagehide", cleanupOnClose);
      window.removeEventListener("beforeunload", cleanupOnClose);
      cleanupOnClose();
    };
  }, []);

  const returnToApp = useCallback(() => {
    const w = pipRef.current as (Window & { opener?: Window | null }) | null;
    try {
      w?.opener?.focus();
    } catch {
      /* ignore */
    }
    onOpen?.();
  }, [onOpen]);

  const controls = (compact: boolean) => (
    <div className={`flex items-center justify-center ${compact ? "gap-2.5" : "gap-4"}`}>
      <button
        type="button"
        onClick={toggleMute}
        aria-label={muted ? "Unmute microphone" : "Mute microphone"}
        title={muted ? "Unmute" : "Mute"}
        className={`grid ${compact ? "size-9" : "size-12"} place-items-center rounded-full border transition ${
          muted
            ? "border-amber-400/50 bg-amber-400/15 text-amber-200"
            : "border-white/15 bg-white/[0.05] text-slate-200 hover:border-cyan-400/50 hover:text-white"
        }`}
      >
        {muted ? <MicOff className="size-4" /> : <Mic className="size-4" />}
      </button>
      <button
        type="button"
        onClick={end}
        aria-label="End live"
        title="End Live"
        className={`grid ${compact ? "size-9" : "size-12"} place-items-center rounded-full border border-rose-400/45 bg-rose-500/15 text-rose-200 transition hover:bg-rose-500/25`}
      >
        <PhoneOff className="size-4" />
      </button>
    </div>
  );

  const floating = (
    <div
      className="flex h-screen w-full flex-col items-center justify-center gap-2.5 p-3 text-slate-100"
      style={{
        background:
          "radial-gradient(circle at 50% 35%, rgba(34,211,238,0.16), rgba(2,6,23,0.98) 72%)",
      }}
    >
      <button
        type="button"
        onClick={returnToApp}
        aria-label="Return to JARVIS"
        title="Click to return to J.A.R.V.I.S."
        className="rounded-full transition hover:scale-105"
      >
        <RoboticEyesVisor
          state={orbState}
          level={voice.speaking ? 0.65 : voice.level}
          size={112}
          muted={muted}
        />
      </button>
      <span className="rounded-full border border-cyan-400/25 bg-cyan-400/10 px-2.5 py-0.5 font-mono text-[0.58rem] tracking-[0.26em] text-cyan-200">
        {statusText}
      </span>
      {controls(true)}
    </div>
  );

  return (
    <>
      {pip && createPortal(floating, pip.document.body)}

      {open && (
        <div
          className="fixed inset-0 z-[70] flex flex-col items-center justify-between p-5 sm:p-8"
          style={{
            background:
              "radial-gradient(circle at 50% 42%, rgba(34,211,238,0.12), rgba(3,7,18,0.98) 70%)",
          }}
        >
          {/* Top HUD Header */}
          <div className="flex w-full max-w-4xl items-center justify-between">
            <div className="flex items-center gap-2.5 rounded-full border border-cyan-400/25 bg-white/[0.04] px-3.5 py-1.5 backdrop-blur-md">
              <span
                className={`size-2 rounded-full ${
                  live ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" : "bg-cyan-400/70"
                }`}
              />
              <span className="font-mono text-[0.68rem] font-semibold tracking-[0.24em] text-slate-100 uppercase">
                J.A.R.V.I.S. Live
              </span>
              <span className="font-mono text-[0.62rem] tracking-widest text-cyan-300">
                · {statusText}
              </span>
              {ollamaReady && (
                <span
                  className={`hidden sm:inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[0.58rem] tracking-wider uppercase ${
                    ollamaReady === "ready"
                      ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300"
                      : ollamaReady === "checking"
                        ? "border-cyan-400/30 bg-cyan-400/10 text-cyan-200"
                        : "border-amber-400/40 bg-amber-400/10 text-amber-300"
                  }`}
                >
                  {ollamaReady === "ready"
                    ? `Ollama · ${ollamaModel}`
                    : ollamaReady === "checking"
                      ? "Checking Ollama…"
                      : ollamaReady === "missing-model"
                        ? `Model ${ollamaModel} missing`
                        : "Ollama Offline"}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {live && (pipApi() || desktop()?.setLiveEyeOverlay) && (
                <button
                  type="button"
                  onClick={() => void popOut()}
                  aria-label="Float Robotic Eyes over tabs"
                  title="Float Robotic Eyes across tabs"
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3.5 font-mono text-[0.68rem] tracking-wider text-cyan-200 uppercase transition hover:bg-cyan-400/20"
                >
                  <PictureInPicture2 className="size-3.5" />
                  <span className="hidden sm:inline">Float Eyes</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Minimize Live overlay"
                title={live ? "Keep Live running with Robotic Eyes badge" : "Close"}
                className="grid size-10 place-items-center rounded-full border border-white/15 bg-white/[0.04] text-slate-300 transition hover:border-white/30 hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>

          {/* Center Robotic Eyes Visor & Live Transcript */}
          <div className="flex w-full max-w-xl flex-col items-center gap-5">
            <button
              type="button"
              onClick={interruptAndSpeak}
              aria-label="Tap Robotic Eyes to speak or interrupt"
              title="Tap to speak or interrupt"
              className="rounded-full transition hover:scale-[1.02]"
            >
              <RoboticEyesVisor
                state={orbState}
                level={voice.speaking ? 0.65 : voice.level}
                size={250}
                muted={muted}
              />
            </button>

            <VoiceBars
              active={live && !muted && (voice.listening || voice.speaking)}
              level={voice.speaking ? 0.62 : voice.level}
            />

            <div className="w-full rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-4 text-center backdrop-blur-md">
              {live && lastUserText && (
                <p className="mb-1.5 truncate font-mono text-[0.68rem] text-cyan-300/80">
                  YOU: {lastUserText}
                </p>
              )}
              <p className="line-clamp-3 min-h-[2.5rem] text-sm leading-relaxed text-slate-200">
                {live
                  ? lastReply || "Listening — speak naturally, interrupt anytime."
                  : "Tap Go Live for continuous hands-free voice with a floating Robotic Eyes overlay."}
              </p>
            </div>
          </div>

          {/* Bottom Controls */}
          <div className="flex flex-col items-center gap-2 pb-2">
            {live ? (
              controls(false)
            ) : (
              <button
                type="button"
                onClick={start}
                className="inline-flex items-center gap-2.5 rounded-full border border-cyan-300/70 bg-cyan-400 px-8 py-3.5 font-mono text-xs font-semibold tracking-[0.2em] text-slate-950 uppercase shadow-[0_0_32px_-6px_rgba(34,211,238,0.85)] transition hover:bg-cyan-300"
              >
                <Radio className="size-4" />
                Go Live
                <Sparkles className="size-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Movable floating Robotic Eyes badge inside the app when Live is minimized */}
      {!open && live && !pip && (
        <div
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest("button[data-no-drag='1']")) return;
            dragRef.current = {
              active: true,
              moved: false,
              startX: e.clientX,
              startY: e.clientY,
              origX: badgeOffset.x,
              origY: badgeOffset.y,
            };
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!dragRef.current.active) return;
            const dx = e.clientX - dragRef.current.startX;
            const dy = e.clientY - dragRef.current.startY;
            if (Math.abs(dx) > 4 || Math.abs(dy) > 4) dragRef.current.moved = true;
            setBadgeOffset({ x: dragRef.current.origX + dx, y: dragRef.current.origY + dy });
          }}
          onPointerUp={() => {
            dragRef.current.active = false;
          }}
          style={{
            transform: `translate3d(${badgeOffset.x}px, ${badgeOffset.y}px, 0)`,
          }}
          title="Drag to move · Tap eyes to expand"
          className="fixed bottom-6 right-6 z-[60] flex cursor-grab touch-none items-center gap-2.5 rounded-full border border-cyan-400/35 bg-slate-950/90 p-1.5 pr-3 shadow-[0_0_36px_rgba(34,211,238,0.28)] backdrop-blur-xl active:cursor-grabbing"
        >
          <button
            type="button"
            onClick={() => {
              if (!dragRef.current.moved) onOpen?.();
            }}
            aria-label="Expand Jarvis Live"
            title="Click to open J.A.R.V.I.S. Live"
            className="grid size-12 place-items-center rounded-full transition hover:scale-105"
          >
            <RoboticEyesVisor
              state={orbState}
              level={voice.speaking ? 0.65 : voice.level}
              size={50}
              muted={muted}
            />
          </button>
          <div className="pointer-events-none flex flex-col text-left">
            <span className="font-mono text-[0.6rem] font-semibold tracking-[0.22em] text-cyan-200 uppercase">
              LIVE · {statusText}
            </span>
            <span className="text-[0.62rem] text-slate-400">Drag to move · Tap eyes</span>
          </div>
          {(pipApi() || desktop()?.setLiveEyeOverlay) && (
            <button
              type="button"
              data-no-drag="1"
              onClick={() => void popOut()}
              aria-label="Float Robotic Eyes over tabs"
              title="Float over all tabs"
              className="grid size-7 place-items-center rounded-full border border-white/15 text-slate-300 transition hover:border-cyan-400/50 hover:text-white"
            >
              <PictureInPicture2 className="size-3.5" />
            </button>
          )}
          <button
            type="button"
            data-no-drag="1"
            onClick={toggleMute}
            aria-label={muted ? "Unmute" : "Mute"}
            className="grid size-7 place-items-center rounded-full border border-white/15 text-slate-300 transition hover:border-cyan-400/50 hover:text-white"
          >
            {muted ? <MicOff className="size-3.5 text-amber-300" /> : <Mic className="size-3.5" />}
          </button>
          <button
            type="button"
            data-no-drag="1"
            onClick={end}
            aria-label="End live"
            title="End Live"
            className="grid size-7 place-items-center rounded-full border border-rose-400/40 text-rose-300 transition hover:bg-rose-500/15"
          >
            <PhoneOff className="size-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
