import { createFileRoute } from "@tanstack/react-router";
import { Component, Suspense, lazy, type ErrorInfo, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlarmClock, BellRing, Radio, Timer, Volume2, VolumeX } from "lucide-react";
import { toast } from "sonner";
import { Header } from "@/components/Header/Header";
import { LeftSidebar, type LeftQuickAction } from "@/components/Sidebar/LeftSidebar";
import { type AiStats } from "@/components/Stats/StatsSidebar";
import { SideDrawer } from "@/components/Hud/SideDrawer";
import { BrowserAutomationCard } from "@/components/Hud/BrowserAutomationCard";
import { ProactiveBar } from "@/components/Proactive/ProactiveBar";
import { FocusTimerPill } from "@/components/Proactive/FocusTimerPill";
import { Orb } from "@/components/Orb/Orb";
import { OrbLaunchRing } from "@/components/Orb/OrbLaunchRing";
import { ChatPanel, type Message, type MessageSource } from "@/components/Chat/ChatPanel";
import type { CVerifyInfo } from "@/components/Chat/MarkdownContent";
import { matchProtocolCommand, type ProtocolId } from "@/services/protocols";
import { BootScreen } from "@/components/Boot/BootScreen";
import { LaunchOverlay, type LaunchTarget } from "@/components/Launch/LaunchOverlay";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

const LiveMode = lazy(() =>
  import("@/components/Live/LiveMode").then((m) => ({ default: m.LiveMode })),
);
const SettingsPanel = lazy(() =>
  import("@/components/Settings/SettingsPanel").then((m) => ({ default: m.SettingsPanel })),
);
const CommandPalette = lazy(() =>
  import("@/components/Hud/CommandPalette").then((m) => ({ default: m.CommandPalette })),
);
const ApiKeyGuideModal = lazy(() =>
  import("@/components/Settings/ApiKeyGuideModal").then((m) => ({ default: m.ApiKeyGuideModal })),
);
const AuthCard = lazy(() =>
  import("@/components/Auth/AuthCard").then((m) => ({ default: m.AuthCard })),
);
import { useSettings, PERSONA_PRESETS } from "@/hooks/useSettings";
import { useThreads, pruneMessages } from "@/hooks/useThreads";
import { useVoice, type OrbState } from "@/hooks/useVoice";
import { useMemory } from "@/hooks/useMemory";
import { useDiagnostics } from "@/hooks/useDiagnostics";
import {
  useReminders,
  requestDesktopAlertPermission,
  sendDesktopAlert,
  playAlertChime,
  playAlarmPulse,
  unlockReminderAudio,
} from "@/hooks/useReminders";
import { useAuth } from "@/hooks/useAuth";
import { useSoundTriggers } from "@/hooks/useSoundTriggers";
import { useCloudSync } from "@/hooks/useCloudSync";
import { useOperatorProfiles } from "@/hooks/useOperatorProfiles";
import { supabase } from "@/integrations/supabase/client";
import { playStartupChime } from "@/lib/startup-sound";
import { analyzeUtterance } from "@/lib/nlu";
import {
  isBrowserAutomationRequest,
  buildDeterministicBrowserPlan,
  parseStructuredBrowserPlan,
  BROWSER_PLANNER_SYSTEM_PROMPT,
  type BrowserAutomationProgress,
  type BrowserAutomationResult,
  type BrowserPlan,
} from "@/services/browser-planner";
import {
  parseCommand,
  parseLocalControlCommand,
  executeLocalControlCommand,
  parseLocalUtility,
  launch,
  siteLabel,
  type LocalControlPayload,
  type LocalControlActionResult,
} from "@/services/automation";
import {
  parseReminder,
  parseTimer,
  handleTaskCommand,
  handleSystemStatusCommand,
  suggestNext,
  formatDue,
  formatReminderTime,
  type Reminder,
  type Suggestion,
} from "@/services/proactive";
import { parseCalendarCommand, formatWhen } from "@/services/calendar-command";
import { createCalendarTask, listCalendarTasks } from "@/lib/calendar.functions";

type OllamaStatusResult = {
  running: boolean;
  installed: boolean;
  baseUrl: string;
  model: string;
  modelAvailable: boolean;
  models: Array<{ name: string; size: number }>;
  error?: string;
};

type OllamaChatEvent = {
  requestId: string;
  type: "delta" | "done" | "error";
  delta?: string;
  error?: string;
  model?: string;
  durationMs?: number;
  evalCount?: number;
  aborted?: boolean;
};

type DesktopBridge = {
  isDesktop?: boolean;
  hideToTray?: () => void;
  openExternal?: (url: string) => void;
  setVoiceShortcut?: (accel: string) => void;
  focusMain?: () => void;
  setFloatingOrb?: (on: boolean) => void;
  setTransparentMode?: (on: boolean) => void;
  getFloatingOrb?: () => Promise<boolean>;
  updateOrbState?: (patch: {
    aiState?: string;
    snapEnabled?: boolean;
    timerText?: string;
    alertActive?: boolean;
  }) => void;
  setAutoLaunch?: (on: boolean) => void;
  runLocalAction?: (payload: LocalControlPayload) => Promise<LocalControlActionResult>;
  ollamaStatus?: (opts?: { baseUrl?: string; model?: string }) => Promise<OllamaStatusResult>;
  ollamaPullModel?: (opts?: {
    baseUrl?: string;
    model?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  ollamaChatStart?: (payload: {
    requestId: string;
    baseUrl?: string;
    model?: string;
    system?: string;
    messages: Array<{ role: string; content: string }>;
    temperature?: number;
  }) => Promise<{ ok: boolean; error?: string }>;
  ollamaChatAbort?: (requestId: string) => void;
  runBrowserPlan?: (payload: {
    taskId: string;
    label: string;
    steps: BrowserPlan["steps"];
  }) => Promise<BrowserAutomationResult>;
  cancelBrowserTask?: () => Promise<{ ok: boolean }>;
  confirmBrowserAction?: (payload: { taskId: string; approved: boolean }) => Promise<{ ok: boolean }>;
  onBrowserAutomationEvent?: (cb: (event: BrowserAutomationProgress) => void) => () => void;
  onFloatingOrbChange?: (cb: (on: boolean) => void) => () => void;
  onToggleSnapTrigger?: (cb: () => void) => () => void;
  onOrbAnalyzeClipboard?: (cb: () => void) => () => void;
  onOrbSubmitCommand?: (cb: (text: string) => void) => () => void;
  onOpenSettings?: (cb: () => void) => () => void;
  onSessionReset?: (cb: () => void) => () => void;
  checkForUpdates?: () => Promise<{
    ok: boolean;
    currentVersion?: string;
    latestVersion?: string;
    updateAvailable?: boolean;
    downloadUrl?: string;
    releaseNotes?: string;
  }>;
  installUpdate?: (downloadUrl: string) => Promise<{ ok: boolean; error?: string }>;
  onUpdaterProgress?: (
    cb: (prog: { status: string; percent?: number; error?: string }) => void,
  ) => () => void;
  onOllamaChatEvent?: (cb: (event: OllamaChatEvent) => void) => () => void;
  onAutoLaunchChange?: (cb: (on: boolean) => void) => () => void;
  onHotkeyVoice?: (cb: () => void) => () => void;
};

function getDesktopBridge(): DesktopBridge | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { jarvisDesktop?: DesktopBridge }).jarvisDesktop;
}

function formatShortcutLabel(accel: string): string {
  return accel.replace("CommandOrControl", "Ctrl").replace(/\+/g, "+");
}

