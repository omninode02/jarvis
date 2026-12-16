import { Link } from "@tanstack/react-router";
import {
  Volume2,
  VolumeX,
  Settings,
  LogIn,
  LogOut,
  Radio,
  PanelLeft,
  PictureInPicture2,
  Hand,
} from "lucide-react";

type Props = {
  assistantName: string;
  voiceOn: boolean;
  onToggleVoice: () => void;
  onOpenSettings?: () => void;
  onOpenLeftDrawer?: () => void;
  signedIn: boolean;
  accountLabel?: string | undefined;
  onSignIn: () => void;
  onSignOut: () => void;
  onLive?: () => void;
  onPopout?: () => void;
  popoutActive?: boolean | undefined;
  onToggleGesture?: (() => void) | undefined;
  gestureActive?: boolean | undefined;
};

export function Header({
  assistantName,
  voiceOn,
  onToggleVoice,
  onOpenSettings,
  onOpenLeftDrawer,
  signedIn,
  accountLabel,
  onSignIn,
  onSignOut,
  onLive,
  onPopout,
  popoutActive = false,
  onToggleGesture,
  gestureActive = false,
}: Props) {
  const initials = assistantName.toUpperCase().split("").join(".") + ".";

  const pillBtn =
    "flex items-center gap-1.5 rounded-full border border-border bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-muted-foreground backdrop-blur-md transition hover:border-white/25 hover:bg-white/[0.07] hover:text-foreground";

  return (
    <header className="flex items-center justify-between gap-2 px-1 py-3 sm:px-2">
      <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
        <button
          type="button"
          onClick={onOpenSettings}
          title="Open system settings"
          aria-label="Open system settings"
          className="grid size-9 shrink-0 place-items-center rounded-xl border border-border bg-white/[0.04] text-foreground backdrop-blur-md transition hover:border-white/25 hover:bg-white/[0.08]"
        >
          <Settings className="size-4 text-[color:var(--neon)]" />
        </button>
        {onOpenLeftDrawer && (
          <button
            type="button"
            onClick={onOpenLeftDrawer}
            title="Live Diagnostics"
            aria-label="Open live diagnostics"
            className={`${pillBtn} xl:hidden`}
          >
            <PanelLeft className="size-3.5 text-[color:var(--neon)]" />
            <span className="hidden sm:inline">Diagnostics</span>
          </button>
        )}
        <div className="min-w-0 pl-1">
          <h1 className="truncate font-display text-sm font-semibold tracking-[0.14em] text-foreground sm:text-base">
            <Link
              to="/"
              title="Back to J.A.R.V.I.S. Overview"
              className="inline-flex items-baseline gap-1 transition hover:text-[color:var(--neon)]"
            >
              {initials} <span className="font-medium text-muted-foreground">AI</span>
            </Link>
          </h1>
        </div>
        <span className="ml-1 hidden rounded-full border border-border bg-white/[0.03] px-2.5 py-0.5 font-mono text-[0.62rem] text-muted-foreground md:inline">
          v5.75
        </span>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2">
        {onToggleGesture && (
          <button
            type="button"
            onClick={onToggleGesture}
            title={
              gestureActive ? "Stop Python hand-gesture camera" : "Start Python hand-gesture camera"
            }
            aria-label={gestureActive ? "Stop hand-gesture camera" : "Start hand-gesture camera"}
            className={
              gestureActive
                ? "flex items-center gap-1.5 rounded-full border border-[color:var(--neon)]/60 bg-[color:var(--neon)]/20 px-3 py-1.5 text-xs font-medium text-foreground transition"
                : pillBtn
            }
          >
            <Hand className="size-3.5 text-[color:var(--neon)]" />
            <span className="hidden sm:inline">{gestureActive ? "Gestures On" : "Gestures"}</span>
          </button>
        )}
        {onPopout && (
          <button
            type="button"
            onClick={onPopout}
            title="Pop out floating Jarvis over other windows and browser tabs"
            aria-label="Pop out floating Jarvis"
            className={
              popoutActive
                ? "flex items-center gap-1.5 rounded-full border border-[color:var(--neon)]/60 bg-[color:var(--neon)]/20 px-3 py-1.5 text-xs font-medium text-foreground transition"
                : pillBtn
            }
          >
            <PictureInPicture2 className="size-3.5 text-[color:var(--neon)]" />
            <span className="hidden sm:inline">Pop Out</span>
          </button>
        )}
        {onLive && (
          <button
            type="button"
            onClick={onLive}
            aria-label="Start Jarvis Live"
            className="flex items-center gap-1.5 rounded-full border border-[color:var(--neon)]/40 bg-[color:var(--neon)]/10 px-3 py-1.5 text-xs font-medium text-foreground transition hover:border-[color:var(--neon)]/70 hover:bg-[color:var(--neon)]/20"
          >
            <Radio className="size-3.5 text-[color:var(--neon)]" />
            <span className="hidden sm:inline">Live</span>
          </button>
        )}
        <button
          type="button"
          onClick={onToggleVoice}
          aria-label={voiceOn ? "Turn voice off" : "Turn voice on"}
          className={
            voiceOn
              ? "flex items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-foreground transition hover:border-white/30"
              : pillBtn
          }
        >
          {voiceOn ? (
            <Volume2 className="size-3.5 text-[color:var(--neon)]" />
          ) : (
            <VolumeX className="size-3.5 text-muted-foreground" />
          )}
          <span className="hidden sm:inline">Voice {voiceOn ? "On" : "Off"}</span>
        </button>
        {signedIn ? (
          <button
            type="button"
            onClick={onSignOut}
            title={accountLabel ? `Signed in as ${accountLabel} — click to sign out` : "Sign out"}
            aria-label="Sign out"
            className={pillBtn}
          >
            <span className="grid size-4 shrink-0 place-items-center rounded-full bg-[color:var(--neon)]/20 font-mono text-[0.6rem] font-semibold text-[color:var(--neon)] uppercase">
              {accountLabel?.[0] ?? "U"}
            </span>
            <span className="hidden max-w-[8rem] truncate md:inline">
              {accountLabel?.split("@")[0] ?? "Account"}
            </span>
            <LogOut className="size-3.5 text-muted-foreground" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onSignIn}
            aria-label="Sign in"
            className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-foreground transition hover:border-white/30 hover:bg-white/[0.1]"
          >
            <LogIn className="size-3.5 text-[color:var(--neon)]" />
            <span>Sign in</span>
          </button>
        )}
      </div>
    </header>
  );
}
