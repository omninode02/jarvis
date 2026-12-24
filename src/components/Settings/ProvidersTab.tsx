import { useCallback, useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Cloud,
  Cpu,
  Download,
  Eye,
  EyeOff,
  FlaskConical,
  Globe,
  KeyRound,
  Loader2,
  RefreshCw,
  RotateCcw,
  ServerCog,
  Signal,
  X,
  XCircle,
} from "lucide-react";

type OllamaModelInfo = { name: string; size: number };
export type OllamaStatusResult = {
  running: boolean;
  installed: boolean;
  baseUrl: string;
  model: string;
  modelAvailable: boolean;
  models: OllamaModelInfo[];
  error?: string;
};
type OllamaPullProgress = {
  model: string;
  status: string;
  completed?: number;
  total?: number;
  percent?: number;
};

type OllamaBridge = {
  ollamaStatus?: (opts?: { baseUrl?: string; model?: string }) => Promise<OllamaStatusResult>;
  ollamaStart?: (opts?: {
    baseUrl?: string;
    model?: string;
  }) => Promise<{ ok: boolean; status?: OllamaStatusResult; error?: string }>;
  ollamaPullModel?: (opts?: {
    baseUrl?: string;
    model?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onOllamaPullProgress?: (cb: (progress: OllamaPullProgress) => void) => () => void;
  openExternal?: (url: string) => void;
};

function getOllamaBridge(): OllamaBridge | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { jarvisDesktop?: OllamaBridge }).jarvisDesktop;
}

type ProviderRow = { id: string; hasKey: boolean; defaultModel?: string };
type Status = { envOrder: string | null; order: ProviderRow[]; hasSearchKey?: boolean };
type TestState = { state: "testing" | "ok" | "error"; message?: string | undefined };

const DEFAULT_PROVIDERS = ["openai", "gemini", "groq", "xai", "openrouter"];

const LABELS: Record<string, string> = {
  ollama: "Ollama (Local AI)",
  openai: "OpenAI",
  gemini: "Google Gemini",
  groq: "Groq",
  xai: "xAI / Grok",
  openrouter: "OpenRouter",
};

const KEY_NAMES: Record<string, string> = {
  openai: "OPENAI_API_KEY",
  gemini: "GEMINI_API_KEY",
  groq: "GROQ_API_KEY",
  xai: "XAI_API_KEY",
  openrouter: "OPENROUTER_API_KEY",
};

const KEY_PLACEHOLDERS: Record<string, string> = {
  openai: "sk-...",
  gemini: "AIza...",
  groq: "gsk_...",
  xai: "xai-...",
  openrouter: "sk-or-...",
};

const MODEL_SUGGESTIONS: Record<string, string[]> = {
  openai: ["gpt-4.1-mini", "gpt-4o-mini", "gpt-4.1", "gpt-5"],
  gemini: ["gemini-3.5-flash-lite", "gemini-flash-latest", "gemini-3.5-flash", "gemini-3.5-pro"],
  groq: ["llama-3.3-70b-versatile", "llama-3.1-8b-instant", "openai/gpt-oss-120b"],
  xai: ["grok-4-fast", "grok-3", "grok-3-mini"],
  openrouter: ["google/gemini-2.5-flash", "anthropic/claude-sonnet-4", "openai/gpt-4o"],
};

type Props = {
  /** Comma-separated override, empty string = follow the server's AI_PROVIDER_ORDER. */
  value: string;
  onChange: (v: string) => void;
  apiKeys: Record<string, string>;
  onApiKeyChange: (providerId: string, key: string) => void;
  providerModels: Record<string, string>;
  onModelChange: (providerId: string, model: string) => void;
  searchApiKey: string;
  onSearchKeyChange: (key: string) => void;
  lastProvider: string | null;
  onOpenGuide?: (() => void) | undefined;
  aiMode?: "local" | "cloud";
  onAiModeChange?: (mode: "local" | "cloud") => void;
  ollamaUrl?: string;
  onOllamaUrlChange?: (url: string) => void;
  ollamaModel?: string;
  onOllamaModelChange?: (model: string) => void;
  isDesktop?: boolean;
};

