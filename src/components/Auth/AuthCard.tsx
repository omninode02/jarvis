import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  MailCheck,
  Plus,
  Shield,
  Trash2,
  UserCheck,
} from "lucide-react";
import type { OperatorProfile } from "@/hooks/useOperatorProfiles";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";

type Mode = "signin" | "signup" | "magic";
type OAuthProvider = "google" | "github";
type OAuthState = "checking" | "ready" | "unconfigured";

type LocalProfilesConfig = {
  profiles: OperatorProfile[];
  activeId: string;
  onSelect: (id: string) => void;
  onCreate: (name: string) => void;
  onDelete?: (id: string) => void;
};

type Props = {
  redirectUrl: string;
  onSuccess: () => void;
  onSkip?: () => void;
  skipLabel?: string;
  initialError?: string | null | undefined;
  localProfiles?: LocalProfilesConfig | undefined;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Map raw auth failures to plain-language actionable guidance. */
function friendlyAuthError(raw: string, mode: Mode): string {
  const msg = raw.toLowerCase();
  if (
    msg.includes("missing oauth secret") ||
    msg.includes("unsupported provider") ||
    msg.includes("provider is not enabled")
  ) {
    return "This OAuth provider isn't configured in Supabase yet. Add its Client ID & Secret in Supabase -> Auth -> Providers (callback: https://girfhwzxuiavuswyekpu.supabase.co/auth/v1/callback), or sign in with Email below.";
  }
  if (msg.includes("redirect") && (msg.includes("not allowed") || msg.includes("invalid"))) {
    return "Redirect URL isn't authorized for OAuth on this domain yet. Sign in with Email + Password or Magic link below.";
  }
  if (msg.includes("otp_expired") || msg.includes("link is invalid or has expired")) {
    return "That sign-in link has expired or was already used. Request a fresh link below.";
  }
  if (msg.includes("access_denied")) {
    return "Sign-in was cancelled. Try again or use Email + Password below.";
  }
  if (msg.includes("signup_disabled") || msg.includes("signups not allowed")) {
    return "New sign-ups are currently restricted for this method. Try Email + Password.";
  }
  if (msg.includes("signups not allowed for otp") || msg.includes("otp_disabled")) {
    return "No account found for that email with Magic link. Switch to the Create tab first, or use Email + Password.";
  }
  if (msg.includes("invalid login credentials")) {
    return mode === "signin"
      ? "Email and password don't match. Check them, or try Forgot? / Magic link."
      : "Email and password don't match. Try signing in instead.";
  }
  if (msg.includes("already registered") || msg.includes("already been registered")) {
    return "An account already exists with this email — switch to Sign in.";
  }
  if (msg.includes("not confirmed") || msg.includes("email_not_confirmed")) {
    return "Your email isn't confirmed yet — open the link in your inbox or resend it below.";
  }
  if (msg.includes("rate limit") || msg.includes("too many") || msg.includes("security purposes")) {
    return "Too many email/auth requests. Wait a minute and try again.";
  }
  if (msg.includes("at least") || msg.includes("weak")) {
    return "Password too short — use at least 6 characters.";
  }
  if (msg.includes("failed to fetch") || msg.includes("networkerror")) {
    return "Network error reaching authentication server. Check your internet connection.";
  }
  return raw || "Authentication failed.";
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.8 9.1-9.2 0-.6-.1-1.1-.2-1.6H12z"
      />
      <path
        fill="#34A853"
        d="M3.7 7.6l3.2 2.3C7.8 8 9.7 6.6 12 6.6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 8.3 2.5 5.1 4.6 3.7 7.6z"
      />
      <path
        fill="#FBBC05"
        d="M12 21.5c2.6 0 4.8-.9 6.4-2.4l-3-2.5c-.8.6-1.9 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1l-3.2 2.4c1.5 3.3 4.8 5.6 8.8 5.6z"
      />
      <path
        fill="#4285F4"
        d="M21.1 12.3c0-.6-.1-1.1-.2-1.6H12v3.9h5.5c-.3 1.4-1.1 2.4-2.1 3l3 2.5c1.8-1.6 2.7-4.1 2.7-7.8z"
      />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0 fill-current" aria-hidden="true">
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" />
    </svg>
  );
}

