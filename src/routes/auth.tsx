import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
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
  const returnTo = () =>
    next ? new URL(next, window.location.origin).toString() : `${window.location.origin}/app`;
  const goBack = () => {
    if (next) {
      window.location.href = returnTo();
      return;
    }
    void navigate({ to: "/app", replace: true });
  };
  const { signedIn, ready, authError, clearAuthError } = useAuth();

  useEffect(() => {
    if (ready && signedIn) goBack();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, signedIn]);

  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden px-4 py-10">
      <div className="relative flex w-full max-w-md flex-col items-center gap-3">
        <div className="relative h-40 w-40 shrink-0" aria-hidden>
          <Orb state="idle" hue={250} level={0.12} speed={0.8} size={160} bloom={0.75} />
        </div>

        <AuthCard
          redirectUrl={typeof window !== "undefined" ? returnTo() : "/app"}
          initialError={authError}
          onSuccess={() => {
            clearAuthError();
            goBack();
          }}
          onSkip={() => {
            clearAuthError();
            void navigate({ to: "/app" });
          }}
          skipLabel="Launch Jarvis Console (continue as guest)"
        />

        <div className="mt-1 flex items-center gap-3 font-mono text-[0.62rem] tracking-widest text-muted-foreground/70 uppercase">
          <span>Indus Forge · Cloud Sync</span>
          <span aria-hidden="true">·</span>
          <Link
            to="/"
            className="underline-offset-4 transition hover:text-foreground hover:underline"
          >
            Landing Overview
          </Link>
        </div>
      </div>
    </main>
  );
}
