import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Set New Password · J.A.R.V.I.S. AI OS" },
      {
        name: "description",
        content:
          "Choose a new password for your J.A.R.V.I.S. account to restore access to your assistant.",
      },
      { property: "og:title", content: "Set New Password · J.A.R.V.I.S. AI OS" },
      {
        property: "og:description",
        content:
          "Choose a new password for your J.A.R.V.I.S. account to restore access to your assistant.",
      },
      { property: "og:type", content: "website" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPasswordPage,
});

const resetSchema = z
  .object({
    password: z
      .string()
      .min(6, { message: "Password must be at least 6 characters." })
      .max(200, { message: "Password must be less than 200 characters." }),
    confirm: z.string().max(200, { message: "Password must be less than 200 characters." }),
  })
  .refine((v) => v.password === v.confirm, {
    message: "Passwords don't match.",
    path: ["confirm"],
  });

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<"checking" | "ready" | "expired">("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;

    // The recovery link lands here with #type=recovery; supabase-js consumes it
    // and signs the user in with a short-lived recovery session.
    const fromHash = () =>
      typeof window !== "undefined" && window.location.hash.includes("type=recovery");

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY" || (event === "SIGNED_IN" && fromHash())) {
        setStatus("ready");
      } else if (event === "INITIAL_SESSION") {
        setStatus(session && fromHash() ? "ready" : "expired");
      }
    });

    // The hash may already be consumed by the time this effect runs, so also
    // trust a live session that arrived through a recovery link.
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (data.session && (fromHash() || window.location.search.includes("recovery"))) {
        setStatus("ready");
      } else {
        setStatus((s) => (s === "checking" ? "expired" : s));
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const submit = async () => {
    const parsed = resetSchema.safeParse({ password, confirm });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your password.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { error: upErr } = await supabase.auth.updateUser({ password });
      if (upErr) throw upErr;
      setDone(true);
      toast.success("Password updated. You're signed in.");
      setTimeout(() => void navigate({ to: "/app", replace: true }), 1600);
    } catch (err) {
      const raw = err instanceof Error ? err.message : "Could not update password.";
      setError(
        raw.toLowerCase().includes("invalid") || raw.toLowerCase().includes("expired")
          ? "This reset link has expired. Request a new one from the sign-in page."
          : raw,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="grid min-h-dvh place-items-center bg-background px-4 py-16">
      <div className="w-full max-w-sm">
        <div className="rounded-2xl border border-border bg-card/60 p-8">
          <h1 className="font-display text-sm tracking-[0.28em] uppercase">New Password</h1>
          <p className="mt-1.5 text-xs text-muted-foreground">Restore operator access</p>

          {status === "checking" && (
            <p className="mt-8 flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Verifying reset link…
            </p>
          )}

          {status === "expired" && (
            <div className="mt-8 space-y-5">
              <p className="text-sm leading-relaxed text-muted-foreground">
                This reset link is invalid or has expired. Open it from the email we sent, or
                request a fresh one.
              </p>
              <Link
                to="/auth"
                search={{ next: undefined }}
                className="block h-10 rounded-lg bg-primary/90 text-center text-xs font-medium leading-10 text-primary-foreground transition hover:bg-primary"
              >
                Back to sign in
              </Link>
            </div>
          )}

          {status === "ready" &&
            (done ? (
              <p className="mt-8 text-sm text-muted-foreground">
                Password updated. Taking you back to your assistant…
              </p>
            ) : (
              <div className="mt-8 space-y-3">
                <div className="relative">
                  <input
                    type={show ? "text" : "password"}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void submit();
                    }}
                    placeholder="New password"
                    className="h-11 w-full rounded-lg border border-input bg-transparent px-4 pr-11 text-sm outline-none placeholder:text-muted-foreground/70 focus:border-ring"
                  />
                  <button
                    type="button"
                    onClick={() => setShow((s) => !s)}
                    aria-label={show ? "Hide password" : "Show password"}
                    aria-pressed={show}
                    className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted-foreground transition hover:text-foreground"
                  >
                    {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>

                <div className="relative">
                  <input
                    type={show ? "text" : "password"}
                    autoComplete="new-password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void submit();
                    }}
                    placeholder="Confirm new password"
                    className="h-11 w-full rounded-lg border border-input bg-transparent px-4 pr-11 text-sm outline-none placeholder:text-muted-foreground/70 focus:border-ring"
                  />
                  <button
                    type="button"
                    onClick={() => setShow((s) => !s)}
                    aria-label={show ? "Hide passwords" : "Show passwords"}
                    aria-pressed={show}
                    className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted-foreground transition hover:text-foreground"
                  >
                    {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>

                {error && (
                  <p role="alert" className="text-xs leading-relaxed text-destructive">
                    {error}
                  </p>
                )}

                <button
                  onClick={() => void submit()}
                  disabled={busy}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary text-xs font-medium tracking-[0.14em] text-primary-foreground uppercase transition hover:bg-primary/90 disabled:opacity-50"
                >
                  {busy && <Loader2 className="size-3.5 animate-spin" />}
                  Update password
                </button>
              </div>
            ))}
        </div>

        <p className="mt-5 text-center text-[0.55rem] tracking-[0.3em] text-muted-foreground/60 uppercase">
          Indus Forge
        </p>
      </div>
    </main>
  );
}
