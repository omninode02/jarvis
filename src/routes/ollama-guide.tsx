import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  KeyRound,
  Radio,
  Settings,
  Sparkles,
  Terminal,
} from "lucide-react";

export const Route = createFileRoute("/ollama-guide")({
  head: () => ({
    meta: [
      { title: "Ollama Local AI Setup Guide · J.A.R.V.I.S. AI OS" },
      {
        name: "description",
        content:
          "Step-by-step instructions to download Ollama on Windows, pull llama3.2:1b in the terminal, and integrate Local AI with J.A.R.V.I.S.",
      },
    ],
  }),
  component: OllamaGuidePage,
});

function CommandBlock({ label, command, note }: { label: string; command: string; note?: string }) {
  const [copied, setCopied] = useState(false);

  const copy = () => {
    void navigator.clipboard?.writeText(command).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div className="rounded-xl border border-white/10 bg-black/40 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[0.66rem] tracking-wider text-cyan-300 uppercase">
          {label}
        </span>
        <button
          type="button"
          onClick={copy}
          className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/[0.05] px-2 py-1 font-mono text-[0.65rem] text-foreground transition hover:border-cyan-400/50"
        >
          {copied ? (
            <>
              <Check className="size-3 text-emerald-400" /> Copied
            </>
          ) : (
            <>
              <Copy className="size-3" /> Copy
            </>
          )}
        </button>
      </div>
      <pre className="mt-2 overflow-x-auto font-mono text-xs text-slate-100 sm:text-sm">
        <code>{command}</code>
      </pre>
      {note && <p className="mt-1.5 text-[0.72rem] text-muted-foreground">{note}</p>}
    </div>
  );
}

