import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  Cloud,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  MailCheck,
  Shield,
  Trash2,
  UserCheck,
} from "lucide-react";
import type { AccountAuthResult, OperatorProfile } from "@/hooks/useOperatorProfiles";
import { supabase } from "@/integrations/supabase/client";

type LocalMode = "signin" | "create";
type CloudMode = "signin" | "signup";

type LocalProfilesConfig = {
  profiles: OperatorProfile[];
  activeId: string;
  onSelect: (id: string) => void;
  onSignInAccount?: (name: string, password: string) => Promise<AccountAuthResult>;
  onCreateAccount?: (name: string, password: string) => Promise<AccountAuthResult>;
  onCreate?: (name: string) => void;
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

function friendlyCloudAuthError(raw: string, mode: CloudMode): string {
  const msg = raw.toLowerCase();
  if (msg.includes("invalid login credentials")) {
    return mode === "signin"
      ? "Email and password don't match. Check them or use Forgot?."
      : "Email and password don't match. Try signing in instead.";
  }
  if (msg.includes("already registered") || msg.includes("already been registered")) {
    return "An account already exists with this email — switch to Sign in.";
  }
  if (msg.includes("not confirmed") || msg.includes("email_not_confirmed")) {
    return "Your email isn't confirmed yet — open the confirmation link in your email or disable email confirmation in Supabase.";
  }
  if (msg.includes("rate limit") || msg.includes("too many") || msg.includes("security purposes")) {
    return "Too many auth requests. Wait a minute or use a Username + Password account above.";
  }
  if (msg.includes("at least") || msg.includes("weak")) {
    return "Password too short — use at least 6 characters.";
  }
  if (msg.includes("failed to fetch") || msg.includes("networkerror")) {
    return "Network error reaching cloud auth. Use Username + Password above for offline access.";
  }
  return raw || "Authentication failed.";
}

/**
 * Auth card centered on isolated Username + Password accounts (zero overlap between users,
 * 100% offline-capable), with optional Email + Password cloud sync as a secondary method.
 */
export function AuthCard({
  redirectUrl,
  onSuccess,
  onSkip,
  skipLabel = "Continue to Jarvis",
  initialError,
  localProfiles,
}: Props) {
  const [localMode, setLocalMode] = useState<LocalMode>("signin");
  const [username, setUsername] = useState("");
  const [localPassword, setLocalPassword] = useState("");
  const [showLocalPassword, setShowLocalPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localBusy, setLocalBusy] = useState(false);

  const [showCloud, setShowCloud] = useState(!localProfiles);
  const [cloudMode, setCloudMode] = useState<CloudMode>("signin");
  const [email, setEmail] = useState("");
  const [cloudPassword, setCloudPassword] = useState("");
  const [showCloudPassword, setShowCloudPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(initialError ?? null);

  useEffect(() => {
    if (initialError) {
      setError(friendlyCloudAuthError(initialError, "signin"));
      setShowCloud(true);
    }
  }, [initialError]);

  const submitLocal = async () => {
    if (!localProfiles) return;
    setLocalError(null);
    setLocalBusy(true);
    try {
      if (localMode === "create") {
        if (localProfiles.onCreateAccount) {
          const res = await localProfiles.onCreateAccount(username, localPassword);
          if (!res.ok) {
            setLocalError(res.error);
            return;
          }
          setUsername("");
          setLocalPassword("");
          onSuccess();
          return;
        }
        localProfiles.onCreate?.(username);
        onSuccess();
        return;
      }

      if (localProfiles.onSignInAccount) {
        const res = await localProfiles.onSignInAccount(username, localPassword);
        if (!res.ok) {
          setLocalError(res.error);
          return;
        }
        setUsername("");
        setLocalPassword("");
        onSuccess();
      }
    } finally {
      setLocalBusy(false);
    }
  };

  const submitCloud = async () => {
    const addr = email.trim();
    if (!EMAIL_RE.test(addr)) {
      setError("Enter a valid email address.");
      return;
    }
    if (!cloudPassword) {
      setError("Enter your password.");
      return;
    }
    if (cloudMode === "signup" && cloudPassword.length < 6) {
      setError("Cloud password must be at least 6 characters.");
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (cloudMode === "signup") {
        const { data, error: upErr } = await supabase.auth.signUp({
          email: addr,
          password: cloudPassword,
          options: { emailRedirectTo: redirectUrl },
        });
        if (upErr) throw upErr;
        if (!data.session) {
          setNotice(
            `Account created for ${addr}. Check your email to confirm, or use Username + Password above for instant access.`,
          );
          toast.success("Cloud account created.");
          return;
        }
      } else {
        const { error: inErr } = await supabase.auth.signInWithPassword({
          email: addr,
          password: cloudPassword,
        });
        if (inErr) throw inErr;
      }
      onSuccess();
    } catch (err) {
      const raw = err instanceof Error ? err.message : "Authentication failed.";
      const msg = friendlyCloudAuthError(raw, cloudMode);
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const forgotCloud = async () => {
    const addr = email.trim();
    if (!EMAIL_RE.test(addr)) {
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
      toast.success("Reset link sent.");
    } catch {
      setError("Couldn't send the reset link right now.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel w-full p-6">
      <div className="mb-4 flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-white/12 bg-white/[0.04]">
          <Shield className="size-4 text-[color:var(--neon)]" />
        </span>
        <div>
          <h1 className="font-display text-base font-semibold tracking-tight text-foreground">
            J.A.R.V.I.S. Accounts
          </h1>
          <p className="text-xs text-muted-foreground">
            Each user gets their own private name, password &amp; isolated history
          </p>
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
        <div className="space-y-4">
          {localProfiles && (
            <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
              <div className="grid grid-cols-2 rounded-xl border border-border bg-black/30 p-0.5">
                {(
                  [
                    { id: "signin", label: "Sign in" },
                    { id: "create", label: "Create Account" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setLocalMode(tab.id);
                      setLocalError(null);
                    }}
                    className={`rounded-lg py-1.5 text-xs font-medium transition ${
                      localMode === tab.id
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
                  void submitLocal();
                }}
              >
                <input
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={
                    localMode === "create"
                      ? "Choose a unique username (e.g. Roshan)"
                      : "Enter your username"
                  }
                  aria-label="Username"
                  className="h-10 w-full rounded-xl border border-input bg-white/[0.04] px-3.5 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus:border-white/30"
                />

                <div className="relative">
                  <input
                    type={showLocalPassword ? "text" : "password"}
                    autoComplete={localMode === "create" ? "new-password" : "current-password"}
                    value={localPassword}
                    onChange={(e) => setLocalPassword(e.target.value)}
                    placeholder={
                      localMode === "create" ? "Create password (min 4 chars)" : "Password"
                    }
                    aria-label="Account password"
                    className="h-10 w-full rounded-xl border border-input bg-white/[0.04] px-3.5 pr-10 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus:border-white/30"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLocalPassword((s) => !s)}
                    aria-label={showLocalPassword ? "Hide password" : "Show password"}
                    className="absolute inset-y-0 right-1.5 grid size-8 place-items-center self-center rounded-lg text-muted-foreground transition hover:text-foreground"
                  >
                    {showLocalPassword ? (
                      <EyeOff className="size-3.5" />
                    ) : (
                      <Eye className="size-3.5" />
                    )}
                  </button>
                </div>

                {localError && (
                  <p
                    role="alert"
                    className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                  >
                    {localError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={localBusy}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-foreground text-xs font-semibold text-background transition hover:opacity-90 disabled:opacity-50"
                >
                  {localBusy ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <KeyRound className="size-3.5" />
                  )}
                  {localMode === "create" ? "Create Private Account" : "Unlock Account"}
                </button>
              </form>

              {localProfiles.profiles.length > 0 && (
                <div className="space-y-1.5 border-t border-white/10 pt-2.5">
                  <p className="font-mono text-[0.62rem] tracking-wider text-muted-foreground uppercase">
                    Saved Accounts on This Device
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {localProfiles.profiles.map((p) => {
                      const active = p.id === localProfiles.activeId;
                      const isProtected = Boolean(p.passwordHash);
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
                            onClick={() => {
                              if (!isProtected) {
                                localProfiles.onSelect(p.id);
                                return;
                              }
                              setLocalMode("signin");
                              setUsername(p.name);
                              setLocalPassword("");
                              setLocalError(null);
                            }}
                            className="inline-flex items-center gap-1.5"
                          >
                            {active ? (
                              <UserCheck className="size-3 text-[color:var(--neon)]" />
                            ) : isProtected ? (
                              <Lock className="size-3 text-muted-foreground" />
                            ) : null}
                            <span>{p.name}</span>
                          </button>
                          {p.id !== "default" && localProfiles.onDelete && (
                            <button
                              type="button"
                              onClick={() => localProfiles.onDelete?.(p.id)}
                              aria-label={`Delete ${p.name} account`}
                              className="ml-0.5 rounded p-0.5 text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="size-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {localProfiles && (
            <button
              type="button"
              onClick={() => setShowCloud((v) => !v)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] py-2 text-xs text-muted-foreground transition hover:border-white/25 hover:text-foreground"
            >
              <Cloud className="size-3.5 text-[color:var(--neon)]" />
              {showCloud ? "Hide Email + Password Cloud Sync" : "Optional: Email + Password Cloud Sync"}
            </button>
          )}

          {showCloud && (
            <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
              <div className="grid grid-cols-2 rounded-xl border border-border bg-black/30 p-0.5">
                {(
                  [
                    { id: "signin", label: "Email Sign in" },
                    { id: "signup", label: "Email Sign up" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setCloudMode(tab.id);
                      setError(null);
                    }}
                    className={`rounded-lg py-1.5 text-xs font-medium transition ${
                      cloudMode === tab.id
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
                  void submitCloud();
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

                <div className="relative">
                  <input
                    type={showCloudPassword ? "text" : "password"}
                    autoComplete={cloudMode === "signup" ? "new-password" : "current-password"}
                    value={cloudPassword}
                    onChange={(e) => setCloudPassword(e.target.value)}
                    placeholder={
                      cloudMode === "signup" ? "Create password (min 6 chars)" : "Password"
                    }
                    aria-label="Cloud password"
                    className="h-10 w-full rounded-xl border border-input bg-white/[0.04] px-3.5 pr-24 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus:border-white/30"
                  />
                  <div className="absolute inset-y-0 right-1.5 flex items-center gap-1">
                    {cloudMode === "signin" && (
                      <button
                        type="button"
                        onClick={() => void forgotCloud()}
                        disabled={busy}
                        className="rounded-md px-1.5 py-1 text-[0.65rem] text-muted-foreground transition hover:text-foreground disabled:opacity-40"
                      >
                        Forgot?
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowCloudPassword((s) => !s)}
                      aria-label={showCloudPassword ? "Hide password" : "Show password"}
                      className="grid size-8 place-items-center rounded-lg text-muted-foreground transition hover:text-foreground"
                    >
                      {showCloudPassword ? (
                        <EyeOff className="size-3.5" />
                      ) : (
                        <Eye className="size-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {error && (
                  <p
                    role="alert"
                    className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs leading-relaxed text-destructive"
                  >
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.08] text-xs font-semibold text-foreground transition hover:bg-white/[0.14] disabled:opacity-50"
                >
                  {busy && <Loader2 className="size-3.5 animate-spin" />}
                  {cloudMode === "signup" ? "Create Cloud Account" : "Sign in with Email"}
                </button>
              </form>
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
