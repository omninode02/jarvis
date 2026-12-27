import { useState, type KeyboardEvent } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowUpRight,
  BellRing,
  Bot,
  Compass,
  Cpu,
  Database,
  Download,
  FileArchive,
  Globe,
  Hand,
  KeyRound,
  Keyboard,
  Layers,
  Mic,
  Monitor,
  PictureInPicture2,
  Radio,
  ShieldCheck,
  Smartphone,
  TerminalSquare,
  Volume2,
  Waypoints,
} from "lucide-react";
import { usePwaInstall } from "@/hooks/usePwaInstall";
import {
  HAS_DIRECT_INSTALLER,
  HAS_EXTERNAL_MOBILE_DOWNLOAD,
  MOBILE_DOWNLOAD_URL,
  SOURCE_ARCHIVE_URL,
  WINDOWS_DOWNLOAD_URL,
} from "@/lib/download";

type VoiceTabId = "live-relay" | "fallback-chain" | "memory-search";

const DEFAULT_VOICE_TAB: {
  id: VoiceTabId;
  label: string;
  tag: string;
  title: string;
  summary: string;
  bullets: string[];
  telemetry: { label: string; value: string; accent: "cyan" | "gold" }[];
} = {
  id: "live-relay",
  label: "Local Whisper + Live",
  tag: "STT // WHISPER + RELAY",
  title: "Offline Local Whisper STT & Live Voice Mode",
  summary:
    "Speak naturally with 100% offline Local Whisper transcription on desktop (zero API credits), push-to-talk or continuous capture, and a state-adaptive 3D neural orb.",
  bullets: [
    "Offline faster-whisper sidecar runs locally with zero external API keys required",
    "Instant global hotkey (Ctrl+Shift+J) summons J.A.R.V.I.S. from any Windows app",
    "Distinct 3D orb animations for Standby, Listening, Processing, and Speaking",
  ],
  telemetry: [
    { label: "Desktop STT", value: "Local Whisper", accent: "cyan" },
    { label: "Hotkey", value: "Ctrl+Shift+J", accent: "gold" },
    { label: "API Credits", value: "0 Credits Used", accent: "cyan" },
  ],
};

const VOICE_TABS: (typeof DEFAULT_VOICE_TAB)[] = [
  DEFAULT_VOICE_TAB,
  {
    id: "fallback-chain",
    label: "Local Ollama + Cloud",
    tag: "LOCAL // OLLAMA + EDGE",
    title: "Pre-Warmed Local Ollama & Multi-Provider Cloud Fallback",
    summary:
      "Runs everyday conversations on local Ollama (llama3.2:1b) with 0 API credits and startup pre-warming, while deep research & web search seamlessly use cloud models.",
    bullets: [
      "Pre-warmed local Ollama engine with repeat-loop guard & sub-second streaming",
      "Automatic cloud fallback across OpenAI, Gemini, Groq, xAI, and OpenRouter",
      "Image attachment support plus CoderX C11/Python verification tools",
    ],
    telemetry: [
      { label: "Local Engine", value: "Ollama llama3.2:1b", accent: "gold" },
      { label: "Cloud Fallback", value: "5+ Model Backends", accent: "cyan" },
      { label: "Local Credits", value: "0 Credits Used", accent: "cyan" },
    ],
  },
  {
    id: "memory-search",
    label: "Memory & Search",
    tag: "SYNC // SUPABASE",
    title: "Cross-Device Memory & Live Web Grounding",
    summary:
      "Threads, pinned facts, reminders, and persona settings sync automatically when signed in, while real-time web search injects cited external facts on demand.",
    bullets: [
      "Tavily, Brave, and Serper search adapters cite current technical and news sources",
      "Guest mode runs locally in browser storage with zero account friction",
      "Natural-language calendar tasks, countdown timers, and proactive next steps",
    ],
    telemetry: [
      { label: "Storage", value: "Local + Cloud Merge", accent: "cyan" },
      { label: "Grounding", value: "Tavily · Brave · Serper", accent: "gold" },
      { label: "Identity", value: "Email + Google OAuth", accent: "cyan" },
    ],
  },
];

