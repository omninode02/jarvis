import { useCallback, useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  EyeOff,
  FlaskConical,
  Globe,
  KeyRound,
  Loader2,
  RotateCcw,
  ServerCog,
  Signal,
  X,
  XCircle,
} from "lucide-react";

type ProviderRow = { id: string; hasKey: boolean; defaultModel?: string };
type Status = { envOrder: string | null; order: ProviderRow[]; hasSearchKey?: boolean };
type TestState = { state: "testing" | "ok" | "error"; message?: string | undefined };

const DEFAULT_PROVIDERS = ["lovable", "openai", "gemini", "groq", "xai", "openrouter"];

const LABELS: Record<string, string> = {
  lovable: "Lovable AI (built-in)",
  openai: "OpenAI",
  gemini: "Google Gemini",
  groq: "Groq",
  xai: "xAI / Grok",
  openrouter: "OpenRouter",
};

const KEY_NAMES: Record<string, string> = {
  lovable: "LOVABLE_API_KEY",
  openai: "OPENAI_API_KEY",
  gemini: "GEMINI_API_KEY",
  groq: "GROQ_API_KEY",
  xai: "XAI_API_KEY",
  openrouter: "OPENROUTER_API_KEY",
};

const KEY_PLACEHOLDERS: Record<string, string> = {
  lovable: "Paste LOVABLE_API_KEY...",
  openai: "sk-...",
  gemini: "AIza...",
  groq: "gsk_...",
  xai: "xai-...",
  openrouter: "sk-or-...",
};

const MODEL_SUGGESTIONS: Record<string, string[]> = {
  lovable: ["openai/gpt-5.6-terra", "openai/gpt-5", "google/gemini-2.5-flash"],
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
};

/** View/reorder the AI provider fallback chain, add local API keys, pick models, and test keys. */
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
}: Props) {
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [visible, setVisible] = useState<Record<string, boolean>>({});
  const [searchKeyVisible, setSearchKeyVisible] = useState(false);
  const [tests, setTests] = useState<Record<string, TestState>>({});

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
                className="rounded-lg border border-[color:var(--neon)]/35 bg-[color:var(--neon)]/10 px-2 py-0.5 text-[0.65rem] font-medium text-foreground transition hover:border-[color:var(--neon)]/70"
              >
                Setup Guide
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
          placeholder={status?.envOrder ?? "lovable,openai,gemini,groq,xai,openrouter"}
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
