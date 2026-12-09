import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Mic, MicOff, PhoneOff, PictureInPicture2, Radio, X } from "lucide-react";
import { useLiveVoice, type LiveEvent } from "@/hooks/use-live-voice";
import type { OrbState } from "@/hooks/useVoice";

type DesktopBridge = { setLiveMini?: (on: boolean) => void };
type PipApi = { requestWindow: (o: { width: number; height: number }) => Promise<Window> };

function desktop(): DesktopBridge | undefined {
  return (window as unknown as { jarvisDesktop?: DesktopBridge }).jarvisDesktop;
}
function pipApi(): PipApi | undefined {
  return (window as unknown as { documentPictureInPicture?: PipApi }).documentPictureInPicture;
}

/** A quiet, minimalist orb: one soft-glowing circle that breathes with the voice. */
function MinimalOrb({ state, level, size }: { state: OrbState; level: number; size: number }) {
  const active = state === "listening" || state === "speaking";
  const glow = active ? 0.3 + level * 0.4 : 0.1;
  return (
    <div className="relative grid select-none place-items-center" style={{ width: size, height: size }}>
      {active && (
        <span
          className="absolute rounded-full border border-border"
          style={{ inset: 2, animation: "pulse-ring 2.2s ease-out infinite" }}
        />
      )}
      <div
        className="rounded-full border border-border bg-card/40"
        style={{
          width: size * 0.42,
          height: size * 0.42,
          transform: `scale(${1 + level * 0.09})`,
          transition: "transform 120ms ease-out, box-shadow 120ms ease-out",
          boxShadow: `0 0 ${16 + glow * 42}px color-mix(in oklab, var(--primary) ${Math.round(glow * 70)}%, transparent)`,
          animation: "orb-breathe 4.6s ease-in-out infinite",
        }}
      />
      <span
        className="absolute rounded-full"
        style={{ width: 5, height: 5, background: "var(--primary)", opacity: active ? 0.9 : 0.35, transition: "opacity 120ms linear" }}
      />
    </div>
  );
}

/** Gemini-Live style hands-free conversation with a floating orb that stays on top of other apps. */
export function LiveMode({ open, onClose }: { open: boolean; onClose: () => void; hue: number }) {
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
    else if (t === "response.done" || t.includes("output_audio_transcript.done")) setSpeaking(false);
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
    const bridge = desktop();
    if (bridge?.setLiveMini) {
      bridge.setLiveMini(true);
      setMini(true);
      return;
    }
    const api = pipApi();
    if (!api || pipRef.current) return;
    try {
      const w = await api.requestWindow({ width: 240, height: 300 });
      for (const sheet of Array.from(document.styleSheets)) {
        try {
          const css = Array.from(sheet.cssRules).map((r) => r.cssText).join("\n");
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
  }, []);

  const exitMini = useCallback(() => {
    desktop()?.setLiveMini?.(false);
    setMini(false);
  }, []);

  /** Clicking the floating orb returns to the full app window. */
  const returnToApp = useCallback(() => {
    if (mini) {
      exitMini();
      return;
    }
    const w = pipRef.current as (Window & { opener?: Window | null }) | null;
    try {
      w?.opener?.focus();
    } catch {
      /* ignore */
    }
  }, [mini, exitMini]);

  const start = () => {
    setCaption("");
    call.start();
    void popOut();
  };
  const end = () => {
    call.stop();
    closePip();
    exitMini();
  };

  // Desktop app: shrink to a floating always-on-top orb when focus leaves.
  // Browser: open the picture-in-picture orb automatically if it isn't open yet.
  useEffect(() => {
    if (!live) return;
    const onBlur = () => {
      if (desktop()?.setLiveMini) {
        desktop()?.setLiveMini?.(true);
        setMini(true);
        return;
      }
      if (pipApi() && !pipRef.current) void popOut();
    };
    window.addEventListener("blur", onBlur);
    return () => window.removeEventListener("blur", onBlur);
  }, [live, popOut]);

  useEffect(() => {
    if (call.status === "closed") {
      closePip();
      exitMini();
    }
  }, [call.status, closePip, exitMini]);

  const orbState = !live ? "idle" : speaking ? "speaking" : "listening";
  const statusText =
    call.status === "connecting" ? "CONNECTING" : call.status === "connected" ? (call.muted ? "MUTED" : speaking ? "SPEAKING" : "LISTENING") : call.status === "stopping" ? "ENDING" : "READY";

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
        className="rounded-full transition hover:opacity-80"
      >
        <MinimalOrb state={orbState} level={speaking ? 0.7 : 0.3} size={140} />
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
      {mini && live && <div className="fixed inset-0 z-[80]">{floating}</div>}
      {open && !mini && (
        <div className="fixed inset-0 z-[70] flex flex-col items-center justify-between bg-background p-6">
          <div className="flex w-full items-center justify-between">
            <span className="flex items-center gap-2 font-display text-xs uppercase tracking-[0.28em] text-foreground">
              <Radio className="size-3.5 text-muted-foreground" /> Live
            </span>
            <div className="flex gap-2">
              {live && (pipApi() || desktop()?.setLiveMini) && (
                <button onClick={() => void popOut()} aria-label="Pop out floating orb" title="Pop out floating orb" className="grid size-10 place-items-center rounded-full border border-border text-muted-foreground transition hover:text-foreground">
                  <PictureInPicture2 className="size-4" />
                </button>
              )}
              <button onClick={() => { if (!live) onClose(); else onClose(); }} aria-label="Minimise live" title={live ? "Keep live running in background" : "Close"} className="grid size-10 place-items-center rounded-full border border-border text-muted-foreground transition hover:text-foreground">
                <X className="size-4" />
              </button>
            </div>
          </div>
          <div className="flex flex-col items-center gap-6">
            <MinimalOrb state={orbState} level={speaking ? 0.7 : 0.3} size={300} />
            <p className="font-mono text-[0.65rem] tracking-[0.35em] text-muted-foreground">{statusText}</p>
            <p className="min-h-12 max-w-md text-center text-sm text-muted-foreground">{caption || (live ? "Just talk — interrupt anytime." : "Tap Go Live to talk hands-free.")}</p>
            {call.error && <p role="alert" className="text-sm text-destructive">{call.error}</p>}
            {call.playbackBlocked && (
              <button onClick={call.resumePlayback} className="rounded-lg border border-border px-4 py-2 text-xs tracking-[0.14em] uppercase text-muted-foreground transition hover:text-foreground">Play voice</button>
            )}
          </div>
          <div className="pb-6">
            {live || call.status === "stopping" ? (
              controls(false)
            ) : (
              <button onClick={start} className="flex items-center gap-2 rounded-lg bg-primary px-8 py-3.5 text-xs font-medium uppercase tracking-[0.2em] text-primary-foreground transition hover:bg-primary/90">
                <Radio className="size-4" /> Go Live
              </button>
            )}
          </div>
        </div>
      )}
      {!open && live && !pip && !mini && (
        <button onClick={() => void popOut()} className="fixed bottom-6 right-6 z-[60] flex items-center gap-2 rounded-lg border border-border bg-card/70 px-4 py-2 font-mono text-[0.65rem] tracking-widest text-muted-foreground backdrop-blur" aria-label="Jarvis live is on">
          <Radio className="size-4" /> LIVE · {statusText}
        </button>
      )}
    </>
  );
}
