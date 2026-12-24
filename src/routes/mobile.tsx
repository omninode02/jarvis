import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Download,
  Share,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { usePwaInstall } from "@/hooks/usePwaInstall";

export const Route = createFileRoute("/mobile")({
  head: () => ({
    meta: [
      { title: "Mobile Edition · J.A.R.V.I.S. AI OS" },
      {
        name: "description",
        content:
          "Install the minimalist J.A.R.V.I.S. Mobile Edition on Android or iPhone/iPad — separate from the Windows Desktop installer.",
      },
    ],
  }),
  component: MobileEditionPage,
});

function MobileEditionPage() {
  const pwa = usePwaInstall();
  const [copied, setCopied] = useState(false);

  const mobileAppUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/app`
      : "https://jarvis-ai-os.indusforge.workers.dev/app";

  const copyLink = () => {
    void navigator.clipboard?.writeText(mobileAppUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div className="min-h-dvh bg-[#060911] text-foreground">
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:border-white/25 hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            Back to Home
          </Link>
          <Link
            to="/app"
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground transition hover:bg-primary/90"
          >
            Open Mobile Console
            <ArrowRight className="size-3.5" />
          </Link>
        </div>

        <header className="rounded-2xl border border-cyan-400/30 bg-gradient-to-br from-cyan-500/12 via-slate-900/75 to-indigo-500/10 p-6 sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/40 bg-cyan-400/10 px-3 py-1 font-mono text-[0.65rem] tracking-widest text-cyan-200 uppercase">
            <Smartphone className="size-3.5" />
            Mobile Edition · Minimalist Layout
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
            Get J.A.R.V.I.S. on Your Phone
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
            Designed specifically for mobile screens — clean, single-column chat, compact player,
            voice mic, and mobile alarm notifications with zero desktop clutter.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            {pwa.canInstall ? (
              <button
                type="button"
                onClick={() => void pwa.install()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-cyan-400 px-5 py-2.5 font-mono text-xs font-semibold tracking-wider text-slate-950 uppercase transition hover:bg-cyan-300"
              >
                <Download className="size-4" />
                Install Mobile App Now
              </button>
            ) : pwa.installed ? (
              <span className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-400/10 px-4 py-2.5 font-mono text-xs font-semibold text-emerald-300 uppercase">
                <Check className="size-4" />
                Installed on Device
              </span>
            ) : (
              <Link
                to="/app"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-cyan-400 px-5 py-2.5 font-mono text-xs font-semibold tracking-wider text-slate-950 uppercase transition hover:bg-cyan-300"
              >
                <Sparkles className="size-4" />
                Launch Mobile Console
              </Link>
            )}

            <button
              type="button"
              onClick={copyLink}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 font-mono text-xs text-foreground transition hover:border-cyan-400/50"
            >
              {copied ? <Check className="size-4 text-emerald-400" /> : <Copy className="size-4" />}
              {copied ? "Copied Mobile Link" : "Copy Mobile Link"}
            </button>
          </div>
        </header>

        <main className="mt-6 grid gap-4 sm:grid-cols-2">
          <section className="rounded-2xl border border-white/10 bg-white/[0.025] p-5">
            <h2 className="font-display text-base font-semibold text-white">
              Android (Chrome / Edge)
            </h2>
            <ol className="mt-3 space-y-2 text-xs leading-relaxed text-slate-300">
              <li>
                <strong className="text-white">1.</strong> Open{" "}
                <code className="font-mono text-cyan-300">/app</code> in Chrome on your Android
                phone.
              </li>
              <li>
                <strong className="text-white">2.</strong> Tap the{" "}
                <strong className="text-white">⋮</strong> menu in the top-right corner.
              </li>
              <li>
                <strong className="text-white">3.</strong> Tap{" "}
                <strong className="text-cyan-300">Install app</strong> (or{" "}
                <strong className="text-white">Add to Home screen</strong>) to get the standalone
                J.A.R.V.I.S. icon.
              </li>
            </ol>
          </section>

          <section className="rounded-2xl border border-white/10 bg-white/[0.025] p-5">
            <h2 className="font-display text-base font-semibold text-white">
              iPhone &amp; iPad (Safari)
            </h2>
            <ol className="mt-3 space-y-2 text-xs leading-relaxed text-slate-300">
              <li>
                <strong className="text-white">1.</strong> Open{" "}
                <code className="font-mono text-cyan-300">/app</code> in Safari.
              </li>
              <li>
                <strong className="text-white">2.</strong> Tap the{" "}
                <Share className="mx-0.5 inline size-3.5 text-cyan-300" />{" "}
                <strong className="text-white">Share</strong> button at the bottom of Safari.
              </li>
              <li>
                <strong className="text-white">3.</strong> Scroll down and tap{" "}
                <strong className="text-cyan-300">Add to Home Screen</strong>, then tap{" "}
                <strong className="text-white">Add</strong>.
              </li>
            </ol>
          </section>
        </main>
      </div>
    </div>
  );
}
