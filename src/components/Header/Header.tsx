import { Link } from "@tanstack/react-router";
import { Command, Hand, Settings, LogIn, LogOut, PanelLeft, Smartphone } from "lucide-react";
import { HAS_EXTERNAL_MOBILE_DOWNLOAD, MOBILE_DOWNLOAD_URL } from "@/lib/download";

type Props = {
  assistantName: string;
  onOpenSettings?: () => void;
  onOpenLeftDrawer?: () => void;
  onOpenCommandPalette?: () => void;
  isDesktop?: boolean;
  gestureActive?: boolean;
  onToggleGesture?: () => void;
  signedIn: boolean;
  accountLabel?: string | undefined;
  onSignIn: () => void;
  onSignOut: () => void;
};

export function Header({
  assistantName,
  onOpenSettings,
  onOpenLeftDrawer,
  onOpenCommandPalette,
  isDesktop = false,
  gestureActive = false,
  onToggleGesture,
  signedIn,
  accountLabel,
  onSignIn,
  onSignOut,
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
        <span className="ml-1 hidden items-center gap-1.5 rounded-full border border-[color:var(--neon)]/30 bg-[color:var(--neon)]/10 px-2.5 py-0.5 font-mono text-[0.62rem] font-medium text-[color:var(--neon)] md:inline-flex">
          <span className="size-1.5 rounded-full bg-[color:var(--neon)] shadow-[0_0_6px_var(--neon)]" />
          v6.0 · OS
        </span>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2">
        {onOpenCommandPalette && (
          <button
            type="button"
            onClick={onOpenCommandPalette}
            title="Stark Command Palette (Ctrl+K)"
            aria-label="Open Stark Command Palette"
            className={pillBtn}
          >
            <Command className="size-3.5 text-[color:var(--neon)]" />
            <span className="hidden md:inline">Protocols</span>
            <kbd className="hidden rounded border border-white/15 bg-white/[0.04] px-1 py-0.2 font-mono text-[0.58rem] text-muted-foreground lg:inline">
              ⌘K
            </kbd>
          </button>
        )}
        {isDesktop && onToggleGesture && (
          <button
            type="button"
            onClick={onToggleGesture}
            title={
              gestureActive
                ? "Hand Gestures Active — click to disable"
                : "Enable Webcam Hand Gestures (Desktop)"
            }
            aria-label="Toggle webcam hand gestures"
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium backdrop-blur-md transition ${
              gestureActive
                ? "border-emerald-400/50 bg-emerald-400/15 text-emerald-200 shadow-[0_0_16px_-4px_rgba(52,211,153,0.65)]"
                : "border-border bg-white/[0.03] text-muted-foreground hover:border-white/25 hover:bg-white/[0.07] hover:text-foreground"
            }`}
          >
            <Hand
              className={`size-3.5 ${gestureActive ? "text-emerald-300" : "text-[color:var(--neon)]"}`}
            />
            <span className="hidden md:inline">{gestureActive ? "Gestures On" : "Gestures"}</span>
          </button>
        )}
        {!isDesktop &&
          (HAS_EXTERNAL_MOBILE_DOWNLOAD ? (
            <a
              href={MOBILE_DOWNLOAD_URL}
              target="_blank"
              rel="noopener noreferrer"
              title="Download Mobile Edition"
              aria-label="Download Mobile Edition"
              className={pillBtn}
            >
              <Smartphone className="size-3.5 text-[color:var(--neon)]" />
              <span className="hidden md:inline">Mobile</span>
            </a>
          ) : (
            <Link
              to="/mobile"
              title="Get Mobile Edition (Android & iOS)"
              aria-label="Get Mobile Edition"
              className={pillBtn}
            >
              <Smartphone className="size-3.5 text-[color:var(--neon)]" />
              <span className="hidden md:inline">Mobile</span>
            </Link>
          ))}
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
