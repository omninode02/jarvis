import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useOperatorProfiles } from "@/hooks/useOperatorProfiles";
import { Orb } from "@/components/Orb/Orb";
import { AuthCard } from "@/components/Auth/AuthCard";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign In · J.A.R.V.I.S. AI OS" },
      {
        name: "description",
        content:
          "Sign in to sync your J.A.R.V.I.S. conversation history, assistant settings, reminders and uploaded files across every device.",
      },
      { property: "og:title", content: "Sign In · J.A.R.V.I.S. AI OS" },
      {
        property: "og:description",
        content:
          "Sign in to sync your J.A.R.V.I.S. conversation history, assistant settings, reminders and uploaded files across every device.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://jarvizz-ai.vercel.app/auth" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
    links: [{ rel: "canonical", href: "https://jarvizz-ai.vercel.app/auth" }],
  }),
  validateSearch: (search: Record<string, unknown>) => ({
    next:
      typeof search["next"] === "string" &&
      search["next"].startsWith("/") &&
      !search["next"].startsWith("//")
        ? (search["next"] as string)
        : undefined,
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const { next } = Route.useSearch();
  const navigatedRef = useRef(false);
  const returnTo = () =>
    next ? new URL(next, window.location.origin).toString() : `${window.location.origin}/app`;
  const goBack = useCallback(() => {
    if (navigatedRef.current) return;
    navigatedRef.current = true;
    if (next) {
      void navigate({ href: next, replace: true });
      return;
    }
    void navigate({ to: "/app", replace: true });
  }, [navigate, next]);
  const { signedIn, ready, authError, clearAuthError } = useAuth();
  const operatorProfiles = useOperatorProfiles();

  useEffect(() => {
    if (ready && signedIn) goBack();
  }, [goBack, ready, signedIn]);

  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden px-4 py-10">
      <div className="relative flex w-full max-w-md flex-col items-center gap-3">
        <div className="relative h-40 w-40 shrink-0" aria-hidden>
          <Orb state="idle" hue={250} level={0.12} speed={0.8} size={160} bloom={0.75} />
        </div>

        <AuthCard
          redirectUrl={typeof window !== "undefined" ? returnTo() : "/app"}
          initialError={authError}
          localProfiles={{
            profiles: operatorProfiles.profiles,
            activeId: operatorProfiles.activeProfile.id,
            onSelect: (id) => {
              operatorProfiles.switchProfile(id);
              goBack();
            },
            onSignInAccount: (name, password) => operatorProfiles.signInAccount(name, password),
            onCreateAccount: (name, password) => operatorProfiles.createAccount(name, password),
            onDelete: (id) => operatorProfiles.deleteProfile(id),
          }}
          onSuccess={() => {
            clearAuthError();
            goBack();
          }}
          onSkip={() => {
            clearAuthError();
            void navigate({ to: "/" });
          }}
          skipLabel="Back to J.A.R.V.I.S. overview"
        />

        <div className="grid w-full grid-cols-3 gap-2 text-center">
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2">
            <p className="font-mono text-[0.62rem] font-semibold text-foreground uppercase">
              Cloud Sync
            </p>
            <p className="mt-0.5 text-[0.62rem] text-muted-foreground">Threads &amp; memory</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2">
            <p className="font-mono text-[0.62rem] font-semibold text-foreground uppercase">
              Cross-Device
            </p>
            <p className="mt-0.5 text-[0.62rem] text-muted-foreground">Web + Windows app</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2">
            <p className="font-mono text-[0.62rem] font-semibold text-foreground uppercase">
              Reminders
            </p>
            <p className="mt-0.5 text-[0.62rem] text-muted-foreground">Synced alerts</p>
          </div>
        </div>

        <div className="mt-1 flex items-center gap-3 font-mono text-[0.62rem] tracking-widest text-muted-foreground/70 uppercase">
          <span>Indus Forge · Operator Access</span>
        </div>
      </div>
    </main>
  );
}
