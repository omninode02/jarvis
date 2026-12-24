import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Mic, MicOff, PhoneOff, PictureInPicture2, Radio, X } from "lucide-react";
import { useLiveVoice, type LiveEvent } from "@/hooks/use-live-voice";
import type { OrbState } from "@/hooks/useVoice";

type DesktopBridge = {
  setLiveMini?: (on: boolean) => void;
  setLiveEyeOverlay?: (payload: { active: boolean; state?: OrbState; muted?: boolean }) => void;
};
type PipApi = { requestWindow: (o: { width: number; height: number }) => Promise<Window> };

function desktop(): DesktopBridge | undefined {
  return (window as unknown as { jarvisDesktop?: DesktopBridge }).jarvisDesktop;
}
function pipApi(): PipApi | undefined {
  return (window as unknown as { documentPictureInPicture?: PipApi }).documentPictureInPicture;
}

/** Animated robotic eyes inside a glowing live orb that tracks voice state across tabs. */
function MinimalOrb({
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
  const active = !muted && (state === "listening" || state === "speaking");
  const ringSize = Math.round(size * 0.84);
  const coreSize = Math.round(size * 0.66);
  const dotSize = Math.max(6, Math.round(size * 0.065));
  const glow = active ? 0.35 + level * 0.45 : 0.14;
  const accent = muted
    ? "var(--muted-foreground)"
    : state === "speaking"
      ? "var(--neon)"
      : "var(--primary)";
  const eyeScaleY = muted ? 0.38 : state === "speaking" ? 1.16 : active ? 0.96 : 0.78;
  const eyeW = Math.round(coreSize * 0.64);
  const eyeH = Math.round(coreSize * 0.36);

  return (
    <div
      className="relative grid select-none place-items-center"
      style={{ width: size, height: size }}
    >
      {active && (
        <span
          className="absolute rounded-full border border-[color:var(--neon)]/45"
          style={{
            width: ringSize,
            height: ringSize,
            animation: "pulse-ring 2.2s ease-out infinite",
          }}
        />
      )}
      <div
        className="grid place-items-center rounded-full border border-white/15 bg-slate-950/90 backdrop-blur-md"
        style={{
          width: coreSize,
          height: coreSize,
          transform: `scale(${1 + (active ? level * 0.09 : 0)})`,
          transition: "transform 120ms ease-out, box-shadow 120ms ease-out",
          boxShadow: `0 0 ${18 + glow * 46}px color-mix(in oklab, ${accent} ${Math.round(glow * 75)}%, transparent)`,
          animation: "orb-breathe 4.2s ease-in-out infinite",
        }}
      >
        <svg
          width={eyeW}
          height={eyeH}
          viewBox="0 0 56 32"
          fill="none"
          aria-hidden="true"
          style={{
            transform: `scaleY(${eyeScaleY})`,
            transition: "transform 150ms ease",
          }}
        >
          <rect
            x="6"
            y="6"
            width="16"
            height="20"
            rx="8"
            fill={accent}
            style={{ filter: active ? `drop-shadow(0 0 8px ${accent})` : undefined }}
          />
          <rect
            x="34"
            y="6"
            width="16"
            height="20"
            rx="8"
            fill={accent}
            style={{ filter: active ? `drop-shadow(0 0 8px ${accent})` : undefined }}
          />
          <circle cx="14" cy="14" r="3" fill="#ecfeff" opacity={active ? 0.92 : 0.45} />
          <circle cx="42" cy="14" r="3" fill="#ecfeff" opacity={active ? 0.92 : 0.45} />
        </svg>
      </div>
      {/* Orbiting Live Dot that follows the round orb perimeter when active */}
      <div
        className="pointer-events-none absolute rounded-full"
        style={{
          width: ringSize,
          height: ringSize,
          animation: active
            ? `spin ${state === "speaking" ? "2.4s" : "4.2s"} linear infinite`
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

/** Gemini-Live style hands-free conversation with a floating orb & dot that follows you anywhere. */
export function LiveMode({
  open,
  onOpen,
  onClose,
}: {
  open: boolean;
  onOpen?: () => void;
  onClose: () => void;
  hue: number;
}) {
  const [caption, setCaption] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const [pip, setPip] = useState<Window | null>(null);
  const [mini, setMini] = useState(false);
  const onEvent = useCallback((e: LiveEvent) => {
    const t = e.type;
    if (t.includes("output_audio_transcript.delta") && typeof e["delta"] === "string") {
      setSpeaking(true);
      setCaption((c) => (c + e["delta"]).slice(-220));
    } else if (t === "response.created") setCaption("");
    else if (t === "response.done" || t.includes("output_audio_transcript.done"))
      setSpeaking(false);
    else if (t === "input_audio_buffer.speech_started") {
      setSpeaking(false);
      setCaption("");
    }
  }, []);
  const call = useLiveVoice({ onEvent });
  const live = call.status === "connecting" || call.status === "connected";
  const pipRef = useRef<Window | null>(null);

  const closePip = useCallback(() => {
    pipRef.current?.close();
    pipRef.current = null;
    setPip(null);
  }, []);

  const popOut = useCallback(async () => {
    if (desktop()?.setLiveEyeOverlay) {
      desktop()?.setLiveEyeOverlay?.({
        active: true,
        state: speaking ? "speaking" : "listening",
        muted: call.muted,
      });
      return;
    }
    const api = pipApi();
    if (!api || pipRef.current) return;
    try {
      const w = await api.requestWindow({ width: 190, height: 215 });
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
  }, [call.muted, speaking]);

  const exitMini = useCallback(() => {
    desktop()?.setLiveMini?.(false);
    setMini(false);
  }, []);

  /** Clicking the floating orb returns to the full app window. */
  const returnToApp = useCallback(() => {
    if (mini) {
      exitMini();
      onOpen?.();
      return;
    }
    const w = pipRef.current as (Window & { opener?: Window | null }) | null;
    try {
      w?.opener?.focus();
    } catch {
      /* ignore */
    }
    onOpen?.();
  }, [mini, exitMini, onOpen]);

  const start = () => {
    setCaption("");
    call.start();
    // Open the cross-tab Robotic Eyes overlay immediately on user gesture (never minimizes the tab).
    if (pipApi() && !desktop()?.setLiveEyeOverlay) {
      void popOut();
    }
  };
  const end = () => {
    call.stop();
    closePip();
    exitMini();
    desktop()?.setLiveEyeOverlay?.({ active: false });
  };

  // Keep Electron's separate floating Robotic Eyes overlay synced without shrinking or minimizing the main window.
  useEffect(() => {
    const bridge = desktop();
    if (!bridge?.setLiveEyeOverlay) return;
    if (!live) {
      bridge.setLiveEyeOverlay({ active: false });
      return;
    }
    bridge.setLiveEyeOverlay({
      active: true,
      state: speaking ? "speaking" : "listening",
      muted: call.muted,
    });
  }, [live, speaking, call.muted]);

  useEffect(() => {
    if (call.status === "closed") {
      closePip();
      exitMini();
      desktop()?.setLiveEyeOverlay?.({ active: false });
    }
  }, [call.status, closePip, exitMini]);

  const orbState = !live ? "idle" : speaking ? "speaking" : "listening";
  const statusText =
    call.status === "connecting"
      ? "CONNECTING"
      : call.status === "connected"
        ? call.muted
          ? "MUTED"
          : speaking
            ? "SPEAKING"
            : "LISTENING"
        : call.status === "stopping"
          ? "ENDING"
          : "READY";

  const controls = (compact: boolean) => (
    <div className={`flex items-center justify-center ${compact ? "gap-2" : "gap-4"}`}>
      <button
        onClick={() => call.setMuted(!call.muted)}
        disabled={call.status !== "connected"}
        aria-label={call.muted ? "Unmute microphone" : "Mute microphone"}
        className={`grid ${compact ? "size-9" : "size-12"} place-items-center rounded-full border border-border text-muted-foreground transition hover:border-foreground/40 hover:text-foreground disabled:opacity-40`}
      >
        {call.muted ? <MicOff className="size-4" /> : <Mic className="size-4" />}
      </button>
      <button
        onClick={end}
        aria-label="End live"
        className={`grid ${compact ? "size-9" : "size-12"} place-items-center rounded-full border border-destructive/40 text-destructive transition hover:bg-destructive/10`}
      >
        <PhoneOff className="size-4" />
      </button>
    </div>
  );

  const floating = (
    <div className="flex h-screen w-full flex-col items-center justify-center gap-3 bg-background p-2 text-foreground">
      <button
        onClick={returnToApp}
        aria-label="Return to JARVIS"
        title="Click to return to the app"
        className="rounded-full transition hover:opacity-85"
      >
        <MinimalOrb state={orbState} level={speaking ? 0.7 : 0.35} size={132} muted={call.muted} />
      </button>
      <p className="font-mono text-[0.6rem] tracking-[0.3em] text-muted-foreground">{statusText}</p>
      {caption && (
        <p className="max-w-[95%] truncate px-2 text-center text-[0.55rem] text-muted-foreground">
          {caption.slice(-80)}
        </p>
      )}
      {controls(true)}
    </div>
  );

  return (
    <>
      <audio ref={call.audioRef} className="hidden" />
      {pip && createPortal(floating, pip.document.body)}
      {mini && live && <div className="fixed inset-0 z-[95]">{floating}</div>}
      {open && !mini && (
        <div className="fixed inset-0 z-[70] flex flex-col items-center justify-between bg-background p-6">
          <div className="flex w-full items-center justify-between">
            <span className="flex items-center gap-2 font-display text-xs uppercase tracking-[0.28em] text-foreground">
              <Radio className="size-3.5 text-muted-foreground" /> Live
            </span>
            <div className="flex gap-2">
              {live && (pipApi() || desktop()?.setLiveMini) && (
                <button
                  onClick={() => void popOut()}
                  aria-label="Pop out floating orb"
                  title="Pop out floating orb"
                  className="grid size-10 place-items-center rounded-full border border-border text-muted-foreground transition hover:text-foreground"
                >
                  <PictureInPicture2 className="size-4" />
                </button>
              )}
              <button
                onClick={onClose}
                aria-label="Minimise live"
                title={live ? "Keep live running as floating orb" : "Close"}
                className="grid size-10 place-items-center rounded-full border border-border text-muted-foreground transition hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>
          <div className="flex flex-col items-center gap-6">
            <MinimalOrb
              state={orbState}
              level={speaking ? 0.7 : 0.35}
              size={300}
              muted={call.muted}
            />
            <p className="font-mono text-[0.65rem] tracking-[0.35em] text-muted-foreground">
              {statusText}
            </p>
            <p className="min-h-12 max-w-md text-center text-sm text-muted-foreground">
              {caption ||
                (live ? "Just talk — interrupt anytime." : "Tap Go Live to talk hands-free.")}
            </p>
            {call.error && (
              <p role="alert" className="text-sm text-destructive">
                {call.error}
              </p>
            )}
            {call.playbackBlocked && (
              <button
                onClick={call.resumePlayback}
                className="rounded-lg border border-border px-4 py-2 text-xs tracking-[0.14em] uppercase text-muted-foreground transition hover:text-foreground"
              >
                Play voice
              </button>
            )}
          </div>
          <div className="pb-6">
            {live || call.status === "stopping" ? (
              controls(false)
            ) : (
              <button
                onClick={start}
                className="flex items-center gap-2 rounded-lg bg-primary px-8 py-3.5 text-xs font-medium uppercase tracking-[0.2em] text-primary-foreground transition hover:bg-primary/90"
              >
                <Radio className="size-4" /> Go Live
              </button>
            )}
          </div>
        </div>
      )}
      {!open && live && !pip && !mini && (
        <div className="fixed bottom-6 right-6 z-[60] flex items-center gap-2 rounded-full border border-white/15 bg-card/85 p-1.5 pr-3 shadow-[0_0_32px_rgba(56,189,248,0.22)] backdrop-blur-xl">
          <button
            type="button"
            onClick={() => onOpen?.()}
            aria-label="Expand Jarvis Live orb"
            title="Click to return to Jarvis Live"
            className="grid size-12 place-items-center rounded-full transition hover:scale-105"
          >
            <MinimalOrb
              state={orbState}
              level={speaking ? 0.7 : 0.35}
              size={48}
              muted={call.muted}
            />
          </button>
          <div className="flex flex-col text-left">
            <span className="font-mono text-[0.6rem] tracking-[0.22em] text-foreground uppercase">
              LIVE · {statusText}
            </span>
            <span className="text-[0.62rem] text-muted-foreground">Tap orb to expand</span>
          </div>
          {(pipApi() || desktop()?.setLiveMini) && (
            <button
              type="button"
              onClick={() => void popOut()}
              aria-label="Pop out floating orb"
              title="Float over other apps"
              className="grid size-7 place-items-center rounded-full border border-border text-muted-foreground transition hover:text-foreground"
            >
              <PictureInPicture2 className="size-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={end}
            aria-label="End live"
            title="End Live"
            className="grid size-7 place-items-center rounded-full border border-destructive/40 text-destructive transition hover:bg-destructive/10"
          >
            <PhoneOff className="size-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