let cachedExternalProviders: Record<OAuthProvider, OAuthState> | null = null;

/** Read enabled OAuth providers from GoTrue `/auth/v1/settings` without mutating PKCE storage. */
async function fetchExternalProviders(): Promise<Record<OAuthProvider, OAuthState>> {
  if (cachedExternalProviders) return cachedExternalProviders;
  if (typeof window === "undefined") return { google: "unconfigured", github: "unconfigured" };

  const host = window.location.hostname;
  const onLovable = /(?:lovable\.app|lovableproject\.com)$/i.test(host);
  const url = import.meta.env["VITE_SUPABASE_URL"];
  const key = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) {
    return { google: onLovable ? "ready" : "unconfigured", github: "unconfigured" };
  }

  try {
    const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } });
    if (!res.ok) {
      return { google: onLovable ? "ready" : "unconfigured", github: "unconfigured" };
    }
    const data = (await res.json()) as { external?: { google?: boolean; github?: boolean } };
    const result: Record<OAuthProvider, OAuthState> = {
      google: onLovable || data.external?.google ? "ready" : "unconfigured",
      github: data.external?.github ? "ready" : "unconfigured",
    };
    cachedExternalProviders = result;
    return result;
  } catch {
    return { google: onLovable ? "ready" : "unconfigured", github: "unconfigured" };
  }
}

