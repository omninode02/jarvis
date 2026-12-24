import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Check,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  KeyRound,
  Settings,
  Sparkles,
  Terminal,
  X,
} from "lucide-react";

type ProviderGuide = {
  id: string;
  name: string;
  envName: string;
  prefix: string;
  consoleLabel: string;
  consoleUrl: string;
  steps: string[];
};

const PROVIDER_GUIDES: ProviderGuide[] = [
  {
    id: "gemini",
    name: "Google Gemini",
    envName: "GEMINI_API_KEY",
    prefix: "AIza...",
    consoleLabel: "Open Google AI Studio",
    consoleUrl: "https://aistudio.google.com/apikey",
    steps: [
      "Sign in to Google AI Studio and click Create API key.",
      "Select or create a Google Cloud project, then copy the generated key (starts with AIza...).",
    ],
  },
  {
    id: "openai",
    name: "OpenAI",
    envName: "OPENAI_API_KEY",
    prefix: "sk-...",
    consoleLabel: "Open OpenAI API Keys",
    consoleUrl: "https://platform.openai.com/api-keys",
    steps: [
      "Sign in to the OpenAI Platform and open Dashboard -> API keys.",
      "Click + Create new secret key, name it Jarvis, and copy the key immediately (starts with sk-...).",
    ],
  },
  {
    id: "groq",
    name: "Groq",
    envName: "GROQ_API_KEY",
    prefix: "gsk_...",
    consoleLabel: "Open Groq Console",
    consoleUrl: "https://console.groq.com/keys",
    steps: [
      "Sign in to GroqCloud Console and navigate to API Keys.",
      "Click Create API Key, enter a label such as Jarvis, and copy the key (starts with gsk_...).",
    ],
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    envName: "OPENROUTER_API_KEY",
    prefix: "sk-or-...",
    consoleLabel: "Open OpenRouter Keys",
    consoleUrl: "https://openrouter.ai/keys",
    steps: [
      "Sign in to OpenRouter and go to Keys.",
      "Click Create Key, set an optional credit limit, and copy the token (starts with sk-or-...).",
    ],
  },
];

const DEFAULT_GUIDE = PROVIDER_GUIDES[0]!;

function CopyCmd({ cmd }: { cmd: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-slate-100">
      <code className="truncate">{cmd}</code>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(cmd).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          });
        }}
        className="inline-flex shrink-0 items-center gap-1 rounded border border-white/15 bg-white/[0.06] px-2 py-0.5 text-[0.65rem] text-foreground transition hover:border-cyan-400/50"
      >
        {copied ? <Check className="size-3 text-emerald-400" /> : <Copy className="size-3" />}
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

type Props = {
  open: boolean;
  context?: "app" | "download";
  onClose: () => void;
  onOpenSettings: () => void;
  onDismissForever: () => void;
};

/**
 * Native top-layer modal dialog prompting users to integrate an AI API key
 * and walking them step by step through key generation and insertion in Jarvis.
 */
