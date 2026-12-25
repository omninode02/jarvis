import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import {
  Play,
  Check,
  CheckCircle2,
  Eye,
  FlaskConical,
  Loader2,
  Palette,
  Pencil,
  Mic,
  BrainCircuit,
  MessagesSquare,
  Trash2,
  ServerCog,
  Info,
  Activity,
  XCircle,
} from "lucide-react";
import {
  VOICE_PRESETS,
  ACCENT_PRESETS,
  MIC_LANGS,
  PERSONA_PRESETS,
  type AssistantSettings,
} from "@/hooks/useSettings";
import { MicCalibration } from "./MicCalibration";
import { MemoryTab } from "./MemoryTab";
import { ProvidersTab } from "./ProvidersTab";
import { HistoryBrowser } from "@/components/Chat/HistoryBrowser";
import { DiagnosticsPanel } from "@/components/Diagnostics/DiagnosticsPanel";
import { StatsSidebar, type AiStats } from "@/components/Stats/StatsSidebar";
import type { Diagnostics } from "@/hooks/useDiagnostics";
import type { Message } from "@/components/Chat/ChatPanel";
import type { Fact } from "@/hooks/useMemory";
import type { ChatThread } from "@/hooks/useThreads";

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  settings: AssistantSettings;
  update: <K extends keyof AssistantSettings>(k: K, v: AssistantSettings[K]) => void;
  dirty: boolean;
  onSave: () => void;
  onDiscard: () => void;
  onPreview: (voiceURI: string) => void;
  facts: Fact[];
  addFact: (text: string, source?: Fact["source"]) => boolean;
  removeFact: (id: string) => void;
  clearFacts: () => void;
  messages: Message[];
  onClearHistory: () => void;
  onDeleteDay: (dayKey: string) => void;
  threads?: ChatThread[];
  activeThreadId?: string;
  onSelectThread?: (id: string) => void;
  onCreateThread?: () => void;
  onRenameThread?: (id: string, title: string) => void;
  onDeleteThread?: (id: string) => void;
  onExportThread?: (id: string, format: "md" | "json") => void;
  lastProvider: string | null;
  diagnostics: Diagnostics;
  pendingReminders: number;
  stats: AiStats;
  isDesktop?: boolean | undefined;
  gestureActive?: boolean | undefined;
  gesturePermission?: string | undefined;
  onToggleGesture?: (() => void) | undefined;
  onRequestCameraPermission?: (() => void) | undefined;
  lastGestureLabel?: string | null | undefined;
  initialTab?: string | undefined;
  onOpenApiKeyGuide?: (() => void) | undefined;
};

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

const inputCls =
  "h-10 w-full rounded-xl border border-input bg-white/[0.04] px-3 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus:border-white/30 focus:bg-white/[0.06]";

const navTriggerCls =
  "flex shrink-0 items-center justify-start gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-muted-foreground transition hover:bg-white/[0.05] hover:text-foreground data-[state=active]:bg-white/[0.09] data-[state=active]:text-foreground data-[state=active]:shadow-none";

