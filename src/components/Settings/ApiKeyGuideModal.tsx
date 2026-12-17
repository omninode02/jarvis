import { useEffect, useRef, useState } from "react";
import { ArrowRight, ExternalLink, KeyRound, Settings, Sparkles, X } from "lucide-react";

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
            <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-[color:var(--neon)]/40 bg-[color:var(--neon)]/15 text-[color:var(--neon)]">
              <KeyRound className="size-4" aria-hidden="true" />
            </span>
            <div>
              <h1
                id="api-key-guide-title"
                className="font-display text-base font-semibold tracking-tight text-foreground sm:text-lg"
              >
                {context === "download"
                  ? "J.A.R.V.I.S. Download Started — Set Up Your API Key"
                  : "Integrate Your AI API Key in Settings"}
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {context === "download" ? (
                  <>
                    While your installer downloads, follow these steps to generate a free API key
                    and paste it in{" "}
                    <strong className="text-foreground">Settings -&gt; AI &amp; Keys</strong> once
                    you launch J.A.R.V.I.S.
                  </>
                ) : (
                  <>
                    Please integrate an API key in{" "}
                    <strong className="text-foreground">Settings -&gt; AI &amp; Keys</strong> for
                    reliable, uninterrupted access to J.A.R.V.I.S. AI.
                  </>
                )}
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

        {/* Provider Selector */}
        <div>
          <p className="mb-2 font-mono text-[0.65rem] tracking-wider text-muted-foreground uppercase">
            Choose a Provider to Set Up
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
              Step 2 · Open Settings -&gt; AI &amp; Keys
            </span>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              Click the{" "}
              <Settings
                className="mx-0.5 inline size-3.5 text-[color:var(--neon)]"
                aria-hidden="true"
              />{" "}
              <strong className="text-foreground">Settings</strong> gear in the top bar (or use the
              button below), then open the{" "}
              <strong className="text-foreground">AI &amp; Keys</strong> tab.
            </p>
          </li>

          <li className="rounded-xl border border-border bg-white/[0.025] p-3.5">
            <span className="font-mono text-[0.68rem] font-semibold tracking-wider text-[color:var(--neon)] uppercase">
              Step 3 · Paste, Test &amp; Save in J.A.R.V.I.S.
            </span>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              Paste your key into <code className="font-mono text-foreground">{guide.envName}</code>
              , click <strong className="text-foreground">Test</strong> to verify the connection,
              and press <strong className="text-foreground">Save Changes</strong>. Your key stays
              stored in your J.A.R.V.I.S. settings.
            </p>
          </li>
        </ol>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
          <div className="flex flex-wrap items-center gap-2">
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
            Open Settings -&gt; AI &amp; Keys
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </dialog>
  );
}