const SYSTEM_CAPABILITIES = [
  {
    icon: Mic,
    code: "SYS-01",
    title: "Double-Snap & Whistle Triggers",
    detail:
      "100% local DSP sound triggers with ZCR filtering, 3s Waveform Test, Personal Snap Calibration, plus Ctrl+Shift+J global hotkey.",
  },
  {
    icon: BellRing,
    code: "SYS-02",
    title: "Floating Desktop Orb",
    detail:
      "Always-visible blue orb above Chrome, WhatsApp & Explorer with Quick-Ask mini bar, Clipboard Assistant, and live timer badge.",
  },
  {
    icon: Compass,
    code: "SYS-03",
    title: "CDP Browser Automation",
    detail:
      "Multi-step YouTube, Google & GitHub README workflows with smart element clicking, scrolling, summaries, and safety confirmation.",
  },
  {
    icon: PictureInPicture2,
    code: "SYS-04",
    title: "Transparent Sci-Fi Autopilot",
    detail:
      "Switch to a translucent central-orb voice autopilot HUD, and launch apps like Explorer or WhatsApp in compact mini-windows.",
  },
  {
    icon: Database,
    code: "SYS-05",
    title: "Private Username + Password Accounts",
    detail:
      "Isolated per-user accounts with salted SHA-256 passwords so history, memory, and API keys never overlap, plus optional Email sync.",
  },
  {
    icon: ShieldCheck,
    code: "SYS-06",
    title: "Desktop Auto-Updater & NLU",
    detail:
      "Built-in GitHub Releases updater, state-adaptive 3D orb, speech filler normalization, and edge-hardened Cloudflare Workers.",
  },
];

type CompanionMode = "tray" | "local";