/** Clean Obsidian-glass auth card supporting Google & GitHub OAuth, email/password, confirmation resend, and magic links. */
export function AuthCard({
  redirectUrl,
  onSuccess,
  onSkip,
  skipLabel = "Continue as guest",
  initialError,
  localProfiles,
}: Props) {
  const [newProfileName, setNewProfileName] = useState("");
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [oauthStatus, setOauthStatus] = useState<Record<OAuthProvider, OAuthState>>({
    google: "checking",
    github: "checking",
  });

  useEffect(() => {
    if (initialError) setError(friendlyAuthError(initialError, "signin"));
  }, [initialError]);

  useEffect(() => {
    let active = true;
    void fetchExternalProviders().then((status) => {
      if (active) setOauthStatus(status);
    });
    return () => {
      active = false;
    };
  }, []);

  const switchMode = (nextMode: Mode) => {
    setMode(nextMode);
    setError(null);
    setNotice(null);
    setUnconfirmedEmail(null);
  };

  const submit = async () => {
    const addr = email.trim();
    if (!EMAIL_RE.test(addr)) {
      setError("Enter a valid email address.");
      return;
    }
    if (mode !== "magic" && !password) {
      setError("Enter your password.");
      return;
    }
    if (mode === "signup" && password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);
    setUnconfirmedEmail(null);
    try {
      if (mode === "magic") {
        const { error: otpErr } = await supabase.auth.signInWithOtp({
          email: addr,
          options: { emailRedirectTo: redirectUrl },
        });
        if (otpErr) throw otpErr;
        setNotice(`Sign-in link sent to ${addr}. Open your email on this device to sign in.`);
        toast.success("Magic link sent — check your email.");
        return;
      }

      if (mode === "signup") {
        const { data, error: upErr } = await supabase.auth.signUp({
          email: addr,
          password,
          options: { emailRedirectTo: redirectUrl },
        });
        if (upErr) throw upErr;
        if (!data.session) {
          setNotice(
            `Confirmation link sent to ${addr}. Open it to activate your account, then sign in.`,
          );
          toast.success("Check your email to confirm your account.");
          return;
        }
      } else {
        const { error: inErr } = await supabase.auth.signInWithPassword({
          email: addr,
          password,
        });
        if (inErr) throw inErr;
      }

      onSuccess();
    } catch (err) {
      const raw = err instanceof Error ? err.message : "Authentication failed.";
      if (/not confirmed|email_not_confirmed/i.test(raw)) {
        setUnconfirmedEmail(addr);
      }
      const msg = friendlyAuthError(raw, mode);
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const resendConfirmation = async () => {
    const addr = (unconfirmedEmail ?? email).trim();
    if (!EMAIL_RE.test(addr)) return;
    setBusy(true);
    setError(null);
    try {
      const { error: resErr } = await supabase.auth.resend({
        type: "signup",
        email: addr,
        options: { emailRedirectTo: redirectUrl },
      });
      if (resErr) throw resErr;
      setNotice(`Verification link re-sent to ${addr}. Check your inbox (and spam folder).`);
      toast.success("Confirmation email resent.");
    } catch (err) {
      const raw = err instanceof Error ? err.message : "Failed to resend confirmation email.";
      setError(friendlyAuthError(raw, mode));
    } finally {
      setBusy(false);
    }
  };

  const startOAuth = async (provider: OAuthProvider) => {
    setError(null);
    setUnconfirmedEmail(null);
    const host = window.location.hostname;
    if (provider === "google" && /(?:lovable\.app|lovableproject\.com)$/i.test(host)) {
      setBusy(true);
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: redirectUrl,
      });
      if (result.error) {
        setBusy(false);
        setError("Google sign-in failed. Try again or use email below.");
        toast.error("Google sign-in failed. Try again.");
        return;
      }
      if (result.redirected) return;
      onSuccess();
      return;
    }

    setBusy(true);
    const { data, error: oauthErr } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: redirectUrl },
    });
    if (oauthErr) {
      setBusy(false);
      const msg = friendlyAuthError(oauthErr.message || "", mode);
      setError(msg);
      toast.error("Use Email + Password or Magic link below.");
      return;
    }
    if (!data?.url) {
      setBusy(false);
      onSuccess();
    }
  };

  const forgot = async () => {
    const addr = email.trim();
    if (!addr || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(addr)) {
      setError("Enter a valid email first, then click Forgot?");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { error: reErr } = await supabase.auth.resetPasswordForEmail(addr, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (reErr) throw reErr;
      setNotice(`If an account exists for ${addr}, a password reset link is on its way.`);
      toast.success("Reset link sent — check your email.");
    } catch {
      setError("Couldn't send the reset link right now.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel w-full p-6">
      <div className="mb-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-white/12 bg-white/[0.04]">
            <Shield className="size-4 text-[color:var(--neon)]" />
          </span>
          <div>
            <h1 className="font-display text-base font-semibold tracking-tight text-foreground">
              Sign in to Jarvis
            </h1>
            <p className="text-xs text-muted-foreground">
              Sync history, settings &amp; reminders across devices
            </p>
          </div>
        </div>
      </div>

      {notice ? (
        <div className="space-y-4 py-2">
          <div className="flex items-start gap-3 rounded-xl border border-white/12 bg-white/[0.04] p-3.5 text-xs leading-relaxed text-foreground/90">
            <MailCheck className="mt-0.5 size-4 shrink-0 text-[color:var(--neon)]" />
            <p>{notice}</p>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="w-full rounded-xl border border-border bg-white/[0.03] py-2.5 text-xs font-medium text-muted-foreground transition hover:border-white/25 hover:text-foreground"
          >
            Back to sign in
          </button>
        </div>
      ) : (
        <div className="space-y-3.5">
          {(oauthStatus.google === "ready" || oauthStatus.github === "ready") && (
            <>
              <div
                className={`grid gap-2 ${
                  oauthStatus.google === "ready" && oauthStatus.github === "ready"
                    ? "grid-cols-2"
                    : "grid-cols-1"
                }`}
              >
                {oauthStatus.google === "ready" && (
                  <button
                    type="button"
                    onClick={() => void startOAuth("google")}
                    disabled={busy}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.05] px-3 text-xs font-medium text-foreground transition hover:border-white/30 hover:bg-white/[0.09] disabled:opacity-50"
                  >
                    <GoogleIcon />
                    <span>Google</span>
                  </button>
                )}
                {oauthStatus.github === "ready" && (
                  <button
                    type="button"
                    onClick={() => void startOAuth("github")}
                    disabled={busy}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.05] px-3 text-xs font-medium text-foreground transition hover:border-white/30 hover:bg-white/[0.09] disabled:opacity-50"
                  >
                    <GitHubIcon />
                    <span>GitHub</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3 text-[0.65rem] text-muted-foreground">
                <span className="h-px flex-1 bg-border" />
                <span>or with email</span>
                <span className="h-px flex-1 bg-border" />
              </div>
            </>
          )}

          <div className="grid grid-cols-3 rounded-xl border border-border bg-black/30 p-0.5">
            {(
              [
                { id: "signin", label: "Sign in" },
                { id: "magic", label: "Magic link" },
                { id: "signup", label: "Create" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => switchMode(tab.id)}
                className={`rounded-lg py-1.5 text-xs font-medium transition ${
                  mode === tab.id
                    ? "bg-white/[0.1] text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <form
            className="space-y-2.5"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              aria-label="Email address"
              className="h-10 w-full rounded-xl border border-input bg-white/[0.04] px-3.5 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus:border-white/30"
            />

            {mode !== "magic" && (
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === "signup" ? "Create password (min 6 chars)" : "Password"}
                  aria-label="Password"
                  className="h-10 w-full rounded-xl border border-input bg-white/[0.04] px-3.5 pr-24 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus:border-white/30"
                />
                <div className="absolute inset-y-0 right-1.5 flex items-center gap-1">
                  {mode === "signin" && (
                    <button
                      type="button"
                      onClick={() => void forgot()}
                      disabled={busy}
                      className="rounded-md px-1.5 py-1 text-[0.65rem] text-muted-foreground transition hover:text-foreground disabled:opacity-40"
                    >
                      Forgot?
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    className="grid size-8 place-items-center rounded-lg text-muted-foreground transition hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="space-y-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs leading-relaxed text-destructive"
              >
                <p>{error}</p>
                {unconfirmedEmail && (
                  <button
                    type="button"
                    onClick={() => void resendConfirmation()}
                    disabled={busy}
                    className="rounded-lg border border-white/15 bg-black/30 px-2.5 py-1 text-[0.68rem] font-medium text-foreground transition hover:bg-black/50"
                  >
                    Resend confirmation email
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-foreground text-xs font-semibold text-background transition hover:opacity-90 disabled:opacity-50"
            >
              {busy && <Loader2 className="size-3.5 animate-spin" />}
              {mode === "magic"
                ? "Send sign-in link"
                : mode === "signup"
                  ? "Create account"
                  : "Sign in"}
            </button>
          </form>

          {localProfiles && (
            <div className="space-y-2.5 rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[0.65rem] tracking-wider text-[color:var(--neon)] uppercase">
                  Instant Local Profiles (Isolated History)
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {localProfiles.profiles.map((p) => {
                  const active = p.id === localProfiles.activeId;
                  return (
                    <div
                      key={p.id}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs transition ${
                        active
                          ? "border-[color:var(--neon)]/60 bg-[color:var(--neon)]/15 text-foreground"
                          : "border-white/10 bg-white/[0.03] text-muted-foreground hover:border-white/25 hover:text-foreground"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => localProfiles.onSelect(p.id)}
                        className="inline-flex items-center gap-1.5"
                      >
                        {active && <UserCheck className="size-3 text-[color:var(--neon)]" />}
                        <span>{p.name}</span>
                      </button>
                      {p.id !== "default" && localProfiles.onDelete && (
                        <button
                          type="button"
                          onClick={() => localProfiles.onDelete?.(p.id)}
                          aria-label={`Delete ${p.name} profile`}
                          className="ml-0.5 rounded p-0.5 text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="size-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newProfileName}
                  onChange={(e) => setNewProfileName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && newProfileName.trim()) {
                      e.preventDefault();
                      localProfiles.onCreate(newProfileName);
                      setNewProfileName("");
                    }
                  }}
                  placeholder="New profile name (e.g. Alex)"
                  aria-label="New local profile name"
                  className="h-8 min-w-0 flex-1 rounded-lg border border-input bg-white/[0.04] px-2.5 text-xs text-foreground outline-none placeholder:text-muted-foreground focus:border-white/30"
                />
                <button
                  type="button"
                  disabled={!newProfileName.trim()}
                  onClick={() => {
                    if (!newProfileName.trim()) return;
                    localProfiles.onCreate(newProfileName);
                    setNewProfileName("");
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/15 bg-white/[0.06] px-2.5 text-xs font-medium text-foreground transition hover:border-white/30 disabled:opacity-40"
                >
                  <Plus className="size-3" />
                  Create
                </button>
              </div>
            </div>
          )}

          {onSkip && (
            <button
              type="button"
              onClick={onSkip}
              className="flex w-full items-center justify-center gap-1.5 pt-1 text-xs text-muted-foreground transition hover:text-foreground"
            >
              <ArrowLeft className="size-3" />
              {skipLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