/** View/reorder the AI provider fallback chain, configure Local Ollama AI, add cloud keys, and test connections. */
export function ProvidersTab({
  value,
  onChange,
  apiKeys,
  onApiKeyChange,
  providerModels,
  onModelChange,
  searchApiKey,
  onSearchKeyChange,
  lastProvider,
  onOpenGuide,
  aiMode = "local",
  onAiModeChange,
  ollamaUrl = "http://localhost:11434",
  onOllamaUrlChange,
  ollamaModel = "llama3.2:1b",
  onOllamaModelChange,
  isDesktop = false,
}: Props) {
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [visible, setVisible] = useState<Record<string, boolean>>({});
  const [searchKeyVisible, setSearchKeyVisible] = useState(false);
  const [tests, setTests] = useState<Record<string, TestState>>({});
  const [ollamaState, setOllamaState] = useState<OllamaStatusResult | null>(null);
  const [ollamaChecking, setOllamaChecking] = useState(false);
  const [ollamaStarting, setOllamaStarting] = useState(false);
  const [ollamaPulling, setOllamaPulling] = useState(false);
  const [ollamaPullInfo, setOllamaPullInfo] = useState<OllamaPullProgress | null>(null);
  const [ollamaPullError, setOllamaPullError] = useState<string | null>(null);

  const checkOllama = useCallback(async () => {
    const bridge = getOllamaBridge();
    if (!bridge?.ollamaStatus) return;
    setOllamaChecking(true);
    try {
      const res = await bridge.ollamaStatus({ baseUrl: ollamaUrl, model: ollamaModel });
      setOllamaState(res);
    } finally {
      setOllamaChecking(false);
    }
  }, [ollamaUrl, ollamaModel]);

  useEffect(() => {
    if (!isDesktop) return;
    void checkOllama();
  }, [isDesktop, checkOllama]);

  useEffect(() => {
    const bridge = getOllamaBridge();
    if (!bridge?.onOllamaPullProgress) return;
    return bridge.onOllamaPullProgress((progress) => {
      setOllamaPullInfo(progress);
    });
  }, []);

  const handleStartOllama = async () => {
    const bridge = getOllamaBridge();
    if (!bridge?.ollamaStart) return;
    setOllamaStarting(true);
    setOllamaPullError(null);
    try {
      const res = await bridge.ollamaStart({ baseUrl: ollamaUrl, model: ollamaModel });
      if (res.status) setOllamaState(res.status);
      else await checkOllama();
      if (!res.ok && res.error) setOllamaPullError(res.error);
    } finally {
      setOllamaStarting(false);
    }
  };

  const handlePullModel = async () => {
    const bridge = getOllamaBridge();
    if (!bridge?.ollamaPullModel) return;
    setOllamaPulling(true);
    setOllamaPullError(null);
    setOllamaPullInfo({ model: ollamaModel, status: "Starting download…" });
    try {
      const res = await bridge.ollamaPullModel({ baseUrl: ollamaUrl, model: ollamaModel });
      if (!res.ok) {
        setOllamaPullError(res.error || "Failed to download model.");
      } else {
        await checkOllama();
      }
    } finally {
      setOllamaPulling(false);
    }
  };

  const load = useCallback(async (order: string) => {
    try {
      const res = await fetch(`/api/chat${order ? `?order=${encodeURIComponent(order)}` : ""}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setStatus((await res.json()) as Status);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read provider status.");
    }
  }, []);

  useEffect(() => {
    void load(value);
  }, [load, value]);

  const rows: ProviderRow[] =
    status?.order ?? DEFAULT_PROVIDERS.map((id) => ({ id, hasKey: false }));
  const ids = rows.map((p) => p.id);

  const move = (index: number, dir: -1 | 1) => {
    const next = [...ids];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    const a = next[index]!;
    next[index] = next[target]!;
    next[target] = a;
    onChange(next.join(","));
  };

  const runTest = async (id: string) => {
    setTests((t) => ({ ...t, [id]: { state: "testing" } }));
    try {
      const res = await fetch("/api/chat", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: id,
          apiKey: apiKeys[id] || undefined,
          model: providerModels[id] || undefined,
        }),
      });
      const data = (await res.json()) as { ok: boolean; message?: string };
      setTests((t) => ({
        ...t,
        [id]: { state: data.ok ? "ok" : "error", message: data.message },
      }));
    } catch {
      setTests((t) => ({
        ...t,
        [id]: { state: "error", message: "Request failed" },
      }));
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-white/[0.02] p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-medium text-foreground">Primary AI Mode</p>
            <p className="text-xs text-muted-foreground">
              Ollama is the default for everyday conversations (0 API credits). Cloud API keys
              (Gemini) are only used for Deep Research &amp; Web Grounding.
            </p>
          </div>
          <div className="inline-flex rounded-xl border border-border bg-white/[0.03] p-1">
            <button
              type="button"
              onClick={() => onAiModeChange?.("local")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                aiMode === "local"
                  ? "bg-[color:var(--neon)]/20 text-foreground border border-[color:var(--neon)]/50"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Cpu className="size-3.5" /> Local AI (Ollama)
            </button>
            <button
              type="button"
              onClick={() => onAiModeChange?.("cloud")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                aiMode === "cloud"
                  ? "bg-[color:var(--neon)]/20 text-foreground border border-[color:var(--neon)]/50"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Cloud className="size-3.5" /> Cloud AI (Gemini)
            </button>
          </div>
        </div>

        {isDesktop ? (
          <div className="space-y-3 rounded-xl border border-white/10 bg-black/20 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {ollamaChecking ? (
                  <Loader2 className="size-4 animate-spin text-[color:var(--neon)]" />
                ) : ollamaState?.running && ollamaState.modelAvailable ? (
                  <CheckCircle2 className="size-4 text-emerald-400" />
                ) : (
                  <XCircle className="size-4 text-amber-400" />
                )}
                <div>
                  <p className="text-xs font-medium text-foreground">
                    {ollamaChecking
                      ? "Checking local Ollama service…"
                      : ollamaState?.running && ollamaState.modelAvailable
                        ? `Ollama Ready · ${ollamaModel}`
                        : ollamaState?.running
                          ? `Ollama Running · Model "${ollamaModel}" missing`
                          : ollamaState?.installed
                            ? "Ollama Installed · Service Not Running"
                            : "Ollama Not Detected"}
                  </p>
                  <p className="text-[0.68rem] text-muted-foreground">
                    {ollamaState?.running
                      ? `${ollamaState.models.length} local model${ollamaState.models.length === 1 ? "" : "s"} installed at ${ollamaState.baseUrl}`
                      : (ollamaState?.error ?? "Start Ollama on Windows to use local AI.")}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void checkOllama()}
                disabled={ollamaChecking}
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-foreground transition hover:border-white/25 disabled:opacity-50"
              >
                <RefreshCw className={`size-3 ${ollamaChecking ? "animate-spin" : ""}`} />
                Re-check
              </button>
            </div>

            {ollamaState?.running && !ollamaState.modelAvailable && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs">
                <span className="text-amber-200">
                  Model <code className="font-mono">{ollamaModel}</code> is not pulled yet.
                </span>
                <button
                  type="button"
                  onClick={() => void handlePullModel()}
                  disabled={ollamaPulling}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[color:var(--neon)] px-3 py-1 font-mono text-xs font-semibold text-black transition hover:opacity-90 disabled:opacity-60"
                >
                  {ollamaPulling ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Download className="size-3.5" />
                  )}
                  {ollamaPulling ? "Downloading…" : `Pull ${ollamaModel}`}
                </button>
              </div>
            )}

            {ollamaPulling && ollamaPullInfo && (
              <div className="space-y-1 text-[0.68rem] text-muted-foreground">
                <div className="flex justify-between">
                  <span>{ollamaPullInfo.status}</span>
                  {typeof ollamaPullInfo.percent === "number" && (
                    <span className="font-mono">{ollamaPullInfo.percent}%</span>
                  )}
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full bg-[color:var(--neon)] transition-all"
                    style={{ width: `${ollamaPullInfo.percent ?? 25}%` }}
                  />
                </div>
              </div>
            )}

            {ollamaPullError && <p className="text-xs text-destructive">{ollamaPullError}</p>}

            {ollamaState && !ollamaState.running && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[0.72rem] text-muted-foreground">
                <span>
                  {ollamaState.installed ? (
                    <>
                      Ollama is installed but stopped. Click{" "}
                      <strong className="text-foreground">Start Ollama</strong> or run{" "}
                      <code className="font-mono text-foreground">ollama serve</code>.
                    </>
                  ) : (
                    <>
                      Install Ollama for Windows, then run{" "}
                      <code className="font-mono text-foreground">ollama pull {ollamaModel}</code>.
                    </>
                  )}
                </span>
                {ollamaState.installed ? (
                  <button
                    type="button"
                    onClick={() => void handleStartOllama()}
                    disabled={ollamaStarting}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[color:var(--neon)] px-2.5 py-1 font-mono text-xs font-semibold text-black transition hover:opacity-90 disabled:opacity-60"
                  >
                    {ollamaStarting && <Loader2 className="size-3 animate-spin" />}
                    {ollamaStarting ? "Starting…" : "Start Ollama"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => getOllamaBridge()?.openExternal?.("https://ollama.com/download")}
                    className="rounded-lg border border-[color:var(--neon)]/40 bg-[color:var(--neon)]/15 px-2.5 py-1 text-xs font-medium text-foreground transition hover:border-[color:var(--neon)]/70"
                  >
                    Download Ollama
                  </button>
                )}
              </div>
            )}

            <div className="grid gap-2.5 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="block text-[0.68rem] font-medium text-muted-foreground">
                  Ollama API URL
                </span>
                <input
                  className="h-8 w-full rounded-lg border border-input bg-white/[0.04] px-2.5 font-mono text-xs outline-none focus:border-white/30"
                  value={ollamaUrl}
                  placeholder="http://localhost:11434"
                  onChange={(e) => onOllamaUrlChange?.(e.target.value)}
                />
              </label>
              <label className="block space-y-1">
                <span className="block text-[0.68rem] font-medium text-muted-foreground">
                  Local Model
                </span>
                <input
                  className="h-8 w-full rounded-lg border border-input bg-white/[0.04] px-2.5 font-mono text-xs outline-none focus:border-white/30"
                  value={ollamaModel}
                  placeholder="llama3.2:1b"
                  onChange={(e) => onOllamaModelChange?.(e.target.value)}
                />
              </label>
            </div>

            {ollamaState?.models && ollamaState.models.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[0.65rem] text-muted-foreground">Installed:</span>
                {ollamaState.models.slice(0, 6).map((m) => (
                  <button
                    key={m.name}
                    type="button"
                    onClick={() => onOllamaModelChange?.(m.name)}
                    className={`rounded-md border px-2 py-0.5 font-mono text-[0.65rem] transition ${
                      ollamaModel === m.name
                        ? "border-[color:var(--neon)]/60 bg-[color:var(--neon)]/15 text-foreground"
                        : "border-white/10 bg-white/[0.03] text-muted-foreground hover:border-white/25 hover:text-foreground"
                    }`}
                  >
                    {m.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <p className="rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2 text-xs text-muted-foreground">
            Local Ollama AI runs in the J.A.R.V.I.S. Windows Desktop app (
            <code className="font-mono">http://localhost:11434</code>). Web browser sessions
            automatically use Cloud AI below.
          </p>
        )}
      </div>

      <div className="flex items-center justify-between rounded-xl border border-border bg-white/[0.02] p-3">
        <div>
          <p className="flex items-center gap-1.5 text-sm font-medium">
            <Signal className="size-3.5 text-[color:var(--neon)]" /> Last reply answered by
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Updates after every message, so you can see when a fallback took over.
          </p>
        </div>
        <span className="font-mono text-xs font-semibold tracking-wider text-[color:var(--neon)] uppercase">
          {lastProvider ? (LABELS[lastProvider] ?? lastProvider) : "—"}
        </span>
      </div>

      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <ServerCog className="size-3.5" /> Providers, Models &amp; API Keys
          </p>
          <div className="flex items-center gap-2">
            {onOpenGuide && (
              <button
                type="button"
                onClick={onOpenGuide}
                className="rounded-lg border border-cyan-400/40 bg-cyan-400/15 px-2.5 py-0.5 text-[0.65rem] font-medium text-cyan-200 transition hover:border-cyan-400/70"
              >
                Ollama &amp; AI Guide
              </button>
            )}
            <span className="text-[0.65rem] text-muted-foreground">
              Saved locally · click Save changes below
            </span>
          </div>
        </div>
        {error && <p className="mb-2 text-xs text-destructive">{error}</p>}
        <ul className="space-y-2.5">
          {rows.map((p, i) => {
            const localKey = apiKeys[p.id] ?? "";
            const hasLocal = Boolean(localKey.trim());
            const active = hasLocal || p.hasKey;
            const isShown = Boolean(visible[p.id]);
            const modelVal = providerModels[p.id] ?? "";
            const suggestions = MODEL_SUGGESTIONS[p.id] ?? [];
            const defaultModel = p.defaultModel ?? suggestions[0] ?? "default";
            const testResult = tests[p.id];
            const keyStatus =
              hasLocal && p.hasKey
                ? `Local key + ${KEY_NAMES[p.id]} env configured`
                : hasLocal
                  ? `Local key configured (${KEY_NAMES[p.id]})`
                  : p.hasKey
                    ? `${KEY_NAMES[p.id]} configured (server env)`
                    : `no ${KEY_NAMES[p.id]} — skipped`;

            return (
              <li
                key={p.id}
                className="space-y-2 rounded-xl border border-border bg-white/[0.02] p-3"
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs text-muted-foreground">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{LABELS[p.id] ?? p.id}</p>
                    <p className="flex items-center gap-1 text-[0.68rem] text-muted-foreground">
                      <KeyRound className="size-3 shrink-0" />
                      <span className="truncate">{keyStatus}</span>
                    </p>
                  </div>
                  <span
                    className={`size-2 rounded-full ${
                      active ? "bg-[color:var(--neon)]" : "bg-muted-foreground/40"
                    }`}
                  />
                  <div className="flex gap-1">
                    <button
                      type="button"
                      aria-label={`Move ${p.id} up`}
                      onClick={() => move(i, -1)}
                      disabled={i === 0}
                      className="rounded-lg border border-border p-1.5 text-muted-foreground transition hover:border-white/25 hover:text-foreground disabled:opacity-30"
                    >
                      <ArrowUp className="size-3" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${p.id} down`}
                      onClick={() => move(i, 1)}
                      disabled={i === ids.length - 1}
                      className="rounded-lg border border-border p-1.5 text-muted-foreground transition hover:border-white/25 hover:text-foreground disabled:opacity-30"
                    >
                      <ArrowDown className="size-3" />
                    </button>
                  </div>
                </div>

                <div className="grid gap-2 pl-5 sm:grid-cols-[minmax(0,1fr)_180px]">
                  <div className="flex items-center gap-1.5">
                    <input
                      type={isShown ? "text" : "password"}
                      aria-label={`${LABELS[p.id] ?? p.id} API key`}
                      autoComplete="off"
                      spellCheck={false}
                      value={localKey}
                      placeholder={KEY_PLACEHOLDERS[p.id] ?? `Paste ${KEY_NAMES[p.id]}...`}
                      onChange={(e) => {
                        onApiKeyChange(p.id, e.target.value);
                        setTests((t) => {
                          const next = { ...t };
                          delete next[p.id];
                          return next;
                        });
                      }}
                      className="h-8 min-w-0 flex-1 rounded-lg border border-input bg-white/[0.04] px-2.5 font-mono text-xs outline-none focus:border-white/30"
                    />
                    <button
                      type="button"
                      aria-label={isShown ? `Hide ${p.id} key` : `Show ${p.id} key`}
                      onClick={() => setVisible((v) => ({ ...v, [p.id]: !v[p.id] }))}
                      className="rounded-lg border border-border p-1.5 text-muted-foreground transition hover:border-white/25 hover:text-foreground"
                    >
                      {isShown ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                    </button>
                    {localKey && (
                      <button
                        type="button"
                        aria-label={`Clear ${p.id} key`}
                        onClick={() => onApiKeyChange(p.id, "")}
                        className="rounded-lg border border-border p-1.5 text-muted-foreground transition hover:border-destructive/60 hover:text-destructive"
                      >
                        <X className="size-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void runTest(p.id)}
                      disabled={!active || testResult?.state === "testing"}
                      title={`Test ${LABELS[p.id] ?? p.id} key`}
                      className="flex h-8 shrink-0 items-center gap-1 rounded-lg border border-border bg-white/[0.03] px-2 text-[0.68rem] font-medium text-muted-foreground transition hover:border-white/25 hover:text-foreground disabled:opacity-40"
                    >
                      {testResult?.state === "testing" ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <FlaskConical className="size-3" />
                      )}
                      Test
                    </button>
                  </div>

                  <div>
                    <input
                      type="text"
                      list={`models-${p.id}`}
                      aria-label={`${LABELS[p.id] ?? p.id} model`}
                      value={modelVal}
                      placeholder={defaultModel}
                      onChange={(e) => onModelChange(p.id, e.target.value)}
                      className="h-8 w-full rounded-lg border border-input bg-white/[0.04] px-2.5 font-mono text-xs outline-none focus:border-white/30"
                    />
                    <datalist id={`models-${p.id}`}>
                      {suggestions.map((m) => (
                        <option key={m} value={m} />
                      ))}
                    </datalist>
                  </div>
                </div>

                {testResult && testResult.state !== "testing" && (
                  <p
                    className={`flex items-center gap-1.5 pl-5 text-[0.68rem] ${
                      testResult.state === "ok" ? "text-[color:var(--success)]" : "text-destructive"
                    }`}
                  >
                    {testResult.state === "ok" ? (
                      <CheckCircle2 className="size-3 shrink-0" />
                    ) : (
                      <XCircle className="size-3 shrink-0" />
                    )}
                    <span>{testResult.message}</span>
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="rounded-xl border border-border bg-white/[0.02] p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="flex items-center gap-1.5 text-sm font-medium">
              <Globe className="size-3.5 text-[color:var(--neon)]" /> Web Search Grounding Key
              (Optional)
            </p>
            <p className="mt-0.5 text-[0.68rem] text-muted-foreground">
              Supports Tavily (<code className="font-mono">tvly-…</code>), Brave (
              <code className="font-mono">BSA…</code>), or Serper. Without a key, Gemini uses
              built-in Google Search when Web is toggled on.
            </p>
          </div>
          <span
            className={`size-2 shrink-0 rounded-full ${
              searchApiKey.trim() || status?.hasSearchKey
                ? "bg-[color:var(--neon)]"
                : "bg-muted-foreground/40"
            }`}
          />
        </div>
        <div className="flex items-center gap-1.5">
          <input
            type={searchKeyVisible ? "text" : "password"}
            aria-label="Web search API key"
            autoComplete="off"
            spellCheck={false}
            value={searchApiKey}
            placeholder={
              status?.hasSearchKey
                ? "Server env key configured (override optionally)..."
                : "Paste Tavily (tvly-...), Brave (BSA...), or Serper key..."
            }
            onChange={(e) => onSearchKeyChange(e.target.value)}
            className="h-8 min-w-0 flex-1 rounded-lg border border-input bg-white/[0.04] px-2.5 font-mono text-xs outline-none focus:border-white/30"
          />
          <button
            type="button"
            aria-label={searchKeyVisible ? "Hide search key" : "Show search key"}
            onClick={() => setSearchKeyVisible((v) => !v)}
            className="rounded-lg border border-border p-1.5 text-muted-foreground transition hover:border-white/25 hover:text-foreground"
          >
            {searchKeyVisible ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
          </button>
          {searchApiKey && (
            <button
              type="button"
              aria-label="Clear search key"
              onClick={() => onSearchKeyChange("")}
              className="rounded-lg border border-border p-1.5 text-muted-foreground transition hover:border-destructive/60 hover:text-destructive"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      <label className="block space-y-1.5">
        <span className="block text-xs font-medium text-muted-foreground">
          Order string (editable)
        </span>
        <input
          className="h-10 w-full rounded-xl border border-input bg-white/[0.04] px-3 font-mono text-xs outline-none focus:border-white/30"
          value={value}
          placeholder={status?.envOrder ?? "openai,gemini,groq,xai,openrouter"}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>

      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Chat tries each provider top-down and skips any that is missing a key, rate-limited, or
          failing. Server default:{" "}
          <span className="font-mono">{status?.envOrder ?? "built-in order"}</span>.
        </p>
        <button
          type="button"
          onClick={() => onChange("")}
          className="flex shrink-0 items-center gap-1.5 rounded-xl border border-border bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:border-white/25 hover:text-foreground"
        >
          <RotateCcw className="size-3.5 text-[color:var(--neon)]" /> Reset Order
        </button>
      </div>
    </div>
  );
}