export function SettingsPanel({
  open,
  onOpenChange,
  settings,
  update,
  dirty,
  onSave,
  onDiscard,
  onPreview,
  facts,
  addFact,
  removeFact,
  clearFacts,
  messages,
  onClearHistory,
  onDeleteDay,
  threads,
  activeThreadId,
  onSelectThread,
  onCreateThread,
  onRenameThread,
  onDeleteThread,
  onExportThread,
  lastProvider,
  diagnostics,
  pendingReminders,
  stats,
  isDesktop = false,
  gestureActive = false,
  gesturePermission = "ask",
  onToggleGesture,
  onRequestCameraPermission,
  lastGestureLabel,
  initialTab,
  onOpenApiKeyGuide,
}: Props) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [activeTab, setActiveTab] = useState<string>(initialTab || "edit");
  const [simRunning, setSimRunning] = useState(false);
  const [previewOn, setPreviewOn] = useState(false);
  const [simResult, setSimResult] = useState<{
    ok: boolean;
    python?: string;
    modelReady?: boolean;
    cameraAvailable?: boolean | null;
    results?: Array<{ name: string; action: string; passed: boolean }>;
    error?: string;
  } | null>(null);

  const runGestureSimulator = async () => {
    const bridge = (
      window as unknown as {
        jarvisDesktop?: {
          testGestureSimulator?: () => Promise<{
            ok: boolean;
            python?: string;
            modelReady?: boolean;
            cameraAvailable?: boolean | null;
            results?: Array<{ name: string; action: string; passed: boolean }>;
            error?: string;
          }>;
        };
      }
    ).jarvisDesktop;
    if (!bridge?.testGestureSimulator) return;
    setSimRunning(true);
    try {
      const res = await bridge.testGestureSimulator();
      setSimResult(res);
    } finally {
      setSimRunning(false);
    }
  };

  const toggleGesturePreview = async () => {
    const bridge = (
      window as unknown as {
        jarvisDesktop?: { setGesturePreview?: (on: boolean) => Promise<boolean> };
      }
    ).jarvisDesktop;
    if (!bridge?.setGesturePreview) return;
    const next = !previewOn;
    await bridge.setGesturePreview(next);
    setPreviewOn(next);
  };

  useEffect(() => {
    if (open && initialTab) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const load = () => setVoices(window.speechSynthesis.getVoices());
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", load);
  }, []);

  const resolve = (match: string[]) =>
    voices.find((v) =>
      match.some((m) => v.name.toLowerCase().includes(m) || v.lang.toLowerCase().includes(m)),
    ) ?? voices[0];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="panel flex max-h-[88dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl lg:max-w-4xl">
        <Tabs
          value={activeTab}
          onValueChange={setActiveTab}
          className="flex min-h-0 flex-1 flex-col sm:grid sm:grid-cols-[205px_minmax(0,1fr)]"
        >
          {/* Left sidebar navigation (horizontal pill bar on mobile) */}
          <aside className="flex shrink-0 flex-col border-b border-border bg-white/[0.02] p-3 sm:border-r sm:border-b-0 sm:p-4">
            <DialogHeader className="mb-3 px-1 text-left">
              <DialogTitle className="font-display text-sm font-semibold tracking-tight text-foreground">
                System Settings
              </DialogTitle>
              <p className="text-[0.68rem] text-muted-foreground">Preferences &amp; API keys</p>
            </DialogHeader>
            <TabsList className="flex h-auto w-full flex-row justify-start gap-1 overflow-x-auto bg-transparent p-0 sm:flex-col sm:items-stretch">
              <TabsTrigger value="edit" className={navTriggerCls}>
                <Pencil className="size-3.5 text-[color:var(--neon)]" /> General
              </TabsTrigger>
              <TabsTrigger value="look" className={navTriggerCls}>
                <Palette className="size-3.5 text-[color:var(--neon)]" /> Appearance
              </TabsTrigger>
              <TabsTrigger value="voice" className={navTriggerCls}>
                <Mic className="size-3.5 text-[color:var(--neon)]" /> Voice
              </TabsTrigger>
              <TabsTrigger value="memory" className={navTriggerCls}>
                <BrainCircuit className="size-3.5 text-[color:var(--neon)]" /> Memory
              </TabsTrigger>
              <TabsTrigger value="history" className={navTriggerCls}>
                <MessagesSquare className="size-3.5 text-[color:var(--neon)]" /> History
              </TabsTrigger>
              <TabsTrigger value="providers" className={navTriggerCls}>
                <ServerCog className="size-3.5 text-[color:var(--neon)]" /> AI &amp; Keys
              </TabsTrigger>
              <TabsTrigger value="diagnostics" className={navTriggerCls}>
                <Activity className="size-3.5 text-[color:var(--neon)]" /> Diagnostics
              </TabsTrigger>
              <TabsTrigger value="about" className={navTriggerCls}>
                <Info className="size-3.5 text-[color:var(--neon)]" /> About
              </TabsTrigger>
            </TabsList>
          </aside>

          {/* Right scrollable pane + sticky action bar */}
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
              <TabsContent value="diagnostics" className="mt-0 space-y-4">
                <DiagnosticsPanel
                  diag={diagnostics}
                  facts={facts.length}
                  pending={pendingReminders}
                />
                <StatsSidebar stats={stats} />
              </TabsContent>

              <TabsContent value="providers" className="mt-0">
                <ProvidersTab
                  value={settings.providerOrder}
                  onChange={(v) => update("providerOrder", v)}
                  apiKeys={settings.apiKeys}
                  onApiKeyChange={(id, key) =>
                    update("apiKeys", { ...settings.apiKeys, [id]: key })
                  }
                  providerModels={settings.providerModels}
                  onModelChange={(id, model) =>
                    update("providerModels", { ...settings.providerModels, [id]: model })
                  }
                  searchApiKey={settings.searchApiKey}
                  onSearchKeyChange={(key) => update("searchApiKey", key)}
                  lastProvider={lastProvider}
                  onOpenGuide={onOpenApiKeyGuide}
                  aiMode={settings.aiMode}
                  onAiModeChange={(mode) => update("aiMode", mode)}
                  ollamaUrl={settings.ollamaUrl}
                  onOllamaUrlChange={(url) => update("ollamaUrl", url)}
                  ollamaModel={settings.ollamaModel}
                  onOllamaModelChange={(model) => update("ollamaModel", model)}
                  isDesktop={isDesktop}
                />
              </TabsContent>

              <TabsContent value="history" className="mt-0 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-medium text-foreground">Conversation History</h3>
                    <p className="text-xs text-muted-foreground">
                      Segregated by session · 3-day recall
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onClearHistory}
                    disabled={messages.length === 0}
                    className="flex items-center gap-1.5 rounded-lg border border-border bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:border-destructive/50 hover:text-destructive disabled:opacity-40"
                  >
                    <Trash2 className="size-3.5" /> Delete All
                  </button>
                </div>
                <HistoryBrowser
                  messages={messages}
                  onDeleteDay={onDeleteDay}
                  threads={threads}
                  activeThreadId={activeThreadId}
                  onSelectThread={(id) => {
                    onSelectThread?.(id);
                    onOpenChange(false);
                  }}
                  onCreateThread={() => {
                    onCreateThread?.();
                    onOpenChange(false);
                  }}
                  onRenameThread={onRenameThread}
                  onDeleteThread={onDeleteThread}
                  onExportThread={onExportThread}
                />
              </TabsContent>

              <TabsContent value="memory" className="mt-0">
                <MemoryTab
                  facts={facts}
                  addFact={addFact}
                  removeFact={removeFact}
                  clearFacts={clearFacts}
                />
              </TabsContent>

              <TabsContent value="edit" className="mt-0 space-y-4">
                <Field label="Assistant Name">
                  <input
                    className={inputCls}
                    value={settings.assistantName}
                    onChange={(e) => update("assistantName", e.target.value)}
                  />
                </Field>
                <Field label="How it addresses you">
                  <input
                    className={inputCls}
                    value={settings.userName}
                    onChange={(e) => update("userName", e.target.value)}
                  />
                </Field>
                <Field label="Startup Greeting">
                  <textarea
                    className={`${inputCls} h-auto min-h-20 py-2`}
                    value={settings.greeting}
                    onChange={(e) => update("greeting", e.target.value)}
                  />
                </Field>
                <Field label="Prompt Persona Mode">
                  <div className="flex flex-wrap gap-1.5">
                    {PERSONA_PRESETS.map((p) => {
                      const selected = settings.personaPreset === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => update("personaPreset", p.id)}
                          className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                            selected
                              ? "border-[color:var(--neon)]/60 bg-[color:var(--neon)]/15 text-foreground"
                              : "border-border bg-white/[0.03] text-muted-foreground hover:border-white/25 hover:text-foreground"
                          }`}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                </Field>
                <Field label="Custom Instructions (used when Persona is set to Custom)">
                  <textarea
                    className={`${inputCls} h-auto min-h-24 py-2`}
                    placeholder="e.g. Be extremely concise. Always answer in bullet points."
                    value={settings.persona}
                    onChange={(e) => {
                      update("persona", e.target.value);
                      if (settings.personaPreset !== "custom") {
                        update("personaPreset", "custom");
                      }
                    }}
                  />
                </Field>
                <Field label="Microphone Language">
                  <select
                    className={inputCls}
                    value={settings.micLang}
                    onChange={(e) => update("micLang", e.target.value)}
                  >
                    {MIC_LANGS.map((l) => (
                      <option key={l.value} value={l.value}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Microphone Mode">
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      {
                        value: "continuous" as const,
                        title: "Continuous",
                        hint: "Mic stays open and auto-sends each phrase.",
                      },
                      {
                        value: "push" as const,
                        title: "Push-to-talk",
                        hint: "Hold the mic button or Space, release to send.",
                      },
                    ].map((mode) => {
                      const selected = settings.micMode === mode.value;
                      return (
                        <button
                          key={mode.value}
                          onClick={() => update("micMode", mode.value)}
                          className={`rounded-xl border p-3 text-left transition ${
                            selected
                              ? "border-[color:var(--neon)]/70"
                              : "border-border hover:border-[color:var(--neon)]/40"
                          }`}
                        >
                          <p className="flex items-center gap-1.5 font-display text-xs tracking-widest">
                            {mode.title}
                            {selected && <Check className="size-3 text-[color:var(--neon)]" />}
                          </p>
                          <p className="mt-1 text-[0.62rem] text-muted-foreground">{mode.hint}</p>
                        </button>
                      );
                    })}
                  </div>
                </Field>
                <div
                  className={`flex items-center justify-between rounded-xl border border-border p-3 ${
                    settings.micMode === "push" ? "opacity-50" : ""
                  }`}
                >
                  <div>
                    <p className="text-sm">Continuous Listening</p>
                    <p className="text-[0.65rem] text-muted-foreground">
                      Keeps the mic open through pauses instead of stopping after one phrase.
                    </p>
                  </div>
                  <Switch
                    aria-label="Continuous listening"
                    checked={settings.micContinuous}
                    disabled={settings.micMode === "push"}
                    onCheckedChange={(v) => update("micContinuous", v)}
                  />
                </div>
                <div className="flex items-center justify-between rounded-xl border border-border p-3">
                  <div>
                    <p className="text-sm">Voice Output</p>
                    <p className="text-[0.65rem] text-muted-foreground">
                      Master switch for spoken replies — the speaker button in the top bar flips the
                      same setting instantly.
                    </p>
                  </div>
                  <Switch
                    aria-label="Voice output"
                    checked={settings.voiceOutput}
                    onCheckedChange={(v) => update("voiceOutput", v)}
                  />
                </div>
                <div className="flex items-center justify-between rounded-xl border border-border p-3">
                  <div>
                    <p className="text-sm">Voice Activation (Wake Word)</p>
                    <p className="text-[0.65rem] text-muted-foreground">
                      Say “Hey {settings.wakePhrase}” to activate hands-free. Anything spoken after
                      the wake phrase is sent as your command.
                    </p>
                  </div>
                  <Switch
                    aria-label="Voice activation wake word"
                    checked={settings.wakeWord}
                    onCheckedChange={(v) => update("wakeWord", v)}
                  />
                </div>
                <Field label="Global Voice Shortcut Key">
                  <select
                    className={inputCls}
                    value={settings.voiceShortcut}
                    onChange={(e) => update("voiceShortcut", e.target.value)}
                  >
                    <option value="CommandOrControl+Shift+J">Ctrl + Shift + J (Recommended)</option>
                    <option value="Alt+J">Alt + J</option>
                    <option value="CommandOrControl+Shift+Space">Ctrl + Shift + Space</option>
                    <option value="Alt+Space">Alt + Space</option>
                  </select>
                  <p className="mt-1 text-[0.65rem] text-muted-foreground">
                    Summons Jarvis & starts voice from any window (desktop app) or inside any tab /
                    Pop-Out HUD.
                  </p>
                </Field>
                <div className="flex items-center justify-between rounded-xl border border-border p-3">
                  <div>
                    <p className="text-sm">Pop Out Over Other Windows on Exit</p>
                    <p className="text-[0.65rem] text-muted-foreground">
                      In the desktop app, closing the main window pops out a floating Jarvis orb
                      over all windows instead of quitting.
                    </p>
                  </div>
                  <Switch
                    aria-label="Pop out on exit"
                    checked={settings.popoutOnExit}
                    onCheckedChange={(v) => update("popoutOnExit", v)}
                  />
                </div>
                <div className="flex items-center justify-between rounded-xl border border-border p-3">
                  <div>
                    <p className="text-sm">Launch Jarvis on Windows Startup</p>
                    <p className="text-[0.65rem] text-muted-foreground">
                      Starts the desktop app quietly in the system tray at Windows sign-in, ready
                      for {settings.voiceShortcut.replace("CommandOrControl", "Ctrl")}.
                    </p>
                  </div>
                  <Switch
                    aria-label="Launch on Windows startup"
                    checked={settings.launchOnBoot}
                    onCheckedChange={(v) => update("launchOnBoot", v)}
                  />
                </div>
                <Field label="Wake Phrase">
                  <input
                    className={inputCls}
                    value={settings.wakePhrase}
                    onChange={(e) => update("wakePhrase", e.target.value)}
                    placeholder="Jarvis"
                  />
                </Field>
                <Field label="Wake Response">
                  <input
                    className={inputCls}
                    value={settings.wakeResponse}
                    onChange={(e) => update("wakeResponse", e.target.value)}
                    placeholder="Yes, sir?"
                  />
                  <p className="mt-1 text-[0.65rem] text-muted-foreground">
                    Spoken aloud when you say the wake phrase without a command.
                  </p>
                </Field>
                <div className="flex items-center justify-between rounded-xl border border-border p-3">
                  <div>
                    <p className="text-sm">Startup Sound</p>
                    <p className="text-[0.65rem] text-muted-foreground">
                      Plays the boot chime when the system comes online.
                    </p>
                  </div>
                  <Switch
                    aria-label="Startup sound"
                    checked={settings.startupSound}
                    onCheckedChange={(v) => update("startupSound", v)}
                  />
                </div>
                {isDesktop && (
                  <div className="space-y-3 rounded-xl border border-border bg-white/[0.02] p-3.5">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium">Camera Hand Gestures (Python)</p>
                        <p className="text-[0.65rem] text-muted-foreground">
                          Background MediaPipe tracking · Camera permission: {gesturePermission}
                        </p>
                      </div>
                      <Switch
                        aria-label="Camera hand gestures"
                        checked={gestureActive}
                        onCheckedChange={() => onToggleGesture?.()}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm">Read Out Gestures Aloud</p>
                        <p className="text-[0.65rem] text-muted-foreground">
                          Speaks detected hand gestures in background mode using Windows TTS.
                        </p>
                      </div>
                      <Switch
                        aria-label="Read out gestures aloud"
                        checked={settings.gestureSpeech}
                        onCheckedChange={(v) => update("gestureSpeech", v)}
                      />
                    </div>
                    {onRequestCameraPermission && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={onRequestCameraPermission}
                          className="rounded-lg border border-border bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:border-white/25 hover:text-foreground"
                        >
                          Ask Camera Permission Again
                        </button>
                        <Link
                          to="/gestures-guide"
                          onClick={() => onOpenChange(false)}
                          className="rounded-lg border border-cyan-400/35 bg-cyan-400/10 px-3 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-400/20"
                        >
                          Open Gesture Guide
                        </Link>
                      </div>
                    )}
                    {/* Gesture Testing Simulator */}
                    <div className="space-y-2.5 rounded-xl border border-cyan-400/25 bg-black/25 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                            <FlaskConical className="size-3.5 text-cyan-300" />
                            Gesture Testing Simulator
                          </p>
                          <p className="text-[0.65rem] text-muted-foreground">
                            Runs a non-destructive Python self-test on all 9 gestures, MediaPipe
                            model &amp; webcam.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {gestureActive && (
                            <button
                              type="button"
                              onClick={() => void toggleGesturePreview()}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[0.68rem] font-medium transition ${
                                previewOn
                                  ? "border-cyan-400/60 bg-cyan-400/20 text-cyan-200"
                                  : "border-white/15 bg-white/[0.04] text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              <Eye className="size-3" />
                              {previewOn ? "Hide Camera" : "Camera Preview"}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void runGestureSimulator()}
                            disabled={simRunning}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[color:var(--neon)] px-3 py-1 font-mono text-[0.68rem] font-semibold text-black transition hover:opacity-90 disabled:opacity-60"
                          >
                            {simRunning && <Loader2 className="size-3 animate-spin" />}
                            {simRunning ? "Testing…" : "Run Simulator"}
                          </button>
                        </div>
                      </div>

                      {lastGestureLabel && (
                        <div className="flex items-center justify-between rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1.5 text-[0.68rem]">
                          <span className="text-emerald-200">Live Gesture Detected:</span>
                          <span className="font-mono font-semibold text-emerald-300">
                            {lastGestureLabel}
                          </span>
                        </div>
                      )}

                      {simResult && (
                        <div className="space-y-2 border-t border-white/10 pt-2 text-[0.68rem]">
                          {simResult.error ? (
                            <div className="flex items-center gap-1.5 text-destructive">
                              <XCircle className="size-3.5 shrink-0" />
                              <span>{simResult.error}</span>
                            </div>
                          ) : (
                            <>
                              <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
                                <span className="flex items-center gap-1">
                                  {simResult.ok ? (
                                    <CheckCircle2 className="size-3.5 text-emerald-400" />
                                  ) : (
                                    <XCircle className="size-3.5 text-amber-400" />
                                  )}
                                  Python {simResult.python ?? "OK"}
                                </span>
                                <span>
                                  Model:{" "}
                                  <strong
                                    className={
                                      simResult.modelReady ? "text-emerald-300" : "text-destructive"
                                    }
                                  >
                                    {simResult.modelReady ? "Ready" : "Missing"}
                                  </strong>
                                </span>
                                <span>
                                  Webcam:{" "}
                                  <strong
                                    className={
                                      simResult.cameraAvailable === false
                                        ? "text-amber-300"
                                        : "text-emerald-300"
                                    }
                                  >
                                    {simResult.cameraAvailable === false
                                      ? "Not Found"
                                      : "Available"}
                                  </strong>
                                </span>
                              </div>
                              {simResult.results && (
                                <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                                  {simResult.results.map((r) => (
                                    <li
                                      key={r.name}
                                      className="flex items-center justify-between rounded border border-white/10 bg-white/[0.02] px-2 py-1"
                                    >
                                      <span className="truncate text-foreground/90">{r.name}</span>
                                      {r.passed ? (
                                        <CheckCircle2 className="size-3 shrink-0 text-emerald-400" />
                                      ) : (
                                        <XCircle className="size-3 shrink-0 text-destructive" />
                                      )}
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    <ul className="grid grid-cols-1 gap-1 pt-1 text-[0.65rem] text-muted-foreground sm:grid-cols-2">
                      <li>• Index finger: Move cursor</li>
                      <li>• Quick pinch (index + thumb): Left click</li>
                      <li>• Hold pinch (~0.85s): Close active window</li>
                      <li>• Two fingers (index + middle): Scroll</li>
                      <li>• Three fingers: Right click</li>
                      <li>• Four fingers (swipe L/R): Switch window (Alt+Tab)</li>
                      <li>• Four fingers (move U/D): Volume Up / Down</li>
                      <li>• Thumb + pinky (Shaka): Show / Hide Desktop</li>
                      <li>• Index + pinky: Select &amp; move app / folder (Drag)</li>
                      <li>• Open palm: Open J.A.R.V.I.S. window</li>
                      <li>• Closed fist: Media Play / Pause</li>
                    </ul>
                  </div>
                )}
                <div className="space-y-2 rounded-xl border border-border bg-white/[0.02] p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-medium">Local Windows App &amp; OS Control</p>
                    <span className="rounded border border-border px-1.5 py-0.5 font-mono text-[0.6rem] text-muted-foreground uppercase">
                      {isDesktop ? "Desktop Active" : "Desktop App Only"}
                    </span>
                  </div>
                  <p className="text-[0.65rem] text-muted-foreground">
                    Say or type natural Windows commands directly with zero LLM credits:
                  </p>
                  <ul className="grid grid-cols-1 gap-1 text-[0.65rem] text-muted-foreground sm:grid-cols-2">
                    <li>• Open apps: VS Code, Terminal, Notepad, Calculator</li>
                    <li>• Open folders: Downloads, Documents, Desktop</li>
                    <li>• Audio &amp; media: Mute, Volume up/down, Next track</li>
                    <li>• Display &amp; PC: Brightness %, Show Desktop, Lock screen</li>
                  </ul>
                </div>
              </TabsContent>

              <TabsContent value="look" className="mt-0 space-y-6">
                <Field label="Accent Colour">
                  <div className="grid grid-cols-3 gap-2">
                    {ACCENT_PRESETS.map((preset) => {
                      const selected = settings.orbHue === preset.hue;
                      return (
                        <button
                          key={preset.label}
                          onClick={() => update("orbHue", preset.hue)}
                          className={`flex items-center gap-2 rounded-xl border p-2.5 text-left text-xs transition ${
                            selected
                              ? "border-[color:var(--neon)]/70"
                              : "border-border hover:border-[color:var(--neon)]/40"
                          }`}
                        >
                          <span
                            className="size-6 shrink-0 rounded-full"
                            style={{
                              background: `linear-gradient(140deg, oklch(0.72 0.19 ${preset.hue}), oklch(0.3 0.09 ${preset.hue}))`,
                              boxShadow: `0 0 12px oklch(0.7 0.2 ${preset.hue} / 0.7)`,
                            }}
                          />
                          <span className="truncate">{preset.label}</span>
                          {selected && (
                            <Check className="ml-auto size-3 text-[color:var(--neon)]" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </Field>
                <Field label={`Custom Hue — ${settings.orbHue}`}>
                  <Slider
                    aria-label="Custom hue"
                    value={[settings.orbHue]}
                    min={0}
                    max={360}
                    step={1}
                    onValueChange={([v]) => update("orbHue", v ?? 300)}
                  />
                </Field>
                <Field label={`Glow Intensity — ${settings.glow.toFixed(2)}`}>
                  <Slider
                    aria-label="Glow intensity"
                    value={[settings.glow]}
                    min={0.2}
                    max={1.8}
                    step={0.05}
                    onValueChange={([v]) => update("glow", v ?? 1)}
                  />
                </Field>
                <Field label={`Animation Speed — ${settings.animationSpeed.toFixed(2)}x`}>
                  <Slider
                    aria-label="Animation speed"
                    value={[settings.animationSpeed]}
                    min={0.5}
                    max={2}
                    step={0.05}
                    onValueChange={([v]) => update("animationSpeed", v ?? 1)}
                  />
                </Field>
                <Field
                  label={`Glow Temperature — ${settings.glowTemp > 0 ? "+" : ""}${settings.glowTemp} (${
                    settings.glowTemp < -15 ? "warm" : settings.glowTemp > 15 ? "cool" : "neutral"
                  })`}
                >
                  <Slider
                    aria-label="Glow temperature"
                    value={[settings.glowTemp]}
                    min={-80}
                    max={80}
                    step={1}
                    onValueChange={([v]) => update("glowTemp", v ?? 0)}
                  />
                </Field>
                <Field label={`Pulse Rate — ${settings.pulseRate.toFixed(2)}x`}>
                  <Slider
                    aria-label="Pulse rate"
                    value={[settings.pulseRate]}
                    min={0.3}
                    max={2.5}
                    step={0.05}
                    onValueChange={([v]) => update("pulseRate", v ?? 1)}
                  />
                </Field>
                <Field label={`Bloom Intensity — ${settings.bloom.toFixed(2)}`}>
                  <Slider
                    aria-label="Bloom intensity"
                    value={[settings.bloom]}
                    min={0}
                    max={2}
                    step={0.05}
                    onValueChange={([v]) => update("bloom", v ?? 1)}
                  />
                </Field>
                <div
                  className="rounded-xl border p-4 text-center"
                  style={{
                    borderColor: "color-mix(in oklab, var(--neon) 40%, transparent)",
                    boxShadow: "var(--shadow-neon)",
                  }}
                >
                  <p className="font-display tracking-[0.2em] neon-text">LIVE PREVIEW</p>
                  <p className="text-[0.65rem] text-muted-foreground">
                    Colour applies instantly across the interface.
                  </p>
                </div>
              </TabsContent>

              <TabsContent value="voice" className="mt-0 space-y-5">
                <div className="space-y-3">
                  <p className="label-hud text-muted-foreground">Output · assistant voice</p>
                  {VOICE_PRESETS.map((preset) => {
                    const voice = resolve(preset.match);
                    const selected = settings.voiceLabel === preset.label;
                    return (
                      <div
                        key={preset.label}
                        className={`flex items-center justify-between rounded-xl border p-3 ${
                          selected ? "border-[color:var(--neon)]/60" : "border-border"
                        }`}
                      >
                        <div>
                          <p className="font-display text-sm tracking-widest">{preset.label}</p>
                          <p className="text-[0.65rem] text-muted-foreground">
                            {voice?.name ?? "System voice"}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() => onPreview(voice?.voiceURI ?? "")}
                            className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs hover:border-[color:var(--neon)]/60"
                          >
                            <Play className="size-3" /> Preview
                          </button>
                          <button
                            onClick={() => {
                              update("voiceLabel", preset.label);
                              update("voiceURI", voice?.voiceURI ?? "");
                            }}
                            className="flex items-center gap-1.5 rounded-lg border border-[color:var(--neon)]/50 px-3 py-1.5 text-xs text-[color:var(--neon)]"
                          >
                            <Check className="size-3" /> {selected ? "Selected" : "Select"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="space-y-3 border-t border-border pt-4">
                  <p className="label-hud text-muted-foreground">Input · microphone</p>
                  <MicCalibration />
                </div>
              </TabsContent>

              <TabsContent value="about" className="mt-0 space-y-3 py-8 text-center">
                <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
                  Created by
                </p>
                <p className="font-display text-2xl font-semibold tracking-tight text-foreground">
                  G.ROSHAN
                </p>
                <p className="pt-2 text-xs font-medium tracking-wider text-muted-foreground uppercase">
                  Founder &amp; CEO
                </p>
                <p className="brand-mark text-lg">Indus Forge</p>
                <p className="pt-4 font-mono text-xs text-muted-foreground">
                  Version 5.75 — AI Core
                </p>
              </TabsContent>
            </div>

            <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border bg-white/[0.02] px-4 py-3 sm:px-6">
              <p className="text-xs text-muted-foreground">
                {dirty ? "Unsaved changes — save to apply." : "All changes saved."}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onDiscard}
                  disabled={!dirty}
                  className="rounded-xl border border-border bg-white/[0.03] px-4 py-2 text-xs font-medium text-muted-foreground transition hover:border-white/25 hover:text-foreground disabled:opacity-40"
                >
                  Discard
                </button>
                <button
                  type="button"
                  onClick={onSave}
                  disabled={!dirty}
                  className="rounded-xl bg-foreground px-4 py-2 text-xs font-semibold text-background transition hover:opacity-90 disabled:bg-white/[0.08] disabled:text-muted-foreground disabled:opacity-50"
                >
                  Save changes
                </button>
              </div>
            </div>
          </div>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
