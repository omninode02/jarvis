import { useState } from "react";
import { Maximize2, Mic, MicOff, Send, Sparkles, X } from "lucide-react";
import { Orb } from "@/components/Orb/Orb";
import { LLM_PORTALS, siteLabel, siteUrl } from "@/services/automation";
import type { OrbState } from "@/hooks/useVoice";

type Props = {
  orbState: OrbState;
  hue: number;
  level: number;
  listening: boolean;
  busy: boolean;
  lastReply: string;
  shortcutLabel: string;
  isDesktop: boolean;
  onToggleMic: () => void;
  onSendCommand: (cmd: string) => void;
  onLaunchSite: (label: string, url: string) => void;
  onExpand: () => void;
  onClosePopout: () => void;
};

/** Compact always-on-top Pop-Out HUD (Electron floating window or Browser Picture-in-Picture). */
export function FloatingPopout({
  orbState,
  hue,
  level,
  listening,
  busy,
  lastReply,
  shortcutLabel,
  isDesktop,
  onToggleMic,
  onSendCommand,
  onLaunchSite,
  onExpand,
  onClosePopout,
}: Props) {
  const [draft, setDraft] = useState("");

  const send = () => {
    const clean = draft.trim();
    if (!clean) return;
    setDraft("");
    onSendCommand(clean);
  };

  return (
    <div className="flex h-full min-h-screen w-full flex-col justify-between bg-[#05060f] p-3 text-foreground select-none">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles className="size-3.5 text-[color:var(--neon)]" />
          <span className="font-display text-[0.7rem] font-semibold tracking-[0.16em] uppercase">
            J.A.R.V.I.S.
          </span>
          <span className="rounded border border-white/15 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[0.55rem] text-muted-foreground">
            {shortcutLabel}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onExpand}
            title="Expand full Jarvis window"
            aria-label="Expand full Jarvis window"
            className="grid size-6 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-muted-foreground transition hover:border-white/25 hover:text-foreground"
          >
            <Maximize2 className="size-3" />
          </button>
          <button
            type="button"
            onClick={onClosePopout}
            title={isDesktop ? "Hide to system tray" : "Close pop-out window"}
            aria-label={isDesktop ? "Hide to system tray" : "Close pop-out window"}
            className="grid size-6 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-muted-foreground transition hover:border-white/25 hover:text-destructive"
          >
            <X className="size-3" />
          </button>
        </div>
      </div>

      <div className="my-1 flex flex-col items-center">
        <button
          type="button"
          onClick={onToggleMic}
          title={listening ? "Stop voice listening" : `Activate voice (${shortcutLabel})`}
          aria-label={listening ? "Stop voice listening" : "Activate voice"}
          className="relative grid place-items-center rounded-full transition hover:scale-105"
        >
          <Orb state={orbState} hue={hue} level={level} speed={1} size={118} bloom={0.85} />
        </button>
        <div className="mt-1 flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMic}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[0.68rem] font-medium transition ${
              listening
                ? "border-[color:var(--neon)] bg-[color:var(--neon)]/20 text-foreground"
                : "border-white/15 bg-white/[0.05] text-foreground/90 hover:border-white/30"
            }`}
          >
            {listening ? <MicOff className="size-3 text-[color:var(--neon)]" /> : <Mic className="size-3 text-[color:var(--neon)]" />}
            {listening ? "Listening..." : busy ? "Thinking..." : "Tap or " + shortcutLabel}
          </button>
        </div>
        {lastReply && (
          <p className="mt-2 line-clamp-2 w-full rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-center text-[0.68rem] leading-snug text-foreground/85">
            {lastReply}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <div>
          <p className="mb-1 text-[0.55rem] font-medium tracking-[0.16em] text-muted-foreground uppercase">
            Quick Switch Apps & LLMs
          </p>
          <div className="grid grid-cols-3 gap-1">
            {LLM_PORTALS.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => onLaunchSite(siteLabel(key), siteUrl(key))}
                className="truncate rounded-lg border border-white/12 bg-white/[0.04] px-1.5 py-1 text-[0.64rem] font-medium text-foreground/85 transition hover:border-[color:var(--neon)]/50 hover:bg-white/[0.08]"
              >
                {siteLabel(key)}
              </button>
            ))}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] p-1"
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder='Try "open Gemini" or ask...'
            aria-label="Quick command"
            className="min-w-0 flex-1 bg-transparent px-2 py-1 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            aria-label="Send command"
            className="grid size-7 shrink-0 place-items-center rounded-lg bg-[color:var(--neon)] text-black transition hover:opacity-90 disabled:opacity-40"
          >
            <Send className="size-3" />
          </button>
        </form>
      </div>
    </div>
  );
}