export function ApiKeyGuideModal({
  open,
  context = "app",
  onClose,
  onOpenSettings,
  onDismissForever,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [selectedMode, setSelectedMode] = useState<"ollama" | "cloud">("ollama");
  const [selectedId, setSelectedId] = useState<string>("gemini");

  const guide = PROVIDER_GUIDES.find((p) => p.id === selectedId) ?? DEFAULT_GUIDE;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Progressive light-dismiss fallback for browsers without native dialog `closedby`.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
      pressedOutside = false;
    };
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="api-key-guide-title"
      onClose={() => {
        const dialog = dialogRef.current;
        if (dialog) dialog.returnValue = "";
        if (open) onClose();
      }}
      {...({ closedby: "any" } as Record<string, string>)}
      className="jarvis-native-dialog panel m-auto max-h-[88dvh] w-[calc(100%-2rem)] max-w-xl overflow-y-auto p-0 text-foreground"
    >
      <div className="space-y-5 p-5 sm:p-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-cyan-400/50 bg-cyan-400/15 text-cyan-300">
              {selectedMode === "ollama" ? (
                <Cpu className="size-4" aria-hidden="true" />
              ) : (
                <KeyRound className="size-4" aria-hidden="true" />
              )}
            </span>
            <div>
              <h1
                id="api-key-guide-title"
                className="font-display text-base font-semibold tracking-tight text-foreground sm:text-lg"
              >
                {context === "download"
                  ? "J.A.R.V.I.S. Download Started — Set Up Local AI (Ollama)"
                  : "Set Up Local AI (Ollama) in J.A.R.V.I.S."}
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Run everyday chat &amp; Live Mode{" "}
                <strong className="text-foreground">100% locally with 0 API credits</strong> using
                Ollama (<code className="font-mono text-foreground">llama3.2:1b</code>). Cloud API
                keys are optional and only used for Deep Research.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close API key setup guide"
            className="grid size-8 shrink-0 place-items-center rounded-lg border border-border bg-white/[0.03] text-muted-foreground transition hover:border-white/25 hover:text-foreground"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {/* Primary Highlighted Mode Tabs: Ollama (Featured) vs Optional Cloud API Keys */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setSelectedMode("ollama")}
            className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-left transition ${
              selectedMode === "ollama"
                ? "border-cyan-400/70 bg-cyan-400/15 text-foreground shadow-[0_0_24px_rgba(34,211,238,0.16)]"
                : "border-border bg-white/[0.03] text-muted-foreground hover:border-white/25 hover:text-foreground"
            }`}
          >
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <Cpu className="size-3.5 text-cyan-300" />
                Local AI (Ollama)
              </div>
              <div className="mt-0.5 text-[0.65rem] text-muted-foreground">Default · 0 Credits</div>
            </div>
            <span className="rounded-full border border-emerald-400/40 bg-emerald-400/15 px-1.5 py-0.5 font-mono text-[0.55rem] text-emerald-300 uppercase">
              Recommended
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedMode("cloud")}
            className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-left transition ${
              selectedMode === "cloud"
                ? "border-[color:var(--neon)]/70 bg-[color:var(--neon)]/15 text-foreground"
                : "border-border bg-white/[0.03] text-muted-foreground hover:border-white/25 hover:text-foreground"
            }`}
          >
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <KeyRound className="size-3.5 text-amber-300" />
                Cloud API Keys
              </div>
              <div className="mt-0.5 text-[0.65rem] text-muted-foreground">
                Optional · Deep Research
              </div>
            </div>
          </button>
        </div>

        {selectedMode === "ollama" ? (
          <ol className="space-y-3">
            <li className="rounded-xl border border-cyan-400/35 bg-cyan-400/[0.05] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[0.68rem] font-semibold tracking-wider text-cyan-300 uppercase">
                  Step 1 · Download &amp; Install Ollama
                </span>
                <span className="rounded border border-white/10 bg-black/30 px-2 py-0.5 font-mono text-[0.62rem] text-muted-foreground">
                  Windows
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                Download Ollama for Windows and run the installer. It runs quietly in your system
                tray on <code className="font-mono text-foreground">http://localhost:11434</code>.
              </p>
              <a
                href="https://ollama.com/download"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-cyan-300"
              >
                <Download className="size-3.5" aria-hidden="true" />
                Download Ollama
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </a>
            </li>

            <li className="rounded-xl border border-border bg-white/[0.025] p-3.5 space-y-2">
              <span className="flex items-center gap-1.5 font-mono text-[0.68rem] font-semibold tracking-wider text-cyan-300 uppercase">
                <Terminal className="size-3.5" />
                Step 2 · Run Terminal Commands (PowerShell / CMD)
              </span>
              <CopyCmd cmd="ollama pull llama3.2:1b" />
              <CopyCmd cmd="ollama serve" />
              <p className="text-[0.68rem] text-muted-foreground">
                Run <code className="font-mono text-foreground">ollama pull llama3.2:1b</code> once
                to download the model, and{" "}
                <code className="font-mono text-foreground">ollama serve</code> if Ollama isn&apos;t
                already running in your tray.
              </p>
            </li>

            <li className="rounded-xl border border-border bg-white/[0.025] p-3.5">
              <span className="font-mono text-[0.68rem] font-semibold tracking-wider text-cyan-300 uppercase">
                Step 3 · Verify in J.A.R.V.I.S. Settings
              </span>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                Open{" "}
                <Settings className="mx-0.5 inline size-3.5 text-cyan-300" aria-hidden="true" />{" "}
                <strong className="text-foreground">Settings -&gt; AI &amp; Keys</strong>, keep{" "}
                <strong className="text-foreground">Local AI (Ollama)</strong> selected, and click{" "}
                <strong className="text-foreground">Re-check</strong>. Everyday chat &amp; Live Mode
                will run locally!
              </p>
            </li>
          </ol>
        ) : (
          <>
            {/* Provider Selector */}
            <div>
              <p className="mb-2 font-mono text-[0.65rem] tracking-wider text-muted-foreground uppercase">
                Optional Cloud Key (Only Needed for Deep Research)
              </p>
              <div
                className="flex flex-wrap gap-1.5"
                role="group"
                aria-label="Select AI provider guide"
              >
                {PROVIDER_GUIDES.map((p) => {
                  const active = p.id === guide.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedId(p.id)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                        active
                          ? "border-[color:var(--neon)]/70 bg-[color:var(--neon)]/15 text-foreground"
                          : "border-border bg-white/[0.03] text-muted-foreground hover:border-white/25 hover:text-foreground"
                      }`}
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step-by-Step Instructions */}
            <ol className="space-y-3">
              <li className="rounded-xl border border-border bg-white/[0.025] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[0.68rem] font-semibold tracking-wider text-[color:var(--neon)] uppercase">
                    Step 1 · Generate Your {guide.name} Key
                  </span>
                  <span className="rounded border border-white/10 bg-black/30 px-2 py-0.5 font-mono text-[0.62rem] text-muted-foreground">
                    Format: {guide.prefix}
                  </span>
                </div>
                <ul className="mt-2 space-y-1 text-xs leading-relaxed text-muted-foreground">
                  {guide.steps.map((step) => (
                    <li key={step}>• {step}</li>
                  ))}
                </ul>
                <a
                  href={guide.consoleUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-foreground transition hover:border-[color:var(--neon)]/60"
                >
                  {guide.consoleLabel}
                  <ExternalLink className="size-3.5 text-[color:var(--neon)]" aria-hidden="true" />
                </a>
              </li>

              <li className="rounded-xl border border-border bg-white/[0.025] p-3.5">
                <span className="font-mono text-[0.68rem] font-semibold tracking-wider text-[color:var(--neon)] uppercase">
                  Step 2 · Paste &amp; Test in Settings -&gt; AI &amp; Keys
                </span>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  Paste your key into{" "}
                  <code className="font-mono text-foreground">{guide.envName}</code>, click{" "}
                  <strong className="text-foreground">Test</strong>, and press{" "}
                  <strong className="text-foreground">Save Changes</strong>.
                </p>
              </li>
            </ol>
          </>
        )}

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/ollama-guide"
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/35 bg-cyan-400/10 px-3 py-2 text-xs font-medium text-cyan-200 transition hover:bg-cyan-400/20"
            >
              Full Setup Page
              <ExternalLink className="size-3" />
            </Link>
            <button
              type="button"
              onClick={onDismissForever}
              className="rounded-lg border border-border bg-white/[0.03] px-3 py-2 text-xs text-muted-foreground transition hover:border-white/25 hover:text-foreground"
            >
              Don&apos;t show again
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3 py-2 text-xs text-muted-foreground transition hover:text-foreground"
            >
              Later
            </button>
          </div>

          <button
            type="button"
            autoFocus
            onClick={onOpenSettings}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition hover:bg-primary/90"
          >
            <Sparkles className="size-3.5" aria-hidden="true" />
            Open AI Settings
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </dialog>
  );
}
