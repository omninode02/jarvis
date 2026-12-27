import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Suspense, lazy, useEffect, useState } from "react";
import {
  ArrowRight,
  ChevronRight,
  Cpu,
  Download,
  Layers,
  LogIn,
  Menu,
  Pause,
  Play,
  Radio,
  Shield,
  Smartphone,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
const ArcReactorHero = lazy(() =>
  import("@/components/Landing/ArcReactorHero").then((m) => ({ default: m.ArcReactorHero })),
);
const TelemetryShowcase = lazy(() =>
  import("@/components/Landing/TelemetryShowcase").then((m) => ({ default: m.TelemetryShowcase })),
);
const ApiKeyGuideModal = lazy(() =>
  import("@/components/Settings/ApiKeyGuideModal").then((m) => ({ default: m.ApiKeyGuideModal })),
);
import { useAuth } from "@/hooks/useAuth";
import { WINDOWS_DOWNLOAD_URL } from "@/lib/download";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "J.A.R.V.I.S. AI OS — Kinetic Voice & Neural Command Interface" },
      {
        name: "description",
        content:
          "A kinetic cyberpunk AI command OS by Indus Forge: pre-warmed local Ollama AI, offline Local Whisper voice, synced cloud memory, and Windows desktop OS control.",
      },
      {
        property: "og:title",
        content: "J.A.R.V.I.S. AI OS — Kinetic Voice & Neural Command Interface",
      },
      {
        property: "og:description",
        content:
          "Real-time WebSocket voice, multi-provider AI orchestration, synced cloud memory, and a Windows desktop companion.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://jarvizz-ai.vercel.app/" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://jarvizz-ai.vercel.app/" }],
  }),
  component: LandingPage,
});

function ArcEmblem() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 36 36"
      className="size-8 shrink-0 text-cyan-400"
      fill="none"
    >
      <circle cx="18" cy="18" r="16" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.5" />
      <circle
        cx="18"
        cy="18"
        r="11.5"
        stroke="#fbbf24"
        strokeOpacity="0.8"
        strokeWidth="1.5"
        strokeDasharray="6 4"
      />
      <polygon
        points="18,10 25,22 11,22"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
        fill="rgba(34, 211, 238, 0.16)"
      />
      <circle cx="18" cy="18" r="2.2" fill="#fbbf24" />
    </svg>
  );
}