function OllamaGuidePage() {
  return (
    <div className="min-h-dvh bg-[#060911] text-foreground">
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        {/* Top bar */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:border-white/25 hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            Back to Home
          </Link>
          <div className="flex items-center gap-2">
            <Link
              to="/app"
              search={{ openSettings: "providers" }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-3.5 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-400/20"
            >
              <Settings className="size-3.5" />
              Open AI Settings
            </Link>
            <Link
              to="/app"
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground transition hover:bg-primary/90"
            >
              Launch Console
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>

        {/* Hero */}
        <header className="rounded-2xl border border-cyan-400/30 bg-gradient-to-br from-cyan-500/10 via-slate-900/70 to-indigo-500/10 p-6 sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/40 bg-emerald-400/10 px-3 py-1 font-mono text-[0.65rem] tracking-widest text-emerald-300 uppercase">
            <Cpu className="size-3.5" />
            Default Engine · Zero API Credits
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
            Integrate Ollama Local AI with J.A.R.V.I.S.
          </h1>
          <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-slate-300">
            Run J.A.R.V.I.S. everyday chat and{" "}
            <strong className="text-cyan-300">J.A.R.V.I.S. Live</strong> completely locally on
            Windows using Ollama (<code className="font-mono text-white">llama3.2:1b</code> at{" "}
            <code className="font-mono text-white">http://localhost:11434</code>) with zero external
            API credits.
          </p>
        </header>

        {/* Steps */}
        <main className="mt-8 space-y-6">
          {/* Step 1: Download */}
          <section className="rounded-2xl border border-white/10 bg-white/[0.025] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="grid size-9 place-items-center rounded-xl border border-cyan-400/40 bg-cyan-400/15 font-mono text-sm font-bold text-cyan-300">
                  1
                </span>
                <div>
                  <h2 className="font-display text-lg font-semibold text-white">
                    Download &amp; Install Ollama on Windows
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Free local LLM runtime that runs in your Windows system tray.
                  </p>
                </div>
              </div>
              <a
                href="https://ollama.com/download"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-cyan-300"
              >
                <Download className="size-3.5" />
                Download Ollama for Windows
                <ExternalLink className="size-3.5" />
              </a>
            </div>
            <ul className="mt-4 space-y-2 text-xs leading-relaxed text-slate-300 sm:text-sm">
              <li>
                • Download and run <code className="font-mono text-white">OllamaSetup.exe</code>{" "}
                from ollama.com.
              </li>
              <li>
                • After installation completes, Ollama starts automatically in your Windows system
                tray on port <code className="font-mono text-white">11434</code>.
              </li>
            </ul>
          </section>

          {/* Step 2: Terminal Commands */}
          <section className="rounded-2xl border border-white/10 bg-white/[0.025] p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <span className="grid size-9 place-items-center rounded-xl border border-cyan-400/40 bg-cyan-400/15 font-mono text-sm font-bold text-cyan-300">
                2
              </span>
              <div>
                <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-white">
                  <Terminal className="size-4 text-cyan-300" />
                  Run Terminal Commands
                </h2>
                <p className="text-xs text-muted-foreground">
                  Open PowerShell or Command Prompt and pull the default J.A.R.V.I.S. model.
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              <CommandBlock
                label="Step 2A · Download the default model (Required)"
                command="ollama pull llama3.2:1b"
                note="Downloads the fast, lightweight Llama 3.2 1B model (~1.3 GB) used by J.A.R.V.I.S. by default."
              />
              <CommandBlock
                label="Step 2B · Start the local API server (if not running in tray)"
                command="ollama serve"
                note="Starts the Ollama local API at http://localhost:11434. Skip if Ollama is already running in the tray."
              />
              <CommandBlock
                label="Step 2C · Verify installed models"
                command="ollama list"
                note="Confirm that llama3.2:1b appears in your installed models list."
              />
            </div>
          </section>

          {/* Step 3: Integrate with Jarvis */}
          <section className="rounded-2xl border border-white/10 bg-white/[0.025] p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <span className="grid size-9 place-items-center rounded-xl border border-cyan-400/40 bg-cyan-400/15 font-mono text-sm font-bold text-cyan-300">
                3
              </span>
              <div>
                <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-white">
                  <Sparkles className="size-4 text-cyan-300" />
                  Connect &amp; Use Inside J.A.R.V.I.S. Desktop
                </h2>
                <p className="text-xs text-muted-foreground">
                  J.A.R.V.I.S. Desktop automatically defaults to Local AI (Ollama).
                </p>
              </div>
            </div>

            <ol className="mt-4 space-y-2.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
              <li>
                <strong className="text-white">1.</strong> Launch the{" "}
                <strong className="text-white">J.A.R.V.I.S. Desktop</strong> app on Windows.
              </li>
              <li>
                <strong className="text-white">2.</strong> Open{" "}
                <strong className="text-white">Settings → AI &amp; Keys</strong> and confirm{" "}
                <strong className="text-cyan-300">Primary AI Mode</strong> is set to{" "}
                <strong className="text-white">Local AI (Ollama)</strong>.
              </li>
              <li>
                <strong className="text-white">3.</strong> Verify{" "}
                <code className="font-mono text-white">Ollama API URL</code> is{" "}
                <code className="font-mono text-white">http://localhost:11434</code> and{" "}
                <code className="font-mono text-white">Local Model</code> is{" "}
                <code className="font-mono text-white">llama3.2:1b</code>, then click{" "}
                <strong className="text-white">Re-check</strong> until you see{" "}
                <span className="text-emerald-300 font-medium">Ollama Ready · llama3.2:1b</span>.
              </li>
              <li>
                <strong className="text-white">4.</strong> Chat normally or click{" "}
                <span className="inline-flex items-center gap-1 text-cyan-300">
                  <Radio className="size-3.5" /> Live
                </span>{" "}
                — all everyday conversations run locally with zero external API credits!
              </li>
            </ol>
          </section>

          {/* Optional Cloud API Keys Aside */}
          <aside className="rounded-2xl border border-white/10 bg-white/[0.015] p-5">
            <div className="flex items-start gap-3">
              <KeyRound className="mt-0.5 size-4 shrink-0 text-amber-300" />
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Optional: Cloud API Keys (Only for Deep Research)
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  You do <strong className="text-foreground">not</strong> need an API key for
                  everyday chat or Live Mode. Cloud keys (such as{" "}
                  <strong className="text-foreground">Google Gemini</strong>) are only used when you
                  ask for <strong className="text-foreground">Deep Research / Web Grounding</strong>{" "}
                  or switch Primary AI Mode to Cloud AI.
                </p>
              </div>
            </div>
          </aside>
        </main>
      </div>
    </div>
  );
}
