import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Hand,
  Laptop,
  Mic,
  MousePointer,
  ShieldCheck,
  Sparkles,
  Volume2,
} from "lucide-react";

export const Route = createFileRoute("/gestures-guide")({
  head: () => ({
    meta: [
      { title: "Hand Gestures Guide · J.A.R.V.I.S. Desktop" },
      {
        name: "description",
        content:
          "How to enable and use Python MediaPipe webcam hand gestures to control your Windows laptop and J.A.R.V.I.S. Desktop.",
      },
    ],
  }),
  component: GesturesGuidePage,
});

const MOUSE_GESTURES = [
  {
    gesture: "Index Finger Up",
    action: "Move Mouse Cursor",
    tip: "Point with your index finger only (other fingers curled). Mirrored so moving right moves the cursor right.",
  },
  {
    gesture: "Quick Pinch (Index + Thumb)",
    action: "Left Click",
    tip: "Tap your index fingertip and thumb together briefly (< 0.55s) and release.",
  },
  {
    gesture: "Hold Pinch (~0.85s)",
    action: "Close Active Window",
    tip: "Hold index + thumb pinched for ~0.85s to close the currently focused app window (desktop taskbar/shell is protected).",
  },
  {
    gesture: "Two Fingers (Index + Middle)",
    action: "Scroll Vertically",
    tip: "Raise index and middle fingers together, then move your hand up or down to scroll.",
  },
  {
    gesture: "Three Fingers (~0.40s)",
    action: "Right Click",
    tip: "Hold index, middle, and ring fingers extended for ~0.4s to open context menus.",
  },
  {
    gesture: "Index + Pinky (Drag & Drop)",
    action: "Select & Move App / Folder",
    tip: "Point at a window title bar, folder, or file, raise Index + Pinky to grab & move it, then lower pinky to drop.",
  },
];

const SYSTEM_GESTURES = [
  {
    gesture: "Four Fingers · Swipe Left / Right",
    action: "Switch Apps (Alt+Tab)",
    tip: "Extend all 4 fingers with your thumb tucked across your palm, then swipe left or right.",
  },
  {
    gesture: "Four Fingers · Move Up / Down",
    action: "Laptop Volume Up / Down",
    tip: "With 4 fingers up (thumb tucked), move vertically to step Windows master volume.",
  },
  {
    gesture: "Thumb + Pinky (Shaka · ~0.45s)",
    action: "Show / Hide Desktop (Win+D)",
    tip: "Extend only your thumb and pinky (middle 3 fingers curled) to toggle the Windows desktop.",
  },
  {
    gesture: "Closed Fist (~0.45s)",
    action: "Media Play / Pause",
    tip: "Curl all fingers and thumb into a fist briefly to play or pause music/video.",
  },
];

function GesturesGuidePage() {
  return (
    <div className="min-h-dvh bg-[#060911] text-foreground">
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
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
            Open Console
            <ArrowRight className="size-3.5" />
          </Link>
        </div>

        <header className="rounded-2xl border border-cyan-400/30 bg-gradient-to-br from-cyan-500/12 via-slate-900/75 to-indigo-500/10 p-6 sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/40 bg-emerald-400/10 px-3 py-1 font-mono text-[0.65rem] tracking-widest text-emerald-300 uppercase">
            <Hand className="size-3.5" />
            Windows Desktop Only · Python MediaPipe
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
            Webcam Hand Gestures Guide
          </h1>
          <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-slate-300">
            Control your mouse, windows, volume, media playback, and J.A.R.V.I.S. voice commands
            using natural hand gestures via your laptop webcam — 100% locally on Windows.
          </p>
        </header>

        <main className="mt-8 space-y-6">
          {/* Quick Setup */}
          <section className="rounded-2xl border border-white/10 bg-white/[0.025] p-5 sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-white">
              <Camera className="size-4 text-cyan-300" />
              How to Enable Hand Gestures (Desktop)
            </h2>
            <ol className="mt-3 space-y-2 text-xs leading-relaxed text-slate-300 sm:text-sm">
              <li>
                <strong className="text-white">1.</strong> Open the{" "}
                <strong className="text-white">J.A.R.V.I.S. Desktop</strong> app on Windows.
              </li>
              <li>
                <strong className="text-white">2.</strong> Click{" "}
                <strong className="text-cyan-300">Gestures</strong> in the top header (or toggle{" "}
                <strong className="text-white">Camera Hand Gestures (Python)</strong> in{" "}
                <strong className="text-white">Settings → General</strong>).
              </li>
              <li>
                <strong className="text-white">3.</strong> Click{" "}
                <strong className="text-white">Allow</strong> when prompted for webcam permission.
                Video stays 100% on your laptop.
              </li>
            </ol>
          </section>

          {/* Mouse & Window Gestures */}
          <section className="rounded-2xl border border-white/10 bg-white/[0.025] p-5 sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-white">
              <MousePointer className="size-4 text-cyan-300" />
              Mouse &amp; Window Controls
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {MOUSE_GESTURES.map((g) => (
                <div
                  key={g.gesture}
                  className="rounded-xl border border-white/10 bg-black/30 p-3.5"
                >
                  <div className="font-mono text-xs font-semibold text-cyan-300">{g.gesture}</div>
                  <div className="mt-1 text-sm font-semibold text-white">{g.action}</div>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{g.tip}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Laptop System & Media */}
          <section className="rounded-2xl border border-white/10 bg-white/[0.025] p-5 sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-white">
              <Laptop className="size-4 text-amber-300" />
              Laptop System &amp; Media Controls
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {SYSTEM_GESTURES.map((g) => (
                <div
                  key={g.gesture}
                  className="rounded-xl border border-white/10 bg-black/30 p-3.5"
                >
                  <div className="font-mono text-xs font-semibold text-amber-300">{g.gesture}</div>
                  <div className="mt-1 text-sm font-semibold text-white">{g.action}</div>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{g.tip}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Jarvis Wake & Tips */}
          <div className="grid gap-4 sm:grid-cols-2">
            <section className="rounded-2xl border border-cyan-400/25 bg-cyan-400/[0.05] p-5">
              <h3 className="flex items-center gap-2 font-display text-base font-semibold text-white">
                <Mic className="size-4 text-cyan-300" />
                Open Palm · Open J.A.R.V.I.S.
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                Hold an <strong className="text-white">Open Palm</strong> (all 5 fingers extended)
                for ~0.55s to open or focus the main J.A.R.V.I.S. window without triggering the
                pop-out voice overlay.
              </p>
            </section>

            <section className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
              <h3 className="flex items-center gap-2 font-display text-base font-semibold text-white">
                <ShieldCheck className="size-4 text-emerald-300" />
                Accuracy &amp; Audio Tips
              </h3>
              <ul className="mt-2 space-y-1 text-xs leading-relaxed text-muted-foreground">
                <li className="flex items-center gap-1.5">
                  <Sparkles className="size-3 text-cyan-300" /> Keep your hand 40–70 cm from the
                  webcam in good lighting.
                </li>
                <li className="flex items-center gap-1.5">
                  <Volume2 className="size-3 text-cyan-300" /> Toggle spoken feedback in Settings →
                  Read Out Gestures Aloud.
                </li>
              </ul>
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}