function isDeepResearchQuery(text: string): boolean {
  return /\b(?:deep\s+research|web\s+research|research\s+(?:this|on|about|into)|search\s+(?:the\s+)?web|search\s+today(?:'s)?|latest\s+(?:news|updates|headlines)|live\s+(?:news|updates|data)|current\s+(?:news|price|weather|score|stock)|look\s+up\s+online|find\s+(?:sources|citations)|fact[\s-]check)\b/i.test(
    text,
  );
}

function matchesShortcut(e: KeyboardEvent, accel: string): boolean {
  const key = e.key.toLowerCase();
  switch (accel) {
    case "Alt+J":
      return e.altKey && !e.ctrlKey && !e.metaKey && key === "j";
    case "Alt+Space":
      return e.altKey && !e.ctrlKey && !e.metaKey && e.code === "Space";
    case "CommandOrControl+Shift+Space":
      return (e.ctrlKey || e.metaKey) && e.shiftKey && e.code === "Space";
    case "CommandOrControl+Shift+J":
    default:
      return (e.ctrlKey || e.metaKey) && e.shiftKey && key === "j";
  }
}

export const Route = createFileRoute("/app")({
  head: () => ({
    meta: [
      { title: "Console · J.A.R.V.I.S. AI OS — Indus Forge" },
      {
        name: "description",
        content:
          "Launch the live J.A.R.V.I.S. AI OS workspace with real-time neural voice, multi-provider AI streaming, memory sync, and desktop controls.",
      },
      { property: "og:title", content: "Console · J.A.R.V.I.S. AI OS — Indus Forge" },
      {
        property: "og:description",
        content:
          "Launch the live J.A.R.V.I.S. AI OS workspace with real-time neural voice, multi-provider AI streaming, memory sync, and desktop controls.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://jarvizz-ai.vercel.app/app" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://jarvizz-ai.vercel.app/app" }],
  }),
  validateSearch: (search: Record<string, unknown>): { openSettings?: string } =>
    typeof search["openSettings"] === "string" ? { openSettings: search["openSettings"] } : {},
  component: Index,
});

function dayLabel(at?: number) {
  if (!at) return "";
  const days = Math.floor((Date.now() - at) / 86400000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
}

function greetingFor(date: Date) {
  const h = date.getHours();
  if (h < 12) return "Good Morning";
  if (h < 17) return "Good Afternoon";
  return "Good Evening";
}

/** Strips fenced code blocks so TTS speaks explanations instead of reading raw C/Python syntax aloud. */
function speakableText(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " Code block ready. ")
    .replace(/```[\s\S]*$/g, "")
    .trim();
}

/** Splits streamed text into speakable sentences so audio starts before the reply ends. */
function nextSentence(text: string, from: number) {
  const rest = text.slice(from);
  // Hold back while inside an unclosed fenced code block so code isn't spoken aloud.
  const openFences = (text.slice(0, from).match(/```/g) ?? []).length;
  if (openFences % 2 === 1) {
    const closeIdx = rest.indexOf("```");
    if (closeIdx === -1) return null;
    return { segment: "Code block ready.", end: from + closeIdx + 3 };
  }
  const fenceStart = rest.indexOf("```");
  if (fenceStart !== -1 && fenceStart < 12) {
    const closeIdx = rest.indexOf("```", fenceStart + 3);
    if (closeIdx === -1) return null;
    return { segment: "Code block ready.", end: from + closeIdx + 3 };
  }
  const match = /[.!?…]\s|\n/.exec(rest);
  if (!match || match.index === undefined) return null;
  const end = from + match.index + 1;
  const segment = speakableText(text.slice(from, end));
  return segment.length >= 12 ? { segment, end } : null;
}

class PanelErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  override state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[jarvis-ui] PanelErrorBoundary:", error, info.componentStack);
  }

  override render() {
    if (this.state.error) {
      return (
        <div className="panel flex flex-col items-center justify-center gap-3 p-6 text-center">
          <p className="font-mono text-xs tracking-wider text-destructive uppercase">
            Console Panel Error
          </p>
          <p className="max-w-md text-xs text-muted-foreground">{this.state.error.message}</p>
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            className="rounded-lg border border-border bg-white/[0.05] px-3 py-1.5 text-xs text-foreground transition hover:border-white/25"
          >
            Recover Panel
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function Index() {
  const { openSettings: initialSettingsTab } = Route.useSearch();
  const { user, signedIn, ready, authError, clearAuthError } = useAuth();
  const operatorProfiles = useOperatorProfiles();
  const scopeKey =
    ready && signedIn && user?.id
      ? `user:${user.id}`
      : `local:${operatorProfiles.activeProfile.id}`;
  const [syncBannerDismissed, setSyncBannerDismissed] = useState(false);
  const { settings, update, applyAll, setNow, loaded, dirty, save, discard } =
    useSettings(scopeKey);
  const memory = useMemory(scopeKey);
  /** Latest interim transcript — used as a fallback when wake-word capture times out. */
  const interimRef = useRef("");
  const voice = useVoice({
    voiceURI: settings.voiceURI,
    lang: settings.micLang,
    continuous: settings.micMode === "continuous" && settings.micContinuous,
    apiKeys: settings.apiKeys,
    onError: (m) => toast.error(m),
    onInterim: (t) => {
      const isUiStatus =
        t === "Listening…" ||
        t === "Transcribing…" ||
        t.startsWith("Didn't catch that");
      if (isUiStatus) {
        interimRef.current = "";
        return;
      }
      interimRef.current = t;
      setInput(t);
    },
  });

  const [booting, setBooting] = useState(true);
  const {
    threads,
    activeThread,
    activeId: activeThreadId,
    messages,
    setMessages,
    loaded: historyLoaded,
    createThread,
    selectThread,
    renameThread,
    deleteThread,
    clearAllThreads,
    exportThread,
  } = useThreads(scopeKey);
  const [input, setInput] = useState("");
  /** Image staged in the composer, sent with the next message. */
  const [pendingImage, setPendingImage] = useState<{ dataUrl: string; name: string } | null>(null);

  /** Stage (or clear) an image attachment for the next message. */
  const attachImage = useCallback((file: File | null) => {
    if (!file) {
      setPendingImage(null);
      return;
    }
    if (!file.type.startsWith("image/")) {
      toast.error("That file isn't an image.");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      toast.error("Image is too large (max 4 MB).");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : null;
      if (dataUrl) setPendingImage({ dataUrl, name: file.name });
    };
    reader.onerror = () => toast.error("Couldn't read that image.");
    reader.readAsDataURL(file);
  }, []);

  const [busy, setBusy] = useState(false);
  // Which provider in the fallback chain answered the most recent message.
  const [lastProvider, setLastProvider] = useState<string | null>(null);
  const voiceOn = settings.voiceOutput;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<string>("edit");
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [apiKeyGuideOpen, setApiKeyGuideOpen] = useState(false);
  const [scheduledPopup, setScheduledPopup] = useState<{
    id: string;
    text: string;
    dueAt: number;
  } | null>(null);
  const apiKeyGuideCheckedRef = useRef(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [chatMinimized, setChatMinimized] = useState(false);
  const [leftDrawerOpen, setLeftDrawerOpen] = useState(false);
  const [liveOpen, setLiveOpen] = useState(false);
  const [browserTask, setBrowserTask] = useState<BrowserAutomationProgress | null>(null);
  const [isDesktopApp, setIsDesktopApp] = useState(false);
  const lastSiteKeyRef = useRef<string | null>(null);
  const [greeting, setGreeting] = useState("Good Day");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [firedAlerts, setFiredAlerts] = useState<Reminder[]>([]);
  const [stats, setStats] = useState<AiStats>({
    model: "Neural Core v2 · Streamed",
    responseMs: 0,
    voiceMs: 0,
    tokens: 0,
    search: "Active (Secure)",
    confidence: 99.2,
    memory: "Synced (Local)",
  });

  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const pttBuffer = useRef<string[]>([]);
  const [launchTarget, setLaunchTarget] = useState<LaunchTarget | null>(null);
  const submitRef = useRef<(text: string) => void>(() => {});

  const { diagnostics, record, reset: resetDiagnostics } = useDiagnostics((lite) => {
    if (lite) toast.info("Adaptive mode: visuals throttled to keep responses instant.");
  });

  const say = useCallback(
    (text: string) => {
      if (!voiceOn) return;
      const t = performance.now();
      voice.speak(text);
      setStats((s) => ({ ...s, voiceMs: Math.round(performance.now() - t) + 180 }));
    },
    [voice, voiceOn],
  );

  const push = useCallback(
    (role: Message["role"], content: string, image?: string) =>
      setMessages((m) => [
        ...m,
        { id: crypto.randomUUID(), role, content, at: Date.now(), ...(image ? { image } : {}) },
      ]),
    [setMessages],
  );

  const reminders = useReminders((r) => {
    const isTimer = r.kind === "timer";
    const line = isTimer
      ? `${r.text} complete, ${settings.userName}.`
      : `Reminder, ${settings.userName}: ${r.text}.`;
    setFiredAlerts((list) => [...list.filter((x) => x.id !== r.id), r]);
    push("assistant", line);
    playAlertChime();
    playAlarmPulse();
    sendDesktopAlert(isTimer ? "Focus Timer Complete" : "Jarvis Alarm & Reminder", r.text, r.id);
    say(line);
    toast.success(isTimer ? `Timer complete: ${r.text}` : `Reminder: ${r.text}`, {
      duration: 15000,
    });
  }, scopeKey);

  // Repeat alarm pulse every 2.6s while an alarm/timer pop-up is active (auto-stops after 60s or on dismiss/snooze).
  useEffect(() => {
    if (firedAlerts.length === 0) return;
    const interval = window.setInterval(() => {
      playAlarmPulse();
    }, 2600);
    const safetyStop = window.setTimeout(() => {
      window.clearInterval(interval);
    }, 60_000);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(safetyStop);
    };
  }, [firedAlerts.length]);

  // Blink browser tab title when any reminder/timer alert awaits acknowledgement.
  useEffect(() => {
    if (firedAlerts.length === 0) return;
    const prevTitle = document.title;
    const msg = `🔔 ${firedAlerts[0]!.text} · J.A.R.V.I.S.`;
    let toggle = false;
    document.title = msg;
    const id = setInterval(() => {
      toggle = !toggle;
      document.title = toggle ? prevTitle : msg;
    }, 1000);
    return () => {
      clearInterval(id);
      document.title = prevTitle;
    };
  }, [firedAlerts]);

  const cloud = useCloudSync({
    user,
    localReady: loaded && historyLoaded,
    settings,
    applySettings: applyAll,
    messages,
    setMessages,
    reminders: reminders.reminders,
    setReminders: reminders.replaceAll,
  });

  const signOut = useCallback(async () => {
    try {
      await supabase.auth.signOut();
    } catch {
      await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    }
    toast.success("Signed out. Local session retained on this device.");
  }, []);

  useEffect(() => {
    if (!authError) return;
    setAuthOpen(true);
  }, [authError]);

  useEffect(() => setGreeting(greetingFor(new Date())), []);

  useEffect(() => {
    setInput("");
    setPendingImage(null);
    setFiredAlerts([]);
    apiKeyGuideCheckedRef.current = false;
    try {
      setChatMinimized(
        localStorage.getItem(`rakz.assistant.chatMinimized.v1::${scopeKey}`) === "1",
      );
    } catch {
      setChatMinimized(false);
    }
  }, [scopeKey]);

  const toggleChatMinimized = useCallback(
    (next: boolean) => {
      setChatMinimized(next);
      try {
        localStorage.setItem(`rakz.assistant.chatMinimized.v1::${scopeKey}`, next ? "1" : "0");
      } catch {
        /* ignore */
      }
    },
    [scopeKey],
  );

  useEffect(() => {
    setStats((s) => ({
      ...s,
      memory: `${memory.facts.length} facts · ${cloud.hydrated ? "cloud synced" : "local"}`,
    }));
  }, [memory.facts.length, cloud.hydrated]);

  const orbState: OrbState = voice.listening
    ? "listening"
    : voice.speaking
      ? "speaking"
      : busy
        ? "thinking"
        : "idle";

  const executeProtocol = useCallback(
    async (id: ProtocolId) => {
      if (id === "morning_briefing") {
        const now = new Date();
        const timeStr = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        const dateStr = now.toLocaleDateString([], {
          weekday: "long",
          month: "short",
          day: "numeric",
        });
        const pendingCount = reminders.reminders.length;
        const reply = [
          `**Morning Briefing · ${dateStr} (${timeStr})**`,
          `• AI Engine: **${settings.aiMode === "local" ? `Local Ollama (${settings.ollamaModel})` : "Cloud Multi-Provider"}**`,
          `• Pending Reminders & Timers: **${pendingCount}**`,
          `• Long-Term Memory: **${memory.facts.length} facts**`,
          isDesktopApp
            ? "• Desktop Mode: **Active (Local Ollama + Whisper)**"
            : "• Edition: **Web / Mobile Workspace**",
        ].join("\n");
        push("assistant", reply);
        say(
          `${greetingFor(now)}, ${settings.userName}. It is ${timeStr}. You have ${pendingCount} pending reminder${pendingCount === 1 ? "" : "s"}, and all systems are online.`,
        );
        setStats((s) => ({ ...s, responseMs: 12, confidence: 100, search: "Protocol" }));
        return;
      }
      if (id === "deep_focus") {
        reminders.add("Deep Focus Sprint", Date.now() + 25 * 60_000, {
          kind: "timer",
          durationMs: 25 * 60_000,
        });
        const reply =
          "**Deep Focus Protocol Activated** — 25-minute Pomodoro sprint started. Stay locked in.";
        push("assistant", reply);
        say("Deep focus protocol activated. Twenty-five minute timer started.");
        toast.success("Deep Focus (25m) started");
        setStats((s) => ({ ...s, responseMs: 8, confidence: 100, search: "Protocol" }));
        return;
      }
      if (id === "coderx_workspace") {
        update("personaPreset", "coderx");
        if (isDesktopApp) {
          const cmd = parseLocalControlCommand("open vs code");
          if (cmd) void executeLocalControlCommand(cmd);
        }
        const reply =
          "**CoderX Workspace Protocol** — Zero-hallucination C11/Python engineering mode active.";
        push("assistant", reply);
        say("CoderX workspace protocol active.");
        toast.success("CoderX mode enabled");
        setStats((s) => ({ ...s, responseMs: 10, confidence: 100, search: "Protocol" }));
        return;
      }
      if (id === "night_ops") {
        update("orbHue", 350);
        update("personaPreset", "day-to-day");
        const reply =
          "**Stealth Night Ops Protocol** — Low-glare crimson HUD and concise Eco mode enabled.";
        push("assistant", reply);
        say("Night ops protocol engaged.");
        toast.success("Night Ops HUD engaged");
        setStats((s) => ({ ...s, responseMs: 8, confidence: 100, search: "Protocol" }));
        return;
      }
      const diagReply = [
        "**System Diagnostics Sweep**",
        `• Network: **${diagnostics.online ? "Online" : "Offline"}**`,
        `• Render FPS: **${diagnostics.fps || 60} fps**`,
        `• Avg Latency: **${diagnostics.avgTtfb ? `${diagnostics.avgTtfb}ms` : "Ready"}**`,
        `• AI Mode: **${settings.aiMode === "local" ? `Ollama (${settings.ollamaModel})` : "Cloud"}**`,
        `• Memory Store: **${memory.facts.length} facts**`,
      ].join("\n");
      push("assistant", diagReply);
      say("System diagnostics complete. All core modules nominal.");
      setStats((s) => ({ ...s, responseMs: 9, confidence: 100, search: "Diagnostics" }));
    },
    [
      diagnostics.avgTtfb,
      diagnostics.fps,
      diagnostics.online,
      isDesktopApp,
      memory.facts.length,
      push,
      reminders,
      say,
      settings.aiMode,
      settings.ollamaModel,
      settings.userName,
      update,
    ],
  );

  const submit = useCallback(
    async (
      raw: string,
      image?: string,
      opts?: { skipUserPush?: boolean; baseMessages?: Message[] },
    ) => {
      const text =
        raw.trim() ||
        (image
          ? "Describe this image — exact positions and dimensions of everything you see."
          : "");
      if (!text || busy) return;
      if (!opts?.skipUserPush) {
        setInput("");
        setPendingImage(null);
        setSuggestions([]);
        push("user", text, image);
        if (settings.echoUser && !image) say(text);
        if (image) say("Analysing the image now.");
      }

      const nlu = analyzeUtterance(text, {
        assistantName: settings.assistantName,
        activeSiteLabel: lastSiteKeyRef.current ? siteLabel(lastSiteKeyRef.current) : null,
      });
      const cleaned = nlu.commandText;

      if (!image) {
        // Zero-credit local utility routing (timers, reminders, tasks/notes, status, math/unit/tz/fx)
        const timerReq = parseTimer(cleaned || text);
        if (timerReq) {
          unlockReminderAudio();
          playAlertChime();
          void requestDesktopAlertPermission();
          reminders.add(timerReq.text, Date.now() + timerReq.durationMs, {
            kind: "timer",
            durationMs: timerReq.durationMs,
          });
          const reply = `Started ${timerReq.text} for ${formatDue(Date.now() + timerReq.durationMs)}.`;
          push("assistant", reply);
          say(reply);
          setStats((s) => ({ ...s, responseMs: 12, search: "Timer · 0 Credits" }));
          return;
        }

        const reminder = parseReminder(cleaned || text);
        if (reminder) {
          unlockReminderAudio();
          playAlertChime();
          void reminders.requestPermission();
          const created = reminders.add(reminder.text, reminder.dueAt, { kind: "reminder" });
          setScheduledPopup({ id: created.id, text: created.text, dueAt: created.dueAt });
          const whenClock = formatReminderTime(reminder.dueAt);
          const reply = `Reminder set: **${reminder.text}** — at **${whenClock}** (in ${formatDue(reminder.dueAt)}).`;
          push("assistant", reply);
          say(`Reminder set for ${whenClock}: ${reminder.text}.`);
          setStats((s) => ({ ...s, responseMs: 12, search: "Reminder · 0 Credits" }));
          return;
        }

        const cancelRem =
          /^(?:cancel|delete|remove|clear)\s+(?:all\s+)?reminders?(?:\s+#?(\d+))?$/i.exec(
            cleaned || text,
          );
        if (cancelRem) {
          const nonTimers = reminders.reminders.filter((r) => r.kind !== "timer");
          if (cancelRem[1]) {
            const pick = nonTimers[Number(cancelRem[1]) - 1];
            if (!pick) {
              const reply = `Reminder #${cancelRem[1]} not found.`;
              push("assistant", reply);
              return;
            }
            reminders.remove(pick.id);
            const reply = `Cancelled reminder: **${pick.text}**.`;
            push("assistant", reply);
            say(`Cancelled reminder ${pick.text}.`);
            return;
          }
          if (/\b(?:all|clear)\b/i.test(cleaned || text)) {
            nonTimers.forEach((r) => reminders.remove(r.id));
            const reply = nonTimers.length
              ? `Cleared ${nonTimers.length} reminder(s).`
              : "No pending reminders to clear.";
            push("assistant", reply);
            say(reply);
            return;
          }
        }

        const taskCmd = handleTaskCommand(cleaned || text);
        if (taskCmd) {
          push("assistant", taskCmd.reply);
          say(taskCmd.spoken ?? taskCmd.reply);
          setStats((s) => ({ ...s, responseMs: 5, confidence: 100, search: taskCmd.tag }));
          return;
        }

        const protocolId = matchProtocolCommand(cleaned || text);
        if (protocolId) {
          await executeProtocol(protocolId);
          return;
        }

        const sysStatus = await handleSystemStatusCommand(cleaned || text, {
          reminders: reminders.reminders,
          online: diagnostics.online,
          fps: diagnostics.fps,
          avgTtfb: diagnostics.avgTtfb,
          p95: diagnostics.p95,
        });
        if (sysStatus) {
          push("assistant", sysStatus.reply);
          say(sysStatus.spoken ?? sysStatus.reply);
          setStats((s) => ({ ...s, responseMs: 8, confidence: 100, search: sysStatus.tag }));
          return;
        }

        const utility = await parseLocalUtility(cleaned || text);
        if (utility) {
          push("assistant", utility.reply);
          say(utility.spoken ?? utility.reply);
          setStats((s) => ({ ...s, responseMs: 10, confidence: 100, search: utility.tag }));
          return;
        }
      }

      // Google Calendar: create tasks / read the agenda.
      const calendar = parseCalendarCommand(cleaned || text);
      if (calendar) {
        setBusy(true);
        try {
          if (calendar.kind === "create") {
            const event = await createCalendarTask({
              data: {
                summary: calendar.summary,
                startIso: calendar.startIso,
                durationMinutes: calendar.durationMinutes,
                timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata",
              },
            });
            const reply = `Added to your calendar: ${event.summary} — ${formatWhen(event.start)}.`;
            push("assistant", reply);
            say(reply);
          } else {
            const events = await listCalendarTasks({ data: { max: 5 } });
            const reply = events.length
              ? `Next up:\n${events.map((e) => `• ${e.summary} — ${formatWhen(e.start)}`).join("\n")}`
              : "Your calendar is clear for now.";
            push("assistant", reply);
            say(events.length ? "Here is your agenda." : "Your calendar is clear.");
          }
          setStats((s) => ({ ...s, search: "Calendar" }));
        } catch (err) {
          const reply = `Calendar link failed: ${err instanceof Error ? err.message : "unknown error"}`;
          push("assistant", reply);
          toast.error("Google Calendar request failed.");
        } finally {
          setBusy(false);
        }
        return;
      }

      if (!image) {
        const localControl = parseLocalControlCommand(cleaned || text);
        if (localControl) {
          setBusy(true);
          const startedControl = performance.now();
          try {
            const res = await executeLocalControlCommand(localControl);
            if (res) {
              push("assistant", res.reply);
              say(res.spoken ?? res.reply);
              setStats((s) => ({
                ...s,
                responseMs: Math.round(performance.now() - startedControl),
                confidence: 100,
                search: res.tag,
              }));
            }
          } finally {
            setBusy(false);
          }
          return;
        }
      }

      if (!image && isBrowserAutomationRequest(cleaned || text)) {
        const bridge = getDesktopBridge();
        if (bridge?.runBrowserPlan) {
          setBusy(true);
          const startedAuto = performance.now();
          try {
            let plan = buildDeterministicBrowserPlan(cleaned || text);

            // Use local Ollama as structured planner when a custom multi-step browser command isn't matched deterministically.
            if (!plan && bridge.ollamaChatStart && settings.aiMode === "local") {
              const planReqId = crypto.randomUUID();
              let planJson = "";
              await new Promise<void>((resolve) => {
                let unsub: (() => void) | undefined;
                const done = () => {
                  unsub?.();
                  resolve();
                };
                unsub = bridge.onOllamaChatEvent?.((evt) => {
                  if (evt.requestId !== planReqId) return;
                  if (evt.type === "delta" && evt.delta) planJson += evt.delta;
                  if (evt.type === "done" || evt.type === "error") done();
                });
                void bridge
                  .ollamaChatStart!({
                    requestId: planReqId,
                    baseUrl: settings.ollamaUrl.trim() || "http://localhost:11434",
                    model: settings.ollamaModel.trim() || "llama3.2:1b",
                    system: BROWSER_PLANNER_SYSTEM_PROMPT,
                    messages: [{ role: "user", content: cleaned || text }],
                    temperature: 0.1,
                  })
                  .then((r) => {
                    if (r && !r.ok) done();
                  })
                  .catch(done);
              });
              plan = parseStructuredBrowserPlan(planJson, cleaned || text);
            }

            if (plan) {
              const taskId = crypto.randomUUID();
              const res = await bridge.runBrowserPlan({
                taskId,
                label: plan.label,
                steps: plan.steps,
              });

              if (!res.ok) {
                const msg = res.cancelled
                  ? "Browser automation cancelled."
                  : `Browser automation failed: ${res.error || "unknown error"}`;
                push("assistant", msg);
                say(msg);
                if (res.cancelled) toast.info("Browser task cancelled.");
                else toast.error(res.error || "Browser automation failed.");
                return;
              }

              const items = (res.resultItems ?? []).slice(0, 6);
              const headings = (res.headings ?? []).slice(0, 5);
              let summary = "";

              // Summarize extracted page content with local Ollama when requested
              if (plan.needsSummary && bridge.ollamaChatStart && settings.aiMode === "local" && (res.text || items.length > 0)) {
                const sumReqId = crypto.randomUUID();
                const snippet = items.length
                  ? `Top items:\n${items.map((x, idx) => `${idx + 1}. ${x}`).join("\n")}\n\nPage excerpt: ${(res.text || "").slice(0, 1400)}`
                  : (res.text || "").slice(0, 1800);
                await new Promise<void>((resolve) => {
                  let unsub: (() => void) | undefined;
                  const done = () => {
                    unsub?.();
                    resolve();
                  };
                  unsub = bridge.onOllamaChatEvent?.((evt) => {
                    if (evt.requestId !== sumReqId) return;
                    if (evt.type === "delta" && evt.delta) summary += evt.delta;
                    if (evt.type === "done" || evt.type === "error") done();
                  });
                  void bridge
                    .ollamaChatStart!({
                      requestId: sumReqId,
                      baseUrl: settings.ollamaUrl.trim() || "http://localhost:11434",
                      model: settings.ollamaModel.trim() || "llama3.2:1b",
                      system: `Summarize the browser findings for "${text}" concisely in 2-4 bullet points or short sentences. Be factual and grounded only in the provided page content.`,
                      messages: [{ role: "user", content: snippet }],
                      temperature: 0.3,
                    })
                    .then((r) => {
                      if (r && !r.ok) done();
                    })
                    .catch(done);
                });
              }

              const fallbackList = items.length
                ? items.map((x, idx) => `${idx + 1}. ${x}`).join("\n")
                : headings.length
                  ? headings.map((h) => `• ${h}`).join("\n")
                  : (res.text || "").slice(0, 450);

              const finalReply = summary.trim()
                ? `**${res.title || plan.label}**\n\n${summary.trim()}`
                : `**${res.title || plan.label}**\n\n${fallbackList || "Task completed."}`;

              push("assistant", finalReply);
              say(
                summary.trim()
                  ? summary.trim().slice(0, 260)
                  : `Completed ${plan.label}.`,
              );
              toast.success(`Browser task completed: ${plan.label}`);
              setStats((s) => ({
                ...s,
                responseMs: Math.round(performance.now() - startedAuto),
                confidence: 99,
                search: "Browser CDP",
              }));
              return;
            }
          } finally {
            setBusy(false);
          }
        }
      }

      const command = parseCommand(cleaned || text, {
        activeSiteKey: lastSiteKeyRef.current,
      });
      if (command) {
        if (command.siteKey) {
          lastSiteKeyRef.current = command.siteKey;
        }
        const opened = launch(command.url, window);
        if (!opened) toast.info("Allow pop-ups for this site so I can launch pages instantly.");
        setLaunchTarget({
          label: command.label ?? "Portal",
          url: command.url,
          id: Date.now(),
          ok: opened,
        });
        push("assistant", command.reply);
        say(command.reply);
        setStats((s) => ({ ...s, responseMs: 40, confidence: 99.9, search: "Automation" }));
        return;
      }

      const learned = memory.learnFrom(text);
      if (learned) toast.success(`Remembered: ${learned}`);

      setBusy(true);
      const started = performance.now();
      let ttfb = 0;
      const assistantId = crypto.randomUUID();
      let acc = "";
      let sources: MessageSource[] = [];
      let verified: CVerifyInfo | undefined;
      let searchLabel = settings.webSearchEnabled ? "Web Grounding" : "Active (Secure)";
      let spokenUpTo = 0;
      let spokeAnything = false;

      try {
        const isEco = settings.personaPreset === "day-to-day";
        const isCoderX = settings.personaPreset === "coderx";
        const desktopBridge = getDesktopBridge();
        const deepResearch = Boolean(
          image || settings.webSearchEnabled || isDeepResearchQuery(text),
        );
        const requiresCloud = Boolean(deepResearch || isCoderX);
        const useLocalOllama = Boolean(
          desktopBridge?.ollamaChatStart && settings.aiMode === "local" && !requiresCloud,
        );
        if (requiresCloud && isDesktopApp) {
          const hasAnyApiKey = Object.values(settings.apiKeys ?? {}).some((k) =>
            Boolean(k?.trim()),
          );
          if (!hasAnyApiKey) {
            toast.info(
              isCoderX
                ? "CoderX mode requires an API key in Settings -> AI & Keys."
                : "Deep Research requires an API key in Settings -> AI & Keys.",
              {
                action: {
                  label: "Setup Key",
                  onClick: () => {
                    setSettingsTab("providers");
                    setSettingsOpen(true);
                  },
                },
              },
            );
          }
        }
        const sourceMessages = opts?.baseMessages ?? messages;
        const maxHistoryTurns = useLocalOllama ? 8 : isEco ? 6 : 20;
        const history = [
          // Older turns are sent as text only — image bytes stay with the latest turn.
          ...pruneMessages(opts?.skipUserPush ? sourceMessages.slice(0, -1) : sourceMessages).slice(
            -maxHistoryTurns,
          ),
          { role: "user" as const, content: text, at: Date.now() },
        ].map((m, i, arr) => {
          const daysOld = m.at ? Math.floor((Date.now() - m.at) / 86400000) : 0;
          const prefix =
            !useLocalOllama && m.role === "user" && daysOld >= 1 ? `[${dayLabel(m.at)}] ` : "";
          return {
            role: m.role,
            content: `${prefix}${m.content}`,
            ...(image && i === arr.length - 1 ? { image } : {}),
          };
        });

        const activePreset = PERSONA_PRESETS.find((p) => p.id === settings.personaPreset);
        const effectivePersona =
          settings.personaPreset === "custom"
            ? settings.persona
            : activePreset?.prompt || settings.persona;

        let flushTimer: number | null = null;
        const flushMessage = () => {
          flushTimer = null;
          setMessages((m) =>
            m.map((msg) =>
              msg.id === assistantId
                ? {
                    ...msg,
                    content: acc,
                    ...(sources.length > 0 ? { sources } : {}),
                    ...(verified ? { verified } : {}),
                  }
                : msg,
            ),
          );
        };

        const applyDelta = (delta: string) => {
          if (!delta) return;
          if (!ttfb) {
            ttfb = Math.round(performance.now() - started);
            setStats((s) => ({ ...s, responseMs: ttfb }));
          }
          acc += delta;
          if (flushTimer === null) {
            flushTimer = requestAnimationFrame(flushMessage);
          }
          // Start speaking as soon as the first sentence lands.
          let sentence = nextSentence(acc, spokenUpTo);
          while (sentence) {
            if (voiceOn) {
              voice.speakQueued(sentence.segment);
              spokeAnything = true;
            }
            spokenUpTo = sentence.end;
            sentence = nextSentence(acc, spokenUpTo);
          }
        };

        let streamError: string | null = null;

        if (useLocalOllama && desktopBridge?.ollamaChatStart) {
          const ollamaUrl = settings.ollamaUrl.trim() || "http://localhost:11434";
          const ollamaModel = settings.ollamaModel.trim() || "llama3.2:1b";

          setLastProvider("ollama");
          setStats((s) => ({ ...s, model: ollamaModel }));
          searchLabel = "Local AI · 0 Credits";

          setMessages((m) => [
            ...m,
            { id: assistantId, role: "assistant", content: "", at: Date.now() },
          ]);

          const factsList = memory.facts.slice(-5).map((f) => f.text);
          const nowContext = new Date().toLocaleString(undefined, {
            weekday: "short",
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          });
          const activeSiteCtx = lastSiteKeyRef.current
            ? `Active site/app context: ${siteLabel(lastSiteKeyRef.current)}.`
            : "";
          const pendingCtx =
            reminders.reminders.length > 0
              ? `Pending reminders/timers: ${reminders.reminders.length}.`
              : "";
          const localSystem = [
            `You are ${settings.assistantName}, a perceptive desktop AI assistant built by ROSHAN, Founder & CEO of INDUS FORGE.`,
            `Address the user as "${settings.userName}". Current local time: ${nowContext}.`,
            "Understand implied intent, conversational follow-ups, and tone nuances from the recent chat history. Answer directly and naturally in 1-4 concise sentences without repeating words or phrases.",
            nlu.nuanceHint ? `Nuance guidance: ${nlu.nuanceHint}` : "",
            activeSiteCtx,
            pendingCtx,
            factsList.length ? `Known user facts: ${factsList.join("; ")}.` : "",
            effectivePersona ? `Style: ${effectivePersona}` : "",
          ]
            .filter(Boolean)
            .join(" ");

          const requestId = crypto.randomUUID();
          await new Promise<void>((resolve, reject) => {
            let unsub: (() => void) | undefined;
            const cleanup = () => {
              if (unsub) {
                unsub();
                unsub = undefined;
              }
            };
            unsub = desktopBridge.onOllamaChatEvent?.((evt) => {
              if (evt.requestId !== requestId) return;
              if (evt.type === "delta" && evt.delta) {
                applyDelta(evt.delta);
              } else if (evt.type === "done") {
                if (evt.evalCount) {
                  setStats((s) => ({ ...s, tokens: s.tokens + (evt.evalCount ?? 0) }));
                }
                cleanup();
                resolve();
              } else if (evt.type === "error") {
                cleanup();
                reject(new Error(evt.error || "Local Ollama request failed."));
              }
            });

            void desktopBridge.ollamaChatStart!({
              requestId,
              baseUrl: ollamaUrl,
              model: ollamaModel,
              system: localSystem,
              messages: history.map((h) => ({ role: h.role, content: h.content })),
              temperature: isEco ? 0.3 : 0.6,
            })
              .then((res) => {
                if (res && !res.ok && res.error) {
                  cleanup();
                  reject(new Error(res.error));
                }
              })
              .catch((err) => {
                cleanup();
                reject(err);
              });
          });
        } else {
          const res = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              messages: history,
              assistantName: settings.assistantName,
              userName: settings.userName,
              persona:
                [effectivePersona, nlu.nuanceHint].filter(Boolean).join(" ") || undefined,
              personaPreset: settings.personaPreset,
              facts: isEco
                ? memory.facts.slice(-5).map((f) => f.text)
                : memory.facts.map((f) => f.text),
              providerOrder: settings.providerOrder || undefined,
              apiKeys: settings.apiKeys,
              providerModels: settings.providerModels,
              webSearch: settings.webSearchEnabled || deepResearch,
              searchApiKey: settings.searchApiKey || undefined,
            }),
          });

          if (!res.ok || !res.body) {
            const detail = await res.text().catch(() => "");
            let message = `Neural link failed [${res.status}]`;
            try {
              message = (JSON.parse(detail) as { error?: string }).error ?? message;
            } catch {
              /* keep default */
            }
            throw new Error(message);
          }

          const answeredBy = res.headers.get("X-AI-Provider");
          const answeredModel = res.headers.get("X-AI-Model");
          const answeredSearch = res.headers.get("X-AI-Search");
          if (answeredBy) setLastProvider(answeredBy);
          if (answeredModel) {
            setStats((s) => ({ ...s, model: answeredModel }));
          }
          if (answeredSearch) {
            searchLabel = `Grounded (${answeredSearch})`;
          }

          setMessages((m) => [
            ...m,
            { id: assistantId, role: "assistant", content: "", at: Date.now() },
          ]);

          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";

          const processChunk = (chunk: string) => {
            for (const rawLine of chunk.split(/\r?\n/)) {
              const line = rawLine.trim();
              if (!line.startsWith("data:")) continue;
              const payload = line.slice(5).trim();
              if (!payload || payload === "[DONE]") continue;
              try {
                const evt = JSON.parse(payload) as {
                  type?: string;
                  delta?: string;
                  text?: string;
                  part?: { text?: string };
                  sources?: MessageSource[];
                  provider?: string;
                  ok?: boolean;
                  compiler?: string;
                  diagnostics?: string[];
                  error?: { message?: string };
                  response?: {
                    output_text?: string;
                    output?: Array<{ content?: Array<{ text?: string }> }>;
                    usage?: { total_tokens?: number };
                  };
                };
                if (evt.type === "response.error" || evt.type === "error") {
                  streamError = evt.error?.message ?? "Upstream stream error.";
                }
                if (evt.type === "response.sources" && Array.isArray(evt.sources)) {
                  const seen = new Set(sources.map((s) => s.url));
                  const added = evt.sources.filter((s) => s?.url && !seen.has(s.url));
                  if (added.length > 0) {
                    sources = [...sources, ...added];
                    if (evt.provider) searchLabel = `Grounded (${evt.provider})`;
                    if (flushTimer === null) flushTimer = requestAnimationFrame(flushMessage);
                  }
                }
                if (evt.type === "response.replace_text" && typeof evt.text === "string") {
                  acc = evt.text;
                  spokenUpTo = Math.min(spokenUpTo, acc.length);
                  if (flushTimer === null) flushTimer = requestAnimationFrame(flushMessage);
                }
                if (evt.type === "response.verified" && typeof evt.ok === "boolean") {
                  verified = {
                    ok: evt.ok,
                    compiler: evt.compiler ?? "gcc",
                    diagnostics: Array.isArray(evt.diagnostics) ? evt.diagnostics : [],
                  };
                  if (flushTimer === null) flushTimer = requestAnimationFrame(flushMessage);
                }
                if (evt.type === "response.output_text.delta") applyDelta(evt.delta ?? "");
                if (evt.type === "response.output_text.done" && !acc && evt.text)
                  applyDelta(evt.text);
                if (evt.type === "response.content_part.done" && !acc && evt.part?.text) {
                  applyDelta(evt.part.text);
                }
                if (evt.type === "response.completed") {
                  const tokens = evt.response?.usage?.total_tokens ?? 0;
                  if (tokens) setStats((s) => ({ ...s, tokens: s.tokens + tokens }));
                  const fallbackText =
                    evt.response?.output_text ||
                    evt.response?.output
                      ?.flatMap((o) => o.content ?? [])
                      .map((c) => c.text ?? "")
                      .join("") ||
                    "";
                  if (!acc && fallbackText) applyDelta(fallbackText);
                }
              } catch {
                /* ignore keep-alive / partial frames */
              }
            }
          };

          for (;;) {
            const { done, value } = await reader.read();
            if (done) {
              buffer += decoder.decode();
              if (buffer.trim()) processChunk(buffer);
              break;
            }
            buffer += decoder.decode(value, { stream: true });
            const chunks = buffer.split(/\r?\n\r?\n/);
            buffer = chunks.pop() ?? "";
            for (const chunk of chunks) processChunk(chunk);
          }
        }

        if (flushTimer !== null) cancelAnimationFrame(flushTimer);
        if (streamError && !acc.trim()) {
          throw new Error(streamError);
        }
        const finalText = acc.trim() || "No response received.";
        setMessages((m) =>
          m.map((msg) =>
            msg.id === assistantId
              ? {
                  ...msg,
                  content: finalText,
                  ...(sources.length > 0 ? { sources } : {}),
                  ...(verified ? { verified } : {}),
                }
              : msg,
          ),
        );

        const tail = speakableText(finalText.slice(spokenUpTo));
        if (voiceOn && tail) {
          if (spokeAnything) voice.speakQueued(tail);
          else say(tail);
        }

        const total = Math.round(performance.now() - started);
        record({ totalMs: total, ttfbMs: ttfb, ok: true });
        setStats((s) => ({
          ...s,
          responseMs: ttfb || total,
          tokens: s.tokens || Math.round(finalText.length / 3),
          confidence: 96 + Math.random() * 3.8,
          search: searchLabel,
        }));
        setSuggestions(suggestNext(text, finalText));
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Neural link interrupted.";
        record({ totalMs: Math.round(performance.now() - started), ttfbMs: ttfb, ok: false });
        toast.error(msg);
        setMessages((m) => {
          const exists = m.some((x) => x.id === assistantId);
          const line = `Neural link error: ${msg}`;
          return exists
            ? m.map((x) => (x.id === assistantId ? { ...x, content: line } : x))
            : [...m, { id: assistantId, role: "assistant", content: line, at: Date.now() }];
        });
      } finally {
        setBusy(false);
      }
    },
    [
      busy,
      messages,
      push,
      say,
      record,
      reminders,
      diagnostics,
      memory,
      voice,
      voiceOn,
      settings.assistantName,
      settings.userName,
      settings.persona,
      settings.personaPreset,
      settings.echoUser,
      settings.providerOrder,
      settings.apiKeys,
      settings.providerModels,
      settings.aiMode,
      settings.ollamaUrl,
      settings.ollamaModel,
      settings.webSearchEnabled,
      settings.searchApiKey,
    ],
  );

  const regenerate = useCallback(() => {
    if (busy) return;
    const lastUserIdx = [...messages].map((m) => m.role).lastIndexOf("user");
    if (lastUserIdx < 0) return;
    const lastUser = messages[lastUserIdx]!;
    const trimmed = messages.slice(0, lastUserIdx + 1);
    setMessages(trimmed);
    void submit(lastUser.content, lastUser.image, { skipUserPush: true, baseMessages: trimmed });
  }, [busy, messages, submit]);

  submitRef.current = (text: string) => void submit(text);

  // Proactive: time-of-day briefing removed.

  const startPush = useCallback(() => {
    if (voice.listening) return;
    if (!voice.isMicSupported()) {
      toast.error("Voice input needs Chrome, Edge or Safari.");
      return;
    }
    pttBuffer.current = [];
    void voice.startListening((text) => {
      pttBuffer.current.push(text);
      setInput(pttBuffer.current.join(" "));
    });
  }, [voice]);

  const endPush = useCallback(() => {
    if (!voice.listening) return;
    voice.stopListening();
    const text = pttBuffer.current.join(" ").trim();
    pttBuffer.current = [];
    setInput("");
    if (text) submitRef.current(text);
  }, [voice]);

  const toggleMic = useCallback(() => {
    if (voice.listening) {
      if (settings.micMode === "push") {
        endPush();
        return;
      }
      voice.stopListening();
      return;
    }
    if (settings.micMode === "push") {
      startPush();
      return;
    }
    if (!voice.isMicSupported()) {
      toast.error("Voice input needs Chrome, Edge or Safari.");
      return;
    }
    void voice.startListening((text) => {
      setInput("");
      submitRef.current(text);
    });
  }, [voice, settings.micMode, startPush, endPush]);

  /**
   * Conversation mode: once the wake word lands, the mic stays open for
   * follow-ups (no need to say "Hey Jarvis" again) until two silent windows
   * pass or the user stops it.
   */
  const [convo, setConvo] = useState(false);
  const convoRef = useRef(false);
  convoRef.current = convo;
  const missedRef = useRef(0);

  /**
   * Wake-word capture: opens a dictation window and submits whatever is said.
   * Runs its own loop (instead of reusing push-to-talk, which waits for a
   * key-up that never comes after a voice trigger).
   */
  const captureAfterWake = useCallback(() => {
    if (!voice.isMicSupported()) {
      toast.error("Voice input needs Chrome, Edge or Safari.");
      setConvo(false);
      return;
    }
    interimRef.current = "";
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const finish = (text: string) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      voice.stopListening();
      setInput("");
      const clean = text.trim();
      interimRef.current = "";
      if (clean) {
        missedRef.current = 0;
        submitRef.current(clean);
        return;
      }
      // Two silent windows in a row ends conversation mode and hands the floor
      // back to the always-on wake word listener.
      missedRef.current += 1;
      if (missedRef.current >= 2) {
        missedRef.current = 0;
        setConvo(false);
      }
    };

    void voice.startListening((text) => finish(text));
    // Safety net: if no final result arrives, use the interim transcript.
    timer = setTimeout(() => finish(interimRef.current), 32000);
  }, [voice]);

  // Keeps the mic re-arming after each reply while conversation mode is live,
  // waiting until TTS and its acoustic echo tail have fully finished.
  useEffect(() => {
    if (!convo) return;
    const ttsActive =
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      (window.speechSynthesis.speaking || window.speechSynthesis.pending);
    if (busy || voice.speaking || voice.listening || ttsActive) return;
    const t = setTimeout(() => {
      const stillSpeaking =
        typeof window !== "undefined" &&
        "speechSynthesis" in window &&
        (window.speechSynthesis.speaking || window.speechSynthesis.pending);
      if (convoRef.current && !stillSpeaking) captureAfterWake();
    }, 550);
    return () => clearTimeout(t);
  }, [convo, busy, voice.speaking, voice.listening, captureAfterWake]);

  // Prompt newly entered operators once per session to integrate an API key in Settings -> AI & Keys.
  const hasPersonalApiKey = useMemo(
    () => Object.values(settings.apiKeys).some((v) => Boolean(v?.trim())),
    [settings.apiKeys],
  );

  useEffect(() => {
    if (initialSettingsTab === "providers") {
      setSettingsTab("providers");
      setSettingsOpen(true);
    }
  }, [initialSettingsTab]);

  useEffect(() => {
    if (!loaded || !ready || booting) return;
    if (initialSettingsTab === "providers") return;
    if (apiKeyGuideCheckedRef.current) return;
    apiKeyGuideCheckedRef.current = true;
    if (isDesktopApp && settings.aiMode === "local") return;
    if (hasPersonalApiKey) return;
    try {
      if (localStorage.getItem(`jarvis.apiKeyGuide.dismissed::${scopeKey}`) === "1") return;
    } catch {
      /* ignore storage errors */
    }
    const timer = setTimeout(() => setApiKeyGuideOpen(true), 450);
    return () => clearTimeout(timer);
  }, [
    booting,
    hasPersonalApiKey,
    initialSettingsTab,
    isDesktopApp,
    loaded,
    ready,
    scopeKey,
    settings.aiMode,
  ]);

  const analyzeClipboard = useCallback(
    async (mode: "explain" | "summarize" | "remember") => {
      try {
        const clip = (await navigator.clipboard.readText()).trim();
        if (!clip) {
          toast.info("Clipboard is empty.");
          return;
        }
        if (mode === "remember") {
          const snippet = clip.slice(0, 220);
          memory.addFact(snippet, "manual");
          push("assistant", `Saved clipboard note to long-term memory:\n> ${snippet}`);
          say("Saved to memory.");
          toast.success("Saved clipboard to memory");
          return;
        }
        const prompt =
          mode === "explain"
            ? `Explain this clearly and concisely:\n\n${clip.slice(0, 2500)}`
            : `Summarize this in 2-3 crisp bullet points:\n\n${clip.slice(0, 2500)}`;
        await submit(prompt);
      } catch {
        toast.error("Clipboard access denied — allow clipboard permission or paste directly.");
      }
    },
    [memory, push, say, submit],
  );

  const activateShortcutVoice = useCallback(() => {
    if (voice.listening) {
      voice.stopListening();
      setConvo(false);
      return;
    }
    voice.stopSpeaking();
    captureAfterWake();
  }, [voice, captureAfterWake]);

  const shortcutVoiceRef = useRef(activateShortcutVoice);
  shortcutVoiceRef.current = activateShortcutVoice;
  const speakRef = useRef(voice.speak);
  speakRef.current = voice.speak;

  // Sync Electron global voice shortcut only when shortcut itself changes.
  useEffect(() => {
    const bridge = getDesktopBridge();
    bridge?.setVoiceShortcut?.(settings.voiceShortcut);
  }, [settings.voiceShortcut]);

  const soundTriggers = useSoundTriggers({
    snapEnabled: settings.soundTriggerSnap && !booting,
    snapMode: "double",
    snapProfile: settings.soundTriggerSnapProfile,
    whistleEnabled: false,
    sensitivity: settings.soundTriggerSensitivity,
    cooldownMs: settings.soundTriggerCooldownMs,
    deviceId: settings.soundTriggerDeviceId,
    paused: booting || voice.listening || voice.speaking,
    onTrigger: (detection) => {
      const fingerSnapDetected = detection.kind === "snap";
      const mouthWhistleDetected = detection.kind === "whistle";
      if (fingerSnapDetected || mouthWhistleDetected) {
        getDesktopBridge()?.focusMain?.();
        toast.success(
          fingerSnapDetected
            ? "Finger snap detected — J.A.R.V.I.S. ready"
            : `Mouth whistle detected (${detection.frequencyHz ?? ""} Hz) — J.A.R.V.I.S. ready`,
        );
      }
    },
  });

  const [updatePrompt, setUpdatePrompt] = useState<{
    latestVersion: string;
    downloadUrl: string;
    releaseNotes?: string;
  } | null>(null);
  const [updateProgress, setUpdateProgress] = useState<{
    status: string;
    percent?: number;
    error?: string;
  } | null>(null);

  // Sync Electron auto-launch, floating orb, and global voice hotkey listeners.
  useEffect(() => {
    const bridge = getDesktopBridge();
    if (!bridge) return;
    setIsDesktopApp(Boolean(bridge.isDesktop));
    bridge.setAutoLaunch?.(settings.launchOnBoot);
    bridge.setFloatingOrb?.(false);
    const unsubVoice = bridge.onHotkeyVoice?.(() => shortcutVoiceRef.current());
    const unsubAuto = bridge.onAutoLaunchChange?.((on) => setNow("launchOnBoot", Boolean(on)));
    const unsubOrb = bridge.onFloatingOrbChange?.((on) => setNow("floatingOrb", Boolean(on)));
    const unsubSnap = bridge.onToggleSnapTrigger?.(() => {
      const next = !settings.soundTriggerSnap;
      setNow("soundTriggerSnap", next);
      toast.info(next ? "Double-Snap-to-Open enabled" : "Snap-to-Open disabled");
    });
    const unsubClip = bridge.onOrbAnalyzeClipboard?.(() => {
      void analyzeClipboard("explain");
    });
    const unsubOrbCmd = bridge.onOrbSubmitCommand?.((cmd) => {
      if (cmd) void submitRef.current(cmd);
    });
    const unsubSettings = bridge.onOpenSettings?.(() => {
      setSettingsTab("edit");
      setSettingsOpen(true);
    });
    const unsubBrowser = bridge.onBrowserAutomationEvent?.((evt) => setBrowserTask(evt));
    const unsubUpdater = bridge.onUpdaterProgress?.((prog) => setUpdateProgress(prog));
    const unsubSessionReset = bridge.onSessionReset?.(() => {
      resetDiagnostics();
      setStats((s) => ({ ...s, responseMs: 0, voiceMs: 0, tokens: 0 }));
      setBooting(true);
    });
    const updateTimer = setTimeout(() => {
      void bridge.checkForUpdates?.().then((res) => {
        if (res?.ok && res.updateAvailable && res.downloadUrl) {
          setUpdatePrompt({
            latestVersion: res.latestVersion || "latest",
            downloadUrl: res.downloadUrl,
            ...(res.releaseNotes ? { releaseNotes: res.releaseNotes } : {}),
          });
        }
      });
    }, 3500);
    return () => {
      clearTimeout(updateTimer);
      unsubUpdater?.();
      unsubSessionReset?.();
      unsubVoice?.();
      unsubAuto?.();
      unsubOrb?.();
      unsubSnap?.();
      unsubClip?.();
      unsubOrbCmd?.();
      unsubSettings?.();
      unsubBrowser?.();
    };
  }, [analyzeClipboard, settings.launchOnBoot, settings.soundTriggerSnap, setNow]);

  useEffect(() => {
    getDesktopBridge()?.setTransparentMode?.(false);
  }, []);

  // Keyboard shortcuts (works across all views; global in Electron)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName ?? "");
      if (e.key === "Escape") voice.stopSpeaking();
      if (matchesShortcut(e, settings.voiceShortcut) || matchesShortcut(e, "Alt+J")) {
        e.preventDefault();
        shortcutVoiceRef.current();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "l") {
        e.preventDefault();
        setMessages([]);
      }
      if (typing) return;
      if (e.code === "Space") {
        e.preventDefault();
        if (settings.micMode === "push") {
          if (!e.repeat) startPush();
        } else {
          toggleMic();
        }
      }
      if (e.key.toLowerCase() === "m") setNow("voiceOutput", !settings.voiceOutput);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (settings.micMode !== "push") return;
      if (["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName ?? "")) return;
      if (e.code === "Space") endPush();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [
    toggleMic,
    voice,
    settings.micMode,
    settings.voiceOutput,
    settings.voiceShortcut,
    setNow,
    startPush,
    endPush,
  ]);

  useEffect(() => {
    const syncVisibility = () => {
      document.body.classList.toggle("app-hidden", document.hidden);
    };
    syncVisibility();
    document.addEventListener("visibilitychange", syncVisibility);
    return () => {
      document.removeEventListener("visibilitychange", syncVisibility);
      document.body.classList.remove("app-hidden");
    };
  }, []);

  const onBootDone = useCallback(() => {
    setBooting(false);
    if (settings.startupSound) {
      void playStartupChime();
    }
    const greetingLine = (settings.greeting || "Hello. I'm Jarvis. Systems online.").trim();
    setTimeout(() => {
      say(greetingLine);
      if (typeof window !== "undefined" && "speechSynthesis" in window && !getDesktopBridge()?.isDesktop) {
        setTimeout(() => {
          if (!window.speechSynthesis.speaking && !window.speechSynthesis.pending) {
            const unlock = () => {
              window.removeEventListener("pointerdown", unlock);
              window.removeEventListener("keydown", unlock);
              say(greetingLine);
            };
            window.addEventListener("pointerdown", unlock, { once: true });
            window.addEventListener("keydown", unlock, { once: true });
          }
        }, 300);
      }
    }, 350);
  }, [say, settings.greeting, settings.startupSound]);

  const subtitle = "NEURAL CORE ONLINE";

  return (
    <div
      className="min-h-screen"
      // Runs once on mount, behind the boot veil, so the console is already
      // settled when the veil cross-fades out — no second pop-in.
      style={{ animation: "rise-in 1.1s ease-out both" }}
    >
      {booting && (
        <BootScreen
          onDone={onBootDone}
          ollamaUrl={settings.ollamaUrl}
          ollamaModel={settings.ollamaModel}
        />
      )}
      <Suspense fallback={null}>
        {liveOpen && (
          <LiveMode
            open={liveOpen}
            onOpen={() => setLiveOpen(true)}
            onClose={() => setLiveOpen(false)}
            hue={settings.orbHue}
            voice={{
              listening: voice.listening,
              speaking: voice.speaking,
              level: voice.level,
              startListening: voice.startListening,
              stopListening: voice.stopListening,
              stopSpeaking: voice.stopSpeaking,
            }}
            busy={busy}
            lastUserText={[...messages].reverse().find((m) => m.role === "user")?.content ?? ""}
            lastReply={[...messages].reverse().find((m) => m.role === "assistant")?.content ?? ""}
            onSendTurn={(text) => void submit(text)}
            onLiveChange={(isLive) => {
              if (isLive) setConvo(false);
            }}
            aiMode={settings.aiMode}
            ollamaUrl={settings.ollamaUrl}
            ollamaModel={settings.ollamaModel}
          />
        )}
      </Suspense>
      <LaunchOverlay target={launchTarget} onDone={() => setLaunchTarget(null)} />

      <div className="mx-auto flex h-dvh max-w-[1780px] flex-col overflow-hidden px-2.5 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] sm:px-6">
        <Header
          assistantName={settings.assistantName}
          onOpenSettings={() => {
            setSettingsTab("edit");
            setSettingsOpen(true);
          }}
          onOpenLeftDrawer={() => setLeftDrawerOpen(true)}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          isDesktop={isDesktopApp}
          signedIn={signedIn}
          accountLabel={signedIn ? (user?.email ?? undefined) : operatorProfiles.activeProfile.name}
          onSignIn={() => setAuthOpen(true)}
          onSignOut={() => void signOut()}
        />

        {!syncBannerDismissed && !signedIn && operatorProfiles.activeProfile.id === "default" && (
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-muted-foreground backdrop-blur-md">
            <div className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden="true"
                className={`size-2 shrink-0 rounded-full ${
                  signedIn
                    ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]"
                    : "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.75)]"
                }`}
              />
              <span className="truncate font-mono text-[0.68rem] text-foreground/90">
                {signedIn
                  ? `Cloud Sync Active · ${user?.email ?? "Operator"}`
                  : `Isolated Profile · ${operatorProfiles.activeProfile.name}`}
              </span>
              <span className="hidden text-[0.68rem] text-muted-foreground md:inline">
                {signedIn
                  ? "Threads, memory, settings & reminders synced across Web & Desktop"
                  : "History & settings are isolated per profile — switch profiles or sign in for cloud sync"}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setApiKeyGuideOpen(true)}
                className="rounded-md border border-cyan-400/40 bg-cyan-400/15 px-2 py-0.5 font-mono text-[0.65rem] text-cyan-200 transition hover:border-cyan-400/70"
              >
                {settings.aiMode === "local" ? "Ollama Guide" : "Setup API Key"}
              </button>
              {signedIn ? (
                <button
                  type="button"
                  onClick={() => {
                    setSettingsTab("edit");
                    setSettingsOpen(true);
                  }}
                  className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[0.65rem] text-foreground transition hover:border-white/25"
                >
                  Account &amp; Sync
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setAuthOpen(true)}
                  className="rounded-md border border-white/15 bg-white/[0.06] px-2 py-0.5 font-mono text-[0.65rem] text-foreground transition hover:border-white/30"
                >
                  Sign in
                </button>
              )}
              <button
                type="button"
                onClick={() => setSyncBannerDismissed(true)}
                aria-label="Dismiss cloud sync banner"
                className="px-1 text-xs text-muted-foreground transition hover:text-foreground"
              >
                ×
              </button>
            </div>
          </div>
        )}

        <main className="flex min-h-0 flex-1 flex-col gap-4 pb-4 xl:grid xl:grid-cols-[330px_minmax(0,1fr)_330px] xl:items-stretch xl:gap-5 2xl:grid-cols-[380px_minmax(0,1fr)_380px]">
          <div className="hidden h-full min-h-0 xl:block">
            <LeftSidebar
              diag={diagnostics}
              facts={memory.facts.length}
              pending={reminders.reminders.length}
              stats={stats}
              onQuickAction={(action: LeftQuickAction) => {
                if (action === "live") setLiveOpen(true);
                else if (action === "new-thread") {
                  createThread();
                  toast.success("Started new conversation thread.");
                } else if (action === "focus") {
                  void requestDesktopAlertPermission();
                  reminders.add("Focus Sprint", Date.now() + 25 * 60_000, {
                    kind: "timer",
                    durationMs: 25 * 60_000,
                  });
                  toast.success("Started 25m Focus timer.");
                } else if (action === "settings") {
                  setSettingsTab("providers");
                  setSettingsOpen(true);
                }
              }}
            />
          </div>

          {/* Minimalist Mobile Edition Header & Player (never overlaps Desktop HUD) */}
          <section className="flex shrink-0 flex-col gap-2 md:hidden">
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2 backdrop-blur-md">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`size-3 shrink-0 rounded-full ${
                    orbState === "speaking"
                      ? "bg-sky-400 shadow-[0_0_12px_rgba(56,189,248,0.9)] animate-pulse"
                      : orbState === "thinking"
                        ? "bg-violet-400 shadow-[0_0_12px_rgba(167,139,250,0.9)] animate-pulse"
                        : orbState === "listening"
                          ? "bg-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.9)] animate-pulse"
                          : "bg-emerald-400/80 shadow-[0_0_8px_rgba(52,211,153,0.6)]"
                  }`}
                />
                <div className="min-w-0">
                  <p className="truncate font-display text-sm font-semibold text-foreground">
                    {greeting},{" "}
                    <span className="text-[color:var(--neon)]">{settings.userName}</span>
                  </p>
                  <p className="truncate font-mono text-[0.6rem] tracking-wider text-muted-foreground uppercase">
                    {subtitle}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void submitRef.current("Set a 25 minute focus timer")}
                  title="Start 25m Focus Timer"
                  aria-label="Start 25m Focus Timer"
                  className="grid size-8 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-muted-foreground transition hover:text-foreground"
                >
                  <Timer className="size-3.5 text-[color:var(--neon)]" />
                </button>
                <button
                  type="button"
                  onClick={() => setLiveOpen(true)}
                  title="Open Live Mode"
                  aria-label="Open Live Mode"
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-400/15 px-2.5 font-mono text-[0.62rem] font-semibold text-cyan-200 uppercase"
                >
                  <Radio className="size-3" />
                  Live
                </button>
              </div>
            </div>
          </section>

          {/* Desktop Center HUD */}
          <section className="hidden md:flex shrink-0 flex-col items-center justify-center xl:h-full xl:min-h-0">
            <div
              className={`grid shrink-0 place-items-center transition-transform duration-300 ${
                messages.length > 0 && !chatMinimized
                  ? "-my-6 scale-[0.72] sm:my-0 sm:scale-100"
                  : "scale-90 sm:scale-100"
              }`}
            >
              <OrbLaunchRing
                onLaunch={(_key, label, url) => {
                  const opened = launch(url);
                  setLaunchTarget({ label, url, id: Date.now(), ok: opened });
                  push("assistant", `Opening ${label}.`);
                  say(`Opening ${label}.`);
                }}
              >
                <Orb
                  state={orbState}
                  hue={settings.orbHue}
                  level={voice.level}
                  speed={settings.animationSpeed}
                  temp={settings.glowTemp}
                  pulse={settings.pulseRate}
                  bloom={settings.bloom}
                />
              </OrbLaunchRing>
            </div>
            <h2 className="mt-1 font-display text-base font-semibold tracking-tight text-foreground sm:text-xl">
              {greeting}, <span className="text-[color:var(--neon)]">{settings.userName}</span>
            </h2>
            <p
              className={`mt-1 mb-2 items-center gap-1.5 text-[0.68rem] font-medium tracking-wider text-muted-foreground uppercase ${
                messages.length > 0 && !chatMinimized ? "hidden sm:flex" : "flex"
              }`}
            >
              <span>{subtitle}</span>
              {soundTriggers.status === "listening" && (
                <span className="text-cyan-300/90">
                  · mic monitoring (
                  {settings.soundTriggerSnap && settings.soundTriggerWhistle
                    ? "snap / whistle"
                    : settings.soundTriggerSnap
                      ? "snap"
                      : "whistle"}
                  )
                </span>
              )}
              {convo && (
                <span className="text-[color:var(--neon)]">
                  · conversation mode — keep talking
                </span>
              )}
            </p>
            <div className="mt-1 flex w-full max-w-lg flex-col items-center gap-2">
              {browserTask && (
                <BrowserAutomationCard
                  task={browserTask}
                  onCancel={() => void getDesktopBridge()?.cancelBrowserTask?.()}
                  onConfirm={(approved) =>
                    void getDesktopBridge()?.confirmBrowserAction?.({
                      taskId: browserTask.id,
                      approved,
                    })
                  }
                  onDismiss={() => setBrowserTask(null)}
                />
              )}
              <FocusTimerPill
                timers={reminders.reminders.filter((r) => r.kind === "timer")}
                onStartTimer={(name, ms) => {
                  void requestDesktopAlertPermission();
                  reminders.add(name, Date.now() + ms, { kind: "timer", durationMs: ms });
                  toast.success(`Started ${name}`);
                }}
                onExtendTimer={(id, addMs) => reminders.extend(id, addMs)}
                onCancelTimer={(id) => reminders.remove(id)}
              />
              <ProactiveBar
                suggestions={suggestions}
                reminders={reminders.reminders}
                firedAlerts={firedAlerts}
                alertPermission={reminders.permission}
                onEnableAlerts={reminders.requestPermission}
                onAddReminder={(label, dueAt) => {
                  unlockReminderAudio();
                  playAlertChime();
                  void reminders.requestPermission();
                  const created = reminders.add(label, dueAt, { kind: "reminder" });
                  setScheduledPopup({ id: created.id, text: created.text, dueAt: created.dueAt });
                  const whenClock = formatReminderTime(dueAt);
                  toast.success(`Reminder set for ${whenClock}: ${label}`);
                }}
                onSnoozeAlert={(alert, addMs) => {
                  setFiredAlerts((list) => list.filter((x) => x.id !== alert.id));
                  const nextAt = Date.now() + addMs;
                  reminders.add(alert.text, nextAt, {
                    kind: alert.kind ?? "reminder",
                    ...(alert.kind === "timer" ? { durationMs: addMs } : {}),
                  });
                  toast.info(`Snoozed "${alert.text}" until ${formatReminderTime(nextAt)}.`);
                }}
                onDismissAlert={(id) => setFiredAlerts((list) => list.filter((x) => x.id !== id))}
                onRun={(command) => submitRef.current(command)}
                onDismissReminder={reminders.remove}
              />
              <div className="mt-2 flex w-full items-center gap-1.5 overflow-x-auto pb-1 sm:mt-2.5 sm:flex-wrap sm:justify-center sm:overflow-visible sm:pb-0">
                {[
                  { label: "System Status", cmd: "Check system status" },
                  { label: "25m Focus", cmd: "Set a 25 minute focus timer" },
                  { label: "Web Brief", cmd: "Search today's top tech news" },
                  { label: "Code Assist", cmd: "Help me write and debug code" },
                ].map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => void submitRef.current(chip.cmd)}
                    className="shrink-0 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 font-mono text-[0.62rem] text-muted-foreground transition hover:border-[color:var(--neon)]/45 hover:bg-[color:var(--neon)]/10 hover:text-foreground"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>
            <p className="hidden flex-wrap items-center justify-center gap-x-2 pt-3 text-[0.58rem] tracking-[0.18em] text-muted-foreground uppercase xl:flex">
              <span>Created by</span>
              <span className="brand-mark text-[0.64rem]">Indus Forge</span>
            </p>
          </section>

          <section
            className={`flex min-h-0 min-w-0 flex-col xl:h-full ${
              chatMinimized ? "mt-auto justify-end xl:mt-0" : "flex-1"
            }`}
          >
            <PanelErrorBoundary>
              <ChatPanel
              messages={messages}
              input={input}
              setInput={setInput}
              onSend={() => void submit(input, pendingImage?.dataUrl)}
              onMic={toggleMic}
              onOpenLive={() => setLiveOpen(true)}
              pushToTalk={settings.micMode === "push"}
              onMicDown={startPush}
              onMicUp={endPush}
              listening={voice.listening}
              busy={busy}
              onClearHistory={() => {
                clearAllThreads();
                toast.success("Conversation memory deleted.");
              }}
              onDeleteDay={(dayKey) => {
                setMessages((m) => m.filter((x) => new Date(x.at ?? 0).toDateString() !== dayKey));
                toast.success("Session removed from conversation memory.");
              }}
              threads={threads}
              activeThreadId={activeThreadId}
              activeThreadTitle={activeThread?.title}
              onSelectThread={selectThread}
              onCreateThread={createThread}
              onRenameThread={renameThread}
              onDeleteThread={deleteThread}
              onExportThread={exportThread}
              minimized={chatMinimized}
              onMinimizedChange={toggleChatMinimized}
              webSearch={settings.webSearchEnabled}
              onToggleWebSearch={() => setNow("webSearchEnabled", !settings.webSearchEnabled)}
              personaPreset={settings.personaPreset}
              onChangePersonaPreset={(id) => setNow("personaPreset", id)}
              inputRef={inputRef}
              attachment={pendingImage}
              onAttach={attachImage}
              onSpeak={(m) => voice.speak(m.content)}
              onStopSpeak={() => voice.stopSpeaking?.()}
              speaking={voice.speaking}
              onRegenerate={regenerate}
            />
            </PanelErrorBoundary>
            <p className="flex flex-wrap items-center justify-center gap-x-2 pt-2 text-[0.58rem] tracking-[0.18em] text-muted-foreground uppercase xl:hidden">
              <span>Created by</span>
              <span className="brand-mark text-[0.64rem]">Indus Forge</span>
            </p>
          </section>
        </main>
      </div>

      <SideDrawer
        open={leftDrawerOpen}
        onOpenChange={setLeftDrawerOpen}
        side="left"
        title="Live Diagnostics"
      >
        <LeftSidebar
          diag={diagnostics}
          facts={memory.facts.length}
          pending={reminders.reminders.length}
          stats={stats}
        />
      </SideDrawer>

      <Dialog
        open={authOpen}
        onOpenChange={(open) => {
          setAuthOpen(open);
          if (!open) clearAuthError();
        }}
      >
        <DialogContent className="border-0 bg-transparent p-0 shadow-none sm:max-w-md">
          <DialogTitle className="sr-only">Sign in to Jarvis</DialogTitle>
          <AuthCard
            redirectUrl={typeof window !== "undefined" ? `${window.location.origin}/app` : "/app"}
            initialError={authError}
            localProfiles={
              !signedIn
                ? {
                    profiles: operatorProfiles.profiles,
                    activeId: operatorProfiles.activeProfile.id,
                    onSelect: (id) => {
                      operatorProfiles.switchProfile(id);
                      const chosen = operatorProfiles.profiles.find((p) => p.id === id);
                      setAuthOpen(false);
                      toast.success(`Switched to isolated account: ${chosen?.name ?? "Operator"}`);
                    },
                    onSignInAccount: async (name, password) => {
                      const res = await operatorProfiles.signInAccount(name, password);
                      if (res.ok) {
                        toast.success(`Signed in as ${res.profile.name}`);
                      }
                      return res;
                    },
                    onCreateAccount: async (name, password) => {
                      const res = await operatorProfiles.createAccount(name, password);
                      if (res.ok) {
                        toast.success(`Created private account: ${res.profile.name}`);
                      }
                      return res;
                    },
                    onDelete: (id) => {
                      operatorProfiles.deleteProfile(id);
                      toast.info("Account and its local history removed.");
                    },
                  }
                : undefined
            }
            onSuccess={() => {
              clearAuthError();
              setAuthOpen(false);
              toast.success("Signed in — cloud sync active.");
            }}
            onSkip={() => {
              clearAuthError();
              setAuthOpen(false);
            }}
            skipLabel="Continue locally without signing in"
          />
        </DialogContent>
      </Dialog>

      <Suspense fallback={null}>
        {apiKeyGuideOpen && (
          <ApiKeyGuideModal
            open={apiKeyGuideOpen}
            onClose={() => setApiKeyGuideOpen(false)}
            onOpenSettings={() => {
              setApiKeyGuideOpen(false);
              setSettingsTab("providers");
              setSettingsOpen(true);
            }}
            onDismissForever={() => {
              try {
                localStorage.setItem(`jarvis.apiKeyGuide.dismissed::${scopeKey}`, "1");
              } catch {
                /* ignore storage errors */
              }
              setApiKeyGuideOpen(false);
              toast.info("You can reopen the API Key Guide anytime in Settings -> AI & Keys.");
            }}
          />
        )}
      </Suspense>

      <Dialog
        open={Boolean(updatePrompt)}
        onOpenChange={(open) => {
          if (!open && updateProgress?.status !== "downloading") {
            setUpdatePrompt(null);
            setUpdateProgress(null);
          }
        }}
      >
        <DialogContent className="max-w-md border-cyan-400/30 bg-[#070b14]/95 text-foreground">
          <DialogTitle className="font-display text-lg tracking-wider text-cyan-200">
            Update your Jarvis
          </DialogTitle>
          <div className="space-y-3 text-xs text-muted-foreground">
            <p>
              A newer J.A.R.V.I.S. desktop build ({" "}
              <span className="font-mono text-cyan-300">v{updatePrompt?.latestVersion}</span>) is
              ready. Click Update to refresh and install the latest improvements.
            </p>
            {updatePrompt?.releaseNotes && (
              <p className="max-h-28 overflow-y-auto rounded-lg border border-white/10 bg-white/[0.03] p-2.5 font-mono text-[0.65rem] whitespace-pre-wrap text-slate-300">
                {updatePrompt.releaseNotes}
              </p>
            )}
            {updateProgress && (
              <div className="space-y-1.5 rounded-lg border border-cyan-400/25 bg-cyan-400/10 p-3">
                <div className="flex items-center justify-between font-mono text-[0.68rem] text-cyan-200">
                  <span>
                    {updateProgress.status === "error"
                      ? "Update failed"
                      : updateProgress.status === "ready"
                        ? "Refreshing & launching installer…"
                        : "Downloading & refreshing J.A.R.V.I.S…"}
                  </span>
                  {typeof updateProgress.percent === "number" && (
                    <span>{updateProgress.percent}%</span>
                  )}
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-cyan-400 transition-[width] duration-200"
                    style={{ width: `${updateProgress.percent ?? 15}%` }}
                  />
                </div>
                {updateProgress.error && (
                  <p className="text-[0.65rem] text-destructive">{updateProgress.error}</p>
                )}
              </div>
            )}
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={updateProgress?.status === "downloading"}
                onClick={() => {
                  setUpdatePrompt(null);
                  setUpdateProgress(null);
                }}
                className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground transition hover:text-foreground disabled:opacity-40"
              >
                Later
              </button>
              <button
                type="button"
                disabled={
                  !updatePrompt?.downloadUrl ||
                  updateProgress?.status === "downloading" ||
                  updateProgress?.status === "ready"
                }
                onClick={() => {
                  if (!updatePrompt?.downloadUrl) return;
                  setUpdateProgress({ status: "downloading", percent: 5 });
                  void getDesktopBridge()?.installUpdate?.(updatePrompt.downloadUrl);
                }}
                className="rounded-lg border border-cyan-400/60 bg-cyan-400/20 px-4 py-1.5 font-medium text-cyan-200 transition hover:bg-cyan-400/30 disabled:opacity-50"
              >
                {updateProgress?.status === "downloading"
                  ? "Updating…"
                  : updateProgress?.status === "ready"
                    ? "Restarting…"
                    : "Update"}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Suspense fallback={null}>
        {commandPaletteOpen && (
          <CommandPalette
            open={commandPaletteOpen}
            onOpenChange={setCommandPaletteOpen}
            isDesktop={isDesktopApp}
            facts={memory.facts}
            onRunProtocol={(id) => void executeProtocol(id)}
            onOpenSettingsTab={(tab) => {
              setSettingsTab(tab);
              setSettingsOpen(true);
            }}
            onNewThread={() => createThread()}
            onToggleLive={() => setLiveOpen((v) => !v)}
            onToggleMic={activateShortcutVoice}
            onAnalyzeClipboard={(mode) => void analyzeClipboard(mode)}
          />
        )}
      </Suspense>

      <Suspense fallback={null}>
        {settingsOpen && (
          <SettingsPanel
            open={settingsOpen}
            onOpenChange={setSettingsOpen}
            initialTab={settingsTab}
            onOpenApiKeyGuide={() => {
              setSettingsOpen(false);
              setApiKeyGuideOpen(true);
            }}
            settings={settings}
            update={update}
            dirty={dirty}
            onSave={() => {
              save();
              toast.success("Settings saved.");
            }}
            onDiscard={() => {
              discard();
              toast.info("Changes discarded.");
            }}
            facts={memory.facts}
            addFact={memory.addFact}
            removeFact={memory.removeFact}
            clearFacts={memory.clearFacts}
            messages={messages}
            onClearHistory={() => {
              clearAllThreads();
              toast.success("Conversation memory deleted.");
            }}
            threads={threads}
            activeThreadId={activeThreadId}
            onSelectThread={selectThread}
            onCreateThread={createThread}
            onRenameThread={renameThread}
            onDeleteThread={deleteThread}
            onExportThread={exportThread}
            lastProvider={lastProvider}
            diagnostics={diagnostics}
            pendingReminders={reminders.reminders.length}
            stats={stats}
            isDesktop={isDesktopApp}
            soundTriggerStatus={soundTriggers.status}
            soundTriggerPermission={soundTriggers.permission}
            onDeleteDay={(dayKey) => {
              setMessages((m) => m.filter((x) => new Date(x.at ?? 0).toDateString() !== dayKey));
              toast.success("Session removed from conversation memory.");
            }}
            onPreview={(uri) => {
              update("voiceURI", uri);
              voice.speak("Voice module online. Standing by for your command.", uri);
            }}
          />
        )}
      </Suspense>

      {scheduledPopup && firedAlerts.length === 0 && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[94] mx-auto flex max-w-md flex-col gap-3 rounded-2xl border border-cyan-400/50 bg-[rgba(10,14,22,0.96)] p-4 text-foreground shadow-[0_18px_50px_rgba(0,0,0,0.6)] backdrop-blur-xl sm:inset-x-auto sm:top-5 sm:right-5 sm:w-[390px]"
        >
          <div className="flex items-start gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-cyan-400/40 bg-cyan-400/15 text-cyan-300">
              <BellRing className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-mono text-[0.65rem] tracking-[0.18em] text-cyan-300 uppercase">
                Reminder Scheduled
              </div>
              <p className="mt-0.5 text-sm font-semibold leading-snug text-foreground">
                {scheduledPopup.text}
              </p>
              <p className="mt-1 font-mono text-[0.7rem] text-muted-foreground">
                At {formatReminderTime(scheduledPopup.dueAt)} · in {formatDue(scheduledPopup.dueAt)}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                unlockReminderAudio();
                playAlarmPulse();
              }}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-3 py-1.5 font-mono text-xs text-foreground transition hover:border-white/30"
            >
              <Volume2 className="size-3.5 text-cyan-300" />
              Test Sound
            </button>
            <button
              type="button"
              onClick={() => {
                reminders.remove(scheduledPopup.id);
                setScheduledPopup(null);
                toast.info("Reminder cancelled.");
              }}
              className="min-h-9 rounded-lg border border-white/15 bg-white/[0.06] px-3 py-1.5 font-mono text-xs text-muted-foreground transition hover:border-white/30 hover:text-foreground"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => setScheduledPopup(null)}
              className="min-h-9 rounded-lg bg-cyan-400 px-3.5 py-1.5 font-mono text-xs font-semibold text-slate-950 transition hover:bg-cyan-300"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {firedAlerts.length > 0 && (
        <div
          role="alertdialog"
          aria-live="assertive"
          aria-label="Active alarm and reminder notification"
          className="fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[95] mx-auto flex max-w-md flex-col gap-2.5 rounded-2xl border border-[color:var(--neon)]/60 bg-[rgba(10,14,22,0.96)] p-4 text-foreground shadow-[0_20px_55px_rgba(0,0,0,0.65)] backdrop-blur-xl sm:inset-x-auto sm:top-5 sm:right-5 sm:w-[400px]"
        >
          {firedAlerts.map((alert) => (
            <div key={alert.id} className="flex flex-col gap-3">
              <div className="flex items-start gap-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-[color:var(--neon)]/40 bg-[color:var(--neon)]/15 text-[color:var(--neon)] animate-pulse">
                  <AlarmClock className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-mono text-[0.65rem] tracking-[0.2em] text-[color:var(--neon)] uppercase">
                    {alert.kind === "timer" ? "Focus Timer Complete" : "Jarvis Alarm · Due Now"}
                  </div>
                  <p className="mt-0.5 text-sm font-semibold leading-snug text-foreground">
                    {alert.text}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFiredAlerts((list) => list.filter((x) => x.id !== alert.id));
                    const nextAt = Date.now() + 5 * 60_000;
                    reminders.add(alert.text, nextAt, {
                      kind: alert.kind ?? "reminder",
                      ...(alert.kind === "timer" ? { durationMs: 5 * 60_000 } : {}),
                    });
                    toast.info(`Snoozed "${alert.text}" for 5 minutes.`);
                  }}
                  className="min-h-9 rounded-lg border border-white/15 bg-white/[0.06] px-3 py-1.5 font-mono text-xs text-foreground transition hover:border-white/30"
                >
                  +5m Snooze
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFiredAlerts((list) => list.filter((x) => x.id !== alert.id));
                    const nextAt = Date.now() + 10 * 60_000;
                    reminders.add(alert.text, nextAt, {
                      kind: alert.kind ?? "reminder",
                      ...(alert.kind === "timer" ? { durationMs: 10 * 60_000 } : {}),
                    });
                    toast.info(`Snoozed "${alert.text}" for 10 minutes.`);
                  }}
                  className="min-h-9 rounded-lg border border-white/15 bg-white/[0.06] px-3 py-1.5 font-mono text-xs text-foreground transition hover:border-white/30"
                >
                  +10m Snooze
                </button>
                <button
                  type="button"
                  onClick={() => setFiredAlerts((list) => list.filter((x) => x.id !== alert.id))}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[color:var(--neon)] px-3.5 py-1.5 font-mono text-xs font-semibold text-black transition hover:opacity-90"
                >
                  <VolumeX className="size-3.5" />
                  Stop Alarm
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