function LandingPage() {
  const navigate = useNavigate();
  const { user, signedIn, ready, authError } = useAuth();
  const [fxPaused, setFxPaused] = useState(false);
  const [downloadGuideOpen, setDownloadGuideOpen] = useState(false);

  const openPostDownloadGuide = () => {
    setTimeout(() => setDownloadGuideOpen(true), 250);
  };

  // Preserve root OAuth redirects (e.g. `/?code=...` or `/#access_token=...`)
  // by handing off to /app once `useAuth()` finishes exchanging the session.
  const [hadAuthCallback] = useState(() => {
    if (typeof window === "undefined") return false;
    const s = window.location.search;
    const h = window.location.hash;
    return (
      s.includes("code=") ||
      s.includes("error=") ||
      s.includes("error_description=") ||
      h.includes("access_token=")
    );
  });

  useEffect(() => {
    if (!hadAuthCallback || !ready) return;
    if (signedIn) {
      void navigate({ to: "/app", replace: true });
      return;
    }
    if (authError) {
      void navigate({ to: "/auth", search: { next: "/app" }, replace: true });
    }
  }, [authError, hadAuthCallback, navigate, ready, signedIn]);

  // Progressive enhancement fallback for browsers without native CSS scroll-driven view() timelines.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const supportsViewTimeline =
      typeof CSS !== "undefined" &&
      CSS.supports("(animation-timeline: view()) and (animation-range: entry)");
    const prefersMotion = window.matchMedia("(prefers-reduced-motion: no-preference)").matches;
    if (supportsViewTimeline || !prefersMotion) return;

    const nodes = document.querySelectorAll<HTMLElement>(".hud-reveal");
    if (!nodes.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-inview");
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.14 },
    );

    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  const closeMobileMenu = () => {
    const el = document.getElementById("hud-mobile-nav") as
      (HTMLElement & { hidePopover?: () => void }) | null;
    el?.hidePopover?.();
  };

  return (
    <div
      data-fx={fxPaused ? "paused" : "kinetic"}
      className="landing-hud relative min-h-screen overflow-x-clip selection:bg-cyan-400/25 selection:text-cyan-100"
    >
      {/* Skip link for keyboard and screen reader efficiency */}
      <a href="#main-content" className="hud-skip-link visually-hidden">
        Skip to main content
      </a>

      {/* Decorative full-bleed kinetic telemetry grid & subtle scan beam */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="hud-blueprint-grid absolute inset-0" />
        <div
          className="hud-sweep absolute inset-x-0 top-0 h-40 opacity-30"
          style={{
            background:
              "linear-gradient(to bottom, transparent, rgba(34, 211, 238, 0.12) 50%, transparent)",
          }}
        />
      </div>

      {/* ── Top Command Header & Single Semantic Navigation Landmark ── */}
      <header className="sticky top-0 z-40 border-b border-cyan-400/15 bg-[#04070d]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1340px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link
            to="/"
            aria-current="page"
            className="inline-flex min-h-[40px] shrink-0 items-center gap-2.5 rounded-md px-1 text-white transition hover:text-cyan-200"
          >
            <ArcEmblem />
            <div className="leading-none">
              <span className="font-hud block text-base font-bold tracking-[0.2em] uppercase">
                J.A.R.V.I.S.
              </span>
              <span className="mt-0.5 block font-mono text-[0.6rem] tracking-[0.2em] text-amber-300/90 uppercase">
                Indus Forge · OS v6.0
              </span>
            </div>
          </Link>

          <nav aria-label="Primary" className="flex items-center gap-2 sm:gap-5">
            <ul className="hidden items-center gap-5 lg:flex">
              <li>
                <a
                  href="#voice-core"
                  className="font-mono text-xs tracking-wider whitespace-nowrap text-slate-300 uppercase transition hover:text-cyan-300"
                >
                  Voice & Core
                </a>
              </li>
              <li>
                <a
                  href="#capabilities"
                  className="font-mono text-xs tracking-wider whitespace-nowrap text-slate-300 uppercase transition hover:text-cyan-300"
                >
                  Subsystems
                </a>
              </li>
              <li>
                <a
                  href="#desktop-companion"
                  className="font-mono text-xs tracking-wider whitespace-nowrap text-slate-300 uppercase transition hover:text-cyan-300"
                >
                  Download
                </a>
              </li>
            </ul>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFxPaused((p) => !p)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.04] px-2.5 py-1.5 font-mono text-[0.68rem] tracking-wider whitespace-nowrap text-slate-200 uppercase transition hover:border-cyan-400/50 hover:text-white"
              >
                {fxPaused ? (
                  <>
                    <Play className="size-3.5 text-amber-300" aria-hidden="true" />
                    <span className="hidden sm:inline">Play FX</span>
                  </>
                ) : (
                  <>
                    <Pause className="size-3.5 text-cyan-300" aria-hidden="true" />
                    <span className="hidden sm:inline">Pause FX</span>
                  </>
                )}
              </button>

              {signedIn ? (
                <Link
                  to="/app"
                  className="hidden min-h-[36px] items-center gap-1.5 rounded-md border border-cyan-400/35 bg-cyan-400/10 px-3 py-1.5 font-mono text-[0.7rem] text-cyan-100 transition hover:bg-cyan-400/20 sm:inline-flex"
                >
                  <UserCheck className="size-3.5 text-cyan-300" aria-hidden="true" />
                  <span className="max-w-[9rem] truncate">
                    {user?.email?.split("@")[0] ?? "Operator"}
                  </span>
                </Link>
              ) : (
                <Link
                  to="/auth"
                  search={{ next: "/app" }}
                  className="hidden min-h-[36px] items-center gap-1.5 rounded-md border border-white/20 bg-white/[0.04] px-3.5 py-1.5 font-mono text-xs tracking-wider whitespace-nowrap text-slate-100 uppercase transition hover:border-amber-300/60 hover:text-amber-200 sm:inline-flex"
                >
                  <LogIn className="size-3.5 text-amber-300" aria-hidden="true" />
                  Sign In
                </Link>
              )}

              <Link
                to="/app"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-cyan-300/70 bg-cyan-400 px-3.5 py-1.5 font-mono text-xs font-semibold tracking-wider whitespace-nowrap text-slate-950 uppercase shadow-[0_0_24px_-6px_rgba(34,211,238,0.8)] transition hover:bg-cyan-300"
              >
                {signedIn ? "Open Console" : "Launch OS"}
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>

              {/* Native Popover mobile navigation drawer */}
              <button
                type="button"
                aria-label="Open navigation menu"
                aria-controls="hud-mobile-nav"
                {...({
                  popovertarget: "hud-mobile-nav",
                  popovertargetaction: "toggle",
                } as Record<string, string>)}
                className="grid size-9 place-items-center rounded-md border border-white/15 bg-white/[0.04] text-slate-200 transition hover:border-cyan-400/50 hover:text-white lg:hidden"
              >
                <Menu className="size-4" aria-hidden="true" />
              </button>

              <div
                id="hud-mobile-nav"
                {...({ popover: "auto" } as Record<string, string>)}
                className="hud-menu-popover fixed inset-x-4 top-16 z-50 flex-col gap-2 rounded-xl border border-cyan-400/30 bg-[#060b14]/95 p-4 text-slate-100 shadow-2xl backdrop-blur-xl"
              >
                <div className="mb-1 flex items-center justify-between border-b border-white/10 pb-2">
                  <span className="font-mono text-[0.68rem] tracking-widest text-cyan-300 uppercase">
                    HUD Navigation
                  </span>
                  <button
                    type="button"
                    aria-label="Close navigation menu"
                    onClick={closeMobileMenu}
                    className="grid size-8 place-items-center rounded border border-white/15 text-slate-300 hover:text-white"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </div>
                <a
                  href="#voice-core"
                  onClick={closeMobileMenu}
                  className="rounded-md px-3 py-2 font-mono text-xs tracking-wider text-slate-200 uppercase hover:bg-cyan-400/10 hover:text-cyan-200"
                >
                  Voice & Neural Core
                </a>
                <a
                  href="#capabilities"
                  onClick={closeMobileMenu}
                  className="rounded-md px-3 py-2 font-mono text-xs tracking-wider text-slate-200 uppercase hover:bg-cyan-400/10 hover:text-cyan-200"
                >
                  System Capabilities
                </a>
                <a
                  href="#desktop-companion"
                  onClick={closeMobileMenu}
                  className="rounded-md px-3 py-2 font-mono text-xs tracking-wider text-slate-200 uppercase hover:bg-cyan-400/10 hover:text-cyan-200"
                >
                  Download Desktop App
                </a>
                {!signedIn && (
                  <Link
                    to="/auth"
                    search={{ next: "/app" }}
                    onClick={closeMobileMenu}
                    className="rounded-md border border-amber-400/30 bg-amber-400/10 px-3 py-2 font-mono text-xs tracking-wider text-amber-200 uppercase"
                  >
                    Sign In for Cloud Sync
                  </Link>
                )}
              </div>
            </div>
          </nav>
        </div>
      </header>

      {/* ── Main Content Landmark ──────────────────────────────────── */}
      <main className="relative z-10">
        {/* Hero Band */}
        <section
          aria-labelledby="main-content"
          className="mx-auto max-w-[1340px] px-4 pt-10 pb-14 sm:px-6 sm:pt-14 lg:pt-16 lg:pb-20"
        >
          <div className="grid items-center gap-10 lg:grid-cols-[1.06fr_0.94fr] lg:gap-12">
            {/* Left Command Copy */}
            <div>
              <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-cyan-400/35 bg-cyan-400/10 px-3.5 py-1.5 font-mono text-[0.68rem] tracking-[0.16em] text-cyan-200 uppercase">
                <Radio className="size-3.5 text-amber-300" aria-hidden="true" />
                Arc Reactor Interface // Realtime Voice & Desktop OS
              </div>

              <h1
                id="main-content"
                tabIndex={-1}
                className="font-hud mt-5 text-4xl leading-[1.04] font-bold tracking-tight text-white uppercase sm:text-5xl lg:text-6xl"
              >
                Command Intelligence.{" "}
                <span className="hud-gradient-headline block">Voice, Vision & Edge Speed.</span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
                J.A.R.V.I.S. AI OS unites pre-warmed local Ollama AI, offline Local Whisper voice,
                chained Windows app commands, and Stark Command Protocols (Ctrl+K) inside one
                synchronized desktop &amp; web HUD.
              </p>

              {/* Primary CTA Cluster */}
              <div className="mt-7 flex flex-wrap items-center gap-3.5">
                <Link
                  to="/app"
                  className="inline-flex min-h-[48px] items-center gap-2.5 rounded-md border border-cyan-300/80 bg-cyan-400 px-6 py-3 font-mono text-xs font-semibold tracking-[0.14em] text-slate-950 uppercase shadow-[0_0_32px_-6px_rgba(34,211,238,0.85)] transition hover:bg-cyan-300"
                >
                  <Sparkles className="size-4" aria-hidden="true" />
                  {signedIn ? "Enter OS Console" : "Launch J.A.R.V.I.S. OS"}
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Link>

                <a
                  href={WINDOWS_DOWNLOAD_URL}
                  download="J.A.R.V.I.S.Setup.1.0.0.exe"
                  onClick={openPostDownloadGuide}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-md border border-amber-400/50 bg-amber-400/12 px-5 py-3 font-mono text-xs font-medium tracking-[0.12em] text-amber-200 uppercase transition hover:border-amber-300 hover:bg-amber-400/20"
                >
                  <Download className="size-4" aria-hidden="true" />
                  Download for Windows
                </a>

                <Link
                  to="/mobile"
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-md border border-emerald-400/45 bg-emerald-400/10 px-5 py-3 font-mono text-xs font-medium tracking-[0.12em] text-emerald-200 uppercase transition hover:border-emerald-300 hover:bg-emerald-400/20"
                >
                  <Smartphone className="size-4" aria-hidden="true" />
                  Download for Mobile
                </Link>

                <Link
                  to="/auth"
                  search={{ next: "/app" }}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-md border border-white/15 bg-white/[0.03] px-4 py-3 font-mono text-xs tracking-wider text-slate-200 uppercase transition hover:border-cyan-400/50 hover:text-cyan-200"
                >
                  <LogIn className="size-4" aria-hidden="true" />
                  {signedIn ? "Account & Sync Active" : "Sign In · Cloud Sync"}
                </Link>
              </div>

              {/* Compact Grounded Hardware Spec Grid */}
              <dl className="mt-9 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-white/10 bg-slate-950/65 p-3">
                  <dt className="flex items-center gap-1.5 font-mono text-[0.65rem] tracking-wider text-slate-400 uppercase">
                    <Radio className="size-3.5 text-cyan-300" aria-hidden="true" />
                    Voice Relay
                  </dt>
                  <dd className="font-hud mt-1 text-sm font-semibold text-white">WSS /api/live</dd>
                </div>
                <div className="rounded-lg border border-white/10 bg-slate-950/65 p-3">
                  <dt className="flex items-center gap-1.5 font-mono text-[0.65rem] tracking-wider text-slate-400 uppercase">
                    <Cpu className="size-3.5 text-amber-300" aria-hidden="true" />
                    LLM Routing
                  </dt>
                  <dd className="font-hud mt-1 text-sm font-semibold text-white">5+ Backends</dd>
                </div>
                <div className="rounded-lg border border-white/10 bg-slate-950/65 p-3">
                  <dt className="flex items-center gap-1.5 font-mono text-[0.65rem] tracking-wider text-slate-400 uppercase">
                    <Shield className="size-3.5 text-cyan-300" aria-hidden="true" />
                    Edge Guard
                  </dt>
                  <dd className="font-hud mt-1 text-sm font-semibold text-white">
                    Workers + RateLimit
                  </dd>
                </div>
                <div className="rounded-lg border border-white/10 bg-slate-950/65 p-3">
                  <dt className="flex items-center gap-1.5 font-mono text-[0.65rem] tracking-wider text-slate-400 uppercase">
                    <Layers className="size-3.5 text-amber-300" aria-hidden="true" />
                    Desktop App
                  </dt>
                  <dd className="font-hud mt-1 text-sm font-semibold text-white">
                    Electron + Vision
                  </dd>
                </div>
              </dl>
            </div>

            {/* Right Interactive Kinetic Arc Reactor + Live Particle Orb */}
            <Suspense
              fallback={<div className="h-[340px] w-full rounded-2xl bg-white/[0.02]" />}
            >
              <ArcReactorHero fxPaused={fxPaused} />
            </Suspense>
          </div>
        </section>

        {/* Capability Showcase, Subsystem Matrix & Windows Companion */}
        <Suspense fallback={<div className="mx-auto h-64 max-w-[1340px]" />}>
          <TelemetryShowcase onDownloadStart={openPostDownloadGuide} />
        </Suspense>
      </main>

      {/* ── Landmark Footer ────────────────────────────────────────── */}
      <footer className="relative z-10 border-t border-cyan-400/15 bg-[#03060c]/90 py-8">
        <div className="mx-auto flex max-w-[1340px] flex-col items-start justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-3">
            <ArcEmblem />
            <div>
              <p className="font-hud text-sm font-semibold tracking-wider text-white uppercase">
                J.A.R.V.I.S. AI OS · Indus Forge
              </p>
              <p className="font-mono text-[0.68rem] text-slate-400">
                Cloudflare Workers Edge · TanStack Start · Electron Companion
              </p>
            </div>
          </div>

          <nav aria-label="Footer" className="flex flex-wrap items-center gap-5">
            <a
              href="#main-content"
              className="font-mono text-xs tracking-wider text-slate-300 uppercase transition hover:text-cyan-300"
            >
              Overview
            </a>
            <a
              href={WINDOWS_DOWNLOAD_URL}
              download="J.A.R.V.I.S.Setup.1.0.0.exe"
              onClick={openPostDownloadGuide}
              className="font-mono text-xs tracking-wider text-amber-300 uppercase transition hover:text-amber-200"
            >
              Download
            </a>
            <Link
              to="/mobile"
              className="font-mono text-xs tracking-wider text-emerald-300 uppercase transition hover:text-emerald-200"
            >
              Download Mobile
            </Link>
            <Link
              to="/ollama-guide"
              className="font-mono text-xs tracking-wider text-emerald-300 uppercase transition hover:text-emerald-200"
            >
              Ollama Guide
            </Link>
            <Link
              to="/app"
              className="font-mono text-xs tracking-wider text-cyan-300 uppercase transition hover:text-cyan-200"
            >
              OS Console
            </Link>
            <Link
              to="/auth"
              search={{ next: "/app" }}
              className="font-mono text-xs tracking-wider text-slate-300 uppercase transition hover:text-amber-300"
            >
              Sign In
            </Link>
          </nav>
        </div>
      </footer>

      {downloadGuideOpen && (
        <Suspense fallback={null}>
          <ApiKeyGuideModal
            open={downloadGuideOpen}
            context="download"
            onClose={() => setDownloadGuideOpen(false)}
            onOpenSettings={() => {
              setDownloadGuideOpen(false);
              void navigate({ to: "/app", search: { openSettings: "providers" } });
            }}
            onDismissForever={() => setDownloadGuideOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