export function TelemetryShowcase({ onDownloadStart }: { onDownloadStart?: () => void }) {
  const [activeTab, setActiveTab] = useState<VoiceTabId>("live-relay");
  const [companionMode, setCompanionMode] = useState<CompanionMode>("tray");
  const pwa = usePwaInstall();

  const currentTab = VOICE_TABS.find((t) => t.id === activeTab) ?? DEFAULT_VOICE_TAB;

  const onTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const dir = e.key === "ArrowRight" ? 1 : -1;
    const nextIdx = (idx + dir + VOICE_TABS.length) % VOICE_TABS.length;
    const nextTab = VOICE_TABS[nextIdx];
    if (nextTab) setActiveTab(nextTab.id);
    const tabs = e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    tabs?.[nextIdx]?.focus();
  };

  return (
    <>
      {/* ── Section 2: Realtime Voice & Multi-Provider AI Core ───────── */}
      <section
        id="voice-core"
        aria-labelledby="voice-core-heading"
        className="mx-auto max-w-[1340px] px-4 py-16 sm:px-6 lg:py-24"
      >
        <div className="hud-reveal mb-10 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="font-mono text-xs tracking-[0.22em] text-cyan-300 uppercase">
              01 // Neural Runtime Architecture
            </p>
            <h2
              id="voice-core-heading"
              className="font-hud mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl"
            >
              Voice-First Intelligence With Hardened Cloud Relay
            </h2>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-slate-300">
            Built on Cloudflare Workers and TanStack Start for sub-second streaming, automatic model
            failover, and seamless local-to-cloud memory synchronization.
          </p>
        </div>

        <div className="hud-reveal hud-panel overflow-hidden p-4 sm:p-7">
          {/* WAI-ARIA Tabs */}
          <div
            role="tablist"
            aria-label="Core capability channels"
            className="mb-6 flex flex-wrap gap-2 border-b border-cyan-400/15 pb-4"
          >
            {VOICE_TABS.map((tab, idx) => {
              const selected = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  id={`tab-${tab.id}`}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  aria-controls={`panel-${tab.id}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(e) => onTabKeyDown(e, idx)}
                  className={`inline-flex min-h-[40px] items-center gap-2 rounded-md border px-4 py-2 font-mono text-xs tracking-wider uppercase transition ${
                    selected
                      ? "border-cyan-400 bg-cyan-400/15 text-cyan-100 shadow-[0_0_20px_-6px_rgba(34,211,238,0.65)]"
                      : "border-white/10 bg-white/[0.03] text-slate-300 hover:border-cyan-400/40 hover:text-white"
                  }`}
                >
                  <Waypoints className="size-3.5 text-cyan-300" aria-hidden="true" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Active Tab Panel */}
          <div
            id={`panel-${currentTab.id}`}
            role="tabpanel"
            aria-labelledby={`tab-${currentTab.id}`}
            className="grid gap-8 lg:grid-cols-[1.2fr_0.9fr] lg:items-center"
          >
            <div>
              <span className="inline-flex items-center gap-2 rounded border border-amber-400/35 bg-amber-400/10 px-2.5 py-1 font-mono text-[0.68rem] tracking-widest text-amber-200 uppercase">
                <Radio className="size-3.5" aria-hidden="true" />
                {currentTab.tag}
              </span>
              <h3 className="font-hud mt-4 text-2xl font-semibold text-white sm:text-3xl">
                {currentTab.title}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
                {currentTab.summary}
              </p>

              <ul className="mt-6 space-y-3">
                {currentTab.bullets.map((line) => (
                  <li key={line} className="flex items-start gap-2.5 text-sm text-slate-200">
                    <span
                      aria-hidden="true"
                      className="mt-1.5 size-1.5 shrink-0 rounded-full bg-cyan-400"
                    />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-7 flex flex-wrap gap-3">
                <Link
                  to="/app"
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-md border border-cyan-300/60 bg-cyan-400 px-5 py-2.5 font-mono text-xs font-semibold tracking-wider text-slate-950 uppercase transition hover:bg-cyan-300"
                >
                  Open Live Console
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/auth"
                  search={{ next: "/app" }}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-md border border-white/20 bg-white/[0.04] px-5 py-2.5 font-mono text-xs font-medium tracking-wider text-slate-100 uppercase transition hover:border-amber-300/60 hover:text-amber-200"
                >
                  Configure Cloud Sync
                </Link>
              </div>
            </div>

            {/* Right Telemetry Schematic Card */}
            <div className="rounded-xl border border-cyan-400/20 bg-slate-950/85 p-5">
              <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3 font-mono text-[0.68rem] tracking-widest text-slate-300 uppercase">
                <span className="inline-flex items-center gap-1.5">
                  <Cpu className="size-3.5 text-cyan-300" aria-hidden="true" />
                  Pipeline Telemetry
                </span>
                <span className="text-emerald-300">ONLINE</span>
              </div>

              <dl className="space-y-3">
                {currentTab.telemetry.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.02] px-3.5 py-2.5"
                  >
                    <dt className="font-mono text-xs text-slate-300 uppercase">{item.label}</dt>
                    <dd
                      className={`font-mono text-xs font-semibold ${
                        item.accent === "gold" ? "text-amber-300" : "text-cyan-300"
                      }`}
                    >
                      {item.value}
                    </dd>
                  </div>
                ))}
              </dl>

              <div className="mt-5 rounded-lg border border-cyan-400/15 bg-cyan-950/25 p-3 font-mono text-[0.7rem] text-cyan-200">
                <div className="flex items-center justify-between text-slate-300">
                  <span>Edge Security Layer</span>
                  <span className="text-amber-300">VERIFIED</span>
                </div>
                <p className="mt-1.5 leading-relaxed text-cyan-100/90">
                  Origin check + Workers RateLimiter active on{" "}
                  <code className="text-amber-200">/api/chat</code>,{" "}
                  <code className="text-amber-200">/api/live</code>, and{" "}
                  <code className="text-amber-200">/api/public/tts</code>.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Section 3: System Capabilities Matrix ───────────────────── */}
      <section
        id="capabilities"
        aria-labelledby="capabilities-heading"
        className="mx-auto max-w-[1340px] px-4 py-12 sm:px-6 lg:py-20"
      >
        <div className="hud-reveal mb-10 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="font-mono text-xs tracking-[0.22em] text-amber-300 uppercase">
              02 // Modular Subsystems
            </p>
            <h2
              id="capabilities-heading"
              className="font-hud mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl"
            >
              Built Like A Command Deck, Fast Enough For Daily Work
            </h2>
          </div>
          <span className="font-mono text-xs text-slate-300">WEB · PWA · WINDOWS DESKTOP</span>
        </div>

        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SYSTEM_CAPABILITIES.map((cap) => {
            const Icon = cap.icon;
            return (
              <li key={cap.code} className="hud-reveal hud-panel flex flex-col justify-between p-5">
                <div>
                  <div className="mb-4 flex items-center justify-between">
                    <span className="grid size-10 place-items-center rounded-lg border border-cyan-400/30 bg-cyan-400/10 text-cyan-300">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <span className="font-mono text-[0.65rem] tracking-widest text-amber-300/90">
                      {cap.code}
                    </span>
                  </div>
                  <h3 className="font-hud text-lg font-semibold text-white">{cap.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-300">{cap.detail}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* ── Section 4: Windows Desktop & Electron Companion ─────────── */}
      <section
        id="desktop-companion"
        aria-labelledby="desktop-heading"
        className="mx-auto max-w-[1340px] px-4 py-14 sm:px-6 lg:py-22"
      >
        <div className="hud-reveal hud-panel grid gap-8 p-5 sm:p-8 lg:grid-cols-[1.05fr_1fr] lg:items-center">
          <div>
            <p className="inline-flex items-center gap-2 font-mono text-xs tracking-[0.2em] text-amber-300 uppercase">
              <Monitor className="size-4" aria-hidden="true" />
              03 // Windows Electron Companion
            </p>
            <h2
              id="desktop-heading"
              className="font-hud mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl"
            >
              Take J.A.R.V.I.S. Native With Global Hotkeys, Local Whisper &amp; OS Control
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
              Run the streamlined Windows desktop app (v1.0.0) alongside your workflow: summon
              J.A.R.V.I.S. from any app with Ctrl+Shift+J, transcribe speech 100% offline with Local
              Whisper, and run local Ollama + Windows OS commands with zero API credits.
            </p>

            {/* Companion Mode Toggle */}
            <div
              className="mt-6 flex flex-wrap gap-2"
              role="group"
              aria-label="Desktop companion features"
            >
              <button
                type="button"
                aria-pressed={companionMode === "tray"}
                onClick={() => setCompanionMode("tray")}
                className={`inline-flex min-h-[38px] items-center gap-2 rounded-md border px-3.5 py-2 font-mono text-xs uppercase transition ${
                  companionMode === "tray"
                    ? "border-cyan-400 bg-cyan-400/15 text-cyan-100"
                    : "border-white/15 bg-white/[0.03] text-slate-300 hover:text-white"
                }`}
              >
                <Keyboard className="size-3.5 text-cyan-300" aria-hidden="true" />
                System Tray &amp; Hotkeys
              </button>
              <button
                type="button"
                aria-pressed={companionMode === "local"}
                onClick={() => setCompanionMode("local")}
                className={`inline-flex min-h-[38px] items-center gap-2 rounded-md border px-3.5 py-2 font-mono text-xs uppercase transition ${
                  companionMode === "local"
                    ? "border-amber-400 bg-amber-400/15 text-amber-100"
                    : "border-white/15 bg-white/[0.03] text-slate-300 hover:text-white"
                }`}
              >
                <Hand className="size-3.5 text-amber-300" aria-hidden="true" />
                Offline AI &amp; OS Control
              </button>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <a
                href={WINDOWS_DOWNLOAD_URL}
                download={HAS_DIRECT_INSTALLER ? "J.A.R.V.I.S.Setup.1.0.0.exe" : undefined}
                onClick={() => onDownloadStart?.()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-amber-300/60 bg-amber-400 px-5 py-2.5 font-mono text-xs font-semibold tracking-wider text-slate-950 uppercase transition hover:bg-amber-300"
              >
                <Download className="size-4" aria-hidden="true" />
                {HAS_DIRECT_INSTALLER ? "Download Windows .exe" : "Download Windows Release"}
              </a>

              <a
                href={SOURCE_ARCHIVE_URL}
                download="jarvis-main.zip"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-cyan-400/40 bg-cyan-400/10 px-4 py-2.5 font-mono text-xs font-medium tracking-wider text-cyan-100 uppercase transition hover:border-cyan-300 hover:bg-cyan-400/20"
              >
                <FileArchive className="size-4 text-cyan-300" aria-hidden="true" />
                Download Source (.zip)
              </a>

              {HAS_EXTERNAL_MOBILE_DOWNLOAD ? (
                <a
                  href={MOBILE_DOWNLOAD_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-emerald-400/45 bg-emerald-400/12 px-4 py-2.5 font-mono text-xs font-medium tracking-wider text-emerald-200 uppercase transition hover:border-emerald-300 hover:bg-emerald-400/20"
                >
                  <Smartphone className="size-4 text-emerald-300" aria-hidden="true" />
                  Download for Mobile
                </a>
              ) : (
                <Link
                  to="/mobile"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-emerald-400/45 bg-emerald-400/12 px-4 py-2.5 font-mono text-xs font-medium tracking-wider text-emerald-200 uppercase transition hover:border-emerald-300 hover:bg-emerald-400/20"
                >
                  <Smartphone className="size-4 text-emerald-300" aria-hidden="true" />
                  Download for Mobile
                </Link>
              )}

              {pwa.canInstall && (
                <button
                  type="button"
                  onClick={() => void pwa.install()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-white/25 bg-white/[0.06] px-4 py-2.5 font-mono text-xs font-medium tracking-wider text-white uppercase transition hover:border-cyan-300"
                >
                  <ArrowUpRight className="size-4 text-cyan-300" aria-hidden="true" />
                  Install Web App
                </button>
              )}
            </div>
            <p className="mt-3 font-mono text-[0.7rem] text-slate-300">
              {pwa.installed
                ? "Installed as a standalone Web App. "
                : "Windows installer packages built on GitHub Releases (.exe), or run "}
              {!pwa.installed && (
                <>
                  <code className="text-cyan-300">npm run desktop</code> from the source archive.
                </>
              )}
            </p>
          </div>

          {/* Right Hardware Spec Readout */}
          <div className="rounded-xl border border-cyan-400/20 bg-slate-950/85 p-5">
            {companionMode === "tray" ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-3 font-mono text-xs">
                  <span className="text-cyan-300 uppercase">ELECTRON WRAPPER // WIN32</span>
                  <span className="text-slate-300">ALWAYS SYNCHRONIZED</span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
                    <div className="flex items-center gap-2 font-mono text-xs text-cyan-200">
                      <TerminalSquare className="size-4 text-cyan-300" aria-hidden="true" />
                      Global Hotkey
                    </div>
                    <p className="mt-1.5 font-mono text-xs text-slate-300">
                      <code className="text-amber-300">Ctrl+Shift+J</code> or{" "}
                      <code className="text-amber-300">Alt+Space</code>
                    </p>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
                    <div className="flex items-center gap-2 font-mono text-xs text-cyan-200">
                      <Layers className="size-4 text-amber-300" aria-hidden="true" />
                      Clean Exit &amp; Tray
                    </div>
                    <p className="mt-1.5 text-xs text-slate-300">
                      Terminates background Python workers cleanly on close with no lingering audio.
                    </p>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
                    <div className="flex items-center gap-2 font-mono text-xs text-cyan-200">
                      <Globe className="size-4 text-cyan-300" aria-hidden="true" />
                      Live Hosted Core
                    </div>
                    <p className="mt-1.5 text-xs text-slate-300">
                      Loads the Cloudflare Workers deployment so AI & sync updates stay instant.
                    </p>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
                    <div className="flex items-center gap-2 font-mono text-xs text-cyan-200">
                      <KeyRound className="size-4 text-amber-300" aria-hidden="true" />
                      Permission Gated
                    </div>
                    <p className="mt-1.5 text-xs text-slate-300">
                      Explicit desktop prompts govern microphone, notifications, and camera
                      hardware.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-3 font-mono text-xs">
                  <span className="text-amber-300 uppercase">LOCAL ENGINE // OLLAMA + WHISPER</span>
                  <span className="text-cyan-300">ZERO API CREDITS</span>
                </div>
                <ul className="space-y-2.5 text-xs text-slate-200">
                  <li className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2">
                    <span className="font-mono text-cyan-200">Local Ollama (llama3.2:1b)</span>
                    <span className="font-mono text-amber-300">Pre-Warmed Chat</span>
                  </li>
                  <li className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2">
                    <span className="font-mono text-cyan-200">Offline Local Whisper STT</span>
                    <span className="font-mono text-slate-300">Zero-Key Voice Input</span>
                  </li>
                  <li className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2">
                    <span className="font-mono text-cyan-200">Open Apps &amp; Local Files</span>
                    <span className="font-mono text-slate-300">VS Code · Resume · Folders</span>
                  </li>
                  <li className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2">
                    <span className="font-mono text-cyan-200">Display, Audio &amp; Media</span>
                    <span className="font-mono text-amber-300">Volume · Brightness · Lock</span>
                  </li>
                </ul>
                <p className="flex items-center gap-2 font-mono text-[0.7rem] text-cyan-200">
                  <Volume2 className="size-3.5 text-amber-300" aria-hidden="true" />
                  Runs locally on your PC — cloud keys only needed if you use DeepResearch or
                  CoderX.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ── Bottom Reactor Portal CTA ───────────────────────────────── */}
      <section
        aria-labelledby="cta-heading"
        className="mx-auto max-w-[1340px] px-4 pt-6 pb-20 sm:px-6"
      >
        <div className="hud-reveal hud-panel flex flex-col items-start justify-between gap-6 px-6 py-8 sm:px-10 md:flex-row md:items-center">
          <div>
            <p className="inline-flex items-center gap-2 font-mono text-xs tracking-[0.2em] text-cyan-300 uppercase">
              <Bot className="size-4" aria-hidden="true" />
              Ready For Handoff
            </p>
            <h2
              id="cta-heading"
              className="font-hud mt-2 text-2xl font-bold text-white sm:text-3xl"
            >
              Step Inside the J.A.R.V.I.S. AI Operating Console
            </h2>
            <p className="mt-1.5 text-sm text-slate-300">
              Start immediately as a guest or sign in to synchronize threads, reminders, and custom
              assistant tuning across devices.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/app"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-cyan-300/70 bg-cyan-400 px-6 py-2.5 font-mono text-xs font-semibold tracking-wider text-slate-950 uppercase transition hover:bg-cyan-300"
            >
              Launch J.A.R.V.I.S. OS
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </Link>
            <Link
              to="/auth"
              search={{ next: "/app" }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-white/20 bg-white/[0.04] px-5 py-2.5 font-mono text-xs font-medium tracking-wider text-slate-100 uppercase transition hover:border-amber-300/60 hover:text-amber-200"
            >
              Sign In
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
