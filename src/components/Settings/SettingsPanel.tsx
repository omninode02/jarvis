import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import {
  Play,
  Check,
  Palette,
  Pencil,
  Mic,
  BrainCircuit,
  MessagesSquare,
  Trash2,
  ServerCog,
  Info,
  Activity,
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
  soundTriggerStatus?: "idle" | "listening" | "paused" | "denied" | "error";
  soundTriggerPermission?: "unknown" | "granted" | "denied";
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
  soundTriggerStatus = "idle",
  soundTriggerPermission = "unknown",
  initialTab,
  onOpenApiKeyGuide,
}: Props) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [activeTab, setActiveTab] = useState<string>(initialTab || "edit");
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<{
    ok: boolean;
    currentVersion?: string;
    latestVersion?: string;
    updateAvailable?: boolean;
    downloadUrl?: string;
    error?: string;
  } | null>(null);
  const [updateProgress, setUpdateProgress] = useState<number | null>(null);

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
                    Summons Jarvis &amp; starts voice from any window (desktop app) or inside any tab.
                  </p>
                </Field>
                <div className="flex items-center justify-between rounded-xl border border-border p-3">
                  <div>
                    <p className="text-sm">Floating Desktop Orb</p>
                    <p className="text-[0.65rem] text-muted-foreground">
                      Shows a compact blue glowing orb above all Windows apps so you can click to
                      open J.A.R.V.I.S. anytime.
                    </p>
                  </div>
                  <Switch
                    aria-label="Floating desktop orb"
                    checked={settings.floatingOrb}
                    onCheckedChange={(v) => update("floatingOrb", v)}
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
                <div className="flex items-center justify-between rounded-xl border border-border p-3">
                  <div>
                    <p className="text-sm">Transparent Sci-Fi Autopilot HUD</p>
                    <p className="text-[0.65rem] text-muted-foreground">
                      Shows a translucent central-orb HUD with continuous local voice autopilot.
                    </p>
                  </div>
                  <Switch
                    aria-label="Transparent sci-fi autopilot HUD"
                    checked={settings.transparentAutopilot}
                    onCheckedChange={(v) => update("transparentAutopilot", v)}
                  />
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
                  <div className="flex items-center justify-between gap-2">
                    <p className="label-hud text-muted-foreground">Sound Trigger Activation</p>
                    <span className="rounded-full border border-border px-2 py-0.5 font-mono text-[0.6rem] uppercase text-muted-foreground">
                      Mic: {soundTriggerPermission} · {soundTriggerStatus}
                    </span>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-border p-3">
                    <div>
                      <p className="text-sm">Enable Snap Trigger</p>
                      <p className="text-[0.65rem] text-muted-foreground">
                        Detects sharp finger-snap transients locally (zero STT/cloud).
                      </p>
                    </div>
                    <Switch
                      aria-label="Enable Snap Trigger"
                      checked={settings.soundTriggerSnap}
                      onCheckedChange={(v) => update("soundTriggerSnap", v)}
                    />
                  </div>

                  {settings.soundTriggerSnap && (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-white/[0.02] px-3 py-2.5">
                      <div>
                        <p className="text-xs font-medium">Snap Pattern</p>
                        <p className="text-[0.62rem] text-muted-foreground">
                          Double-snap (2 crisp snaps) eliminates false triggers from room noise.
                        </p>
                      </div>
                      <select
                        aria-label="Snap pattern mode"
                        value={settings.soundTriggerSnapMode}
                        onChange={(e) =>
                          update("soundTriggerSnapMode", e.target.value as "double" | "single")
                        }
                        className="h-8 rounded-lg border border-input bg-white/[0.05] px-2 text-xs text-foreground outline-none"
                      >
                        <option value="double">Double Snap (Recommended)</option>
                        <option value="single">Single Snap</option>
                      </select>
                    </div>
                  )}

                  <div className="flex items-center justify-between rounded-xl border border-border p-3">
                    <div>
                      <p className="text-sm">Enable Whistle Trigger</p>
                      <p className="text-[0.65rem] text-muted-foreground">
                        Detects sustained tonal mouth whistles (900–3600 Hz) locally.
                      </p>
                    </div>
                    <Switch
                      aria-label="Enable Whistle Trigger"
                      checked={settings.soundTriggerWhistle}
                      onCheckedChange={(v) => update("soundTriggerWhistle", v)}
                    />
                  </div>

                  {(settings.soundTriggerSnap || settings.soundTriggerWhistle) && (
                    <button
                      type="button"
                      onClick={() => {
                        update("soundTriggerSnap", false);
                        update("soundTriggerWhistle", false);
                      }}
                      className="w-full rounded-xl border border-border bg-white/[0.03] py-2 text-xs text-muted-foreground transition hover:border-destructive/50 hover:text-destructive"
                    >
                      Disable All Sound-Trigger Detection
                    </button>
                  )}
                </div>

                <div className="space-y-3 border-t border-border pt-4">
                  <p className="label-hud text-muted-foreground">Mic &amp; Triggers Test</p>
                  <MicCalibration
                    sensitivity={settings.soundTriggerSensitivity}
                    onSensitivityChange={(v) => update("soundTriggerSensitivity", v)}
                    deviceId={settings.soundTriggerDeviceId}
                    onDeviceChange={(id) => update("soundTriggerDeviceId", id)}
                    snapProfile={settings.soundTriggerSnapProfile}
                    onSnapProfileChange={(p) => update("soundTriggerSnapProfile", p)}
                  />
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

                {isDesktop && (
                  <div className="mx-auto mt-6 max-w-sm space-y-3 rounded-xl border border-border bg-white/[0.02] p-4 text-left">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-foreground">Desktop App Updater</p>
                        <p className="text-[0.65rem] text-muted-foreground">
                          Checks GitHub Releases for newer Windows installers.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={updateChecking || updateProgress !== null}
                        onClick={() => {
                          const bridge = (
                            window as unknown as {
                              jarvisDesktop?: {
                                checkForUpdates?: () => Promise<typeof updateInfo>;
                              };
                            }
                          ).jarvisDesktop;
                          if (!bridge?.checkForUpdates) return;
                          setUpdateChecking(true);
                          void bridge
                            .checkForUpdates()
                            .then((res) => setUpdateInfo(res))
                            .finally(() => setUpdateChecking(false));
                        }}
                        className="shrink-0 rounded-lg border border-[color:var(--neon)]/50 bg-[color:var(--neon)]/10 px-2.5 py-1.5 text-[0.68rem] font-medium text-[color:var(--neon)] transition hover:bg-[color:var(--neon)]/20 disabled:opacity-50"
                      >
                        {updateChecking ? "Checking..." : "Check for Updates"}
                      </button>
                    </div>

                    {updateInfo && (
                      <div className="space-y-2 text-[0.7rem]">
                        {updateInfo.error ? (
                          <p className="text-destructive">{updateInfo.error}</p>
                        ) : updateInfo.updateAvailable ? (
                          <div className="space-y-2">
                            <p className="text-emerald-300">
                              Update available: v{updateInfo.latestVersion} (current v
                              {updateInfo.currentVersion})
                            </p>
                            {updateInfo.downloadUrl && (
                              <button
                                type="button"
                                disabled={updateProgress !== null}
                                onClick={() => {
                                  const bridge = (
                                    window as unknown as {
                                      jarvisDesktop?: {
                                        installUpdate?: (url: string) => Promise<{ ok: boolean }>;
                                        onUpdaterProgress?: (
                                          cb: (p: { percent?: number }) => void,
                                        ) => () => void;
                                      };
                                    }
                                  ).jarvisDesktop;
                                  if (!bridge?.installUpdate || !updateInfo.downloadUrl) return;
                                  setUpdateProgress(0);
                                  const unsub = bridge.onUpdaterProgress?.((p) => {
                                    if (typeof p.percent === "number") setUpdateProgress(p.percent);
                                  });
                                  void bridge.installUpdate(updateInfo.downloadUrl).finally(() => {
                                    unsub?.();
                                  });
                                }}
                                className="w-full rounded-lg bg-[color:var(--neon)] py-1.5 text-xs font-semibold text-slate-950 transition hover:opacity-90 disabled:opacity-50"
                              >
                                {updateProgress !== null
                                  ? `Downloading Update (${updateProgress}%)...`
                                  : "Download & Install Update"}
                              </button>
                            )}
                          </div>
                        ) : (
                          <p className="text-muted-foreground">
                            You are up to date (v{updateInfo.currentVersion}).
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}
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
