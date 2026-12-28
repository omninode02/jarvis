import { memo, useCallback, useEffect, useRef, useState } from "react";
import {
  Mic,
  MicOff,
  Send,
  Loader2,
  Trash2,
  Minus,
  Plus,
  Maximize2,
  GripHorizontal,
  History,
  MessageSquare,
  ImagePlus,
  X,
  Volume2,
  Square,
  Copy,
  Check,
  RotateCcw,
  SquarePen,
  Download,
  Minimize2,
  ChevronUp,
  Globe,
  Sparkles,
  Radio,
} from "lucide-react";
import { HistoryBrowser } from "./HistoryBrowser";
import { MarkdownContent, type CVerifyInfo } from "./MarkdownContent";
import type { ChatThread } from "@/hooks/useThreads";
import { PERSONA_PRESETS } from "@/hooks/useSettings";

export type MessageSource = { title: string; url: string };

export type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  at?: number;
  /** Data URL of an attached image (vision input). */
  image?: string;
  /** Optional web grounding sources attached to an assistant reply. */
  sources?: MessageSource[];
  /** Optional server-side compiler verification metadata (e.g. CoderX C11 gcc check). */
  verified?: CVerifyInfo | undefined;
};

type Props = {
  messages: Message[];
  input: string;
  setInput: (v: string) => void;
  onSend: () => void;
  onMic: () => void;
  onOpenLive?: () => void;
  pushToTalk?: boolean;
  onMicDown?: () => void;
  onMicUp?: () => void;
  listening: boolean;
  busy: boolean;
  onClearHistory: () => void;
  onDeleteDay: (dayKey: string) => void;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  /** Pending image attachment (data URL) shown above the composer. */
  attachment?: { dataUrl: string; name: string } | null;
  onAttach?: (file: File | null) => void;
  /** Read a message aloud / stop reading. */
  onSpeak?: (message: Message) => void;
  onStopSpeak?: () => void;
  speaking?: boolean;
  /** Re-run the last prompt to regenerate the latest assistant reply. */
  onRegenerate?: () => void;
  threads?: ChatThread[];
  activeThreadId?: string;
  activeThreadTitle?: string;
  onSelectThread?: (id: string) => void;
  onCreateThread?: () => void;
  onRenameThread?: (id: string, title: string) => void;
  onDeleteThread?: (id: string) => void;
  onExportThread?: (id: string, format: "md" | "json") => void;
  minimized?: boolean;
  onMinimizedChange?: (v: boolean) => void;
  webSearch?: boolean;
  onToggleWebSearch?: () => void;
  personaPreset?: string;
  onChangePersonaPreset?: (presetId: string) => void;
};

const SIZE_KEY = "rakz.assistant.chatSize.v2";
const DEFAULT_SIZE = { w: 460, h: 680 };
const LIMITS = { minW: 340, maxW: 1800, minH: 260, maxH: 1000 };

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

type MessageItemProps = {
  m: Message;
  isLastAssistant: boolean;
  busy: boolean;
  speaking: boolean;
  copied: boolean;
  onCopy: (m: Message) => void;
  onSpeak?: ((m: Message) => void) | undefined;
  onStopSpeak?: (() => void) | undefined;
  onRegenerate?: (() => void) | undefined;
};

const MessageItem = memo(function MessageItem({
  m,
  isLastAssistant,
  busy,
  speaking,
  copied,
  onCopy,
  onSpeak,
  onStopSpeak,
  onRegenerate,
}: MessageItemProps) {
  return (
    <div
      className={m.role === "user" ? "flex flex-col items-end" : "flex flex-col items-start"}
      style={{ animation: "rise-in 220ms ease-out" }}
    >
      <div className="mb-1 flex items-center gap-2 px-1 text-[0.65rem] font-medium text-muted-foreground">
        {m.role === "assistant" && (
          <span className="grid size-4 place-items-center rounded-full border border-white/15 bg-white/[0.06] font-mono text-[0.55rem] text-[color:var(--neon)]">
            J
          </span>
        )}
        <span>{m.role === "user" ? "You" : "Jarvis"}</span>
      </div>
      <div
        className={`max-w-[88%] rounded-2xl border px-4 py-2.5 text-sm leading-relaxed ${
          m.role === "user"
            ? "rounded-tr-sm border-white/15 bg-white/[0.09] text-foreground shadow-sm whitespace-pre-wrap"
            : "rounded-tl-sm border-border bg-white/[0.035] text-foreground/95"
        }`}
      >
        {m.image && (
          <img
            src={m.image}
            alt="Attached image"
            className="mb-2.5 max-h-52 rounded-xl border border-white/10 object-contain"
          />
        )}
        {m.role === "assistant" ? (
          <MarkdownContent content={m.content} verified={m.verified} />
        ) : (
          m.content
        )}
        {m.sources && m.sources.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-white/10 pt-2">
            {m.sources.map((src, sIdx) => (
              <a
                key={`${src.url}-${sIdx}`}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex max-w-52 items-center gap-1 truncate rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-0.5 text-[0.65rem] text-muted-foreground transition hover:border-white/30 hover:text-foreground"
              >
                <span className="font-mono text-[0.6rem] text-[color:var(--neon)]">
                  [{sIdx + 1}]
                </span>
                <span className="truncate">{src.title}</span>
              </a>
            ))}
          </div>
        )}
      </div>
      {m.content.trim() && (
        <div className="mt-1.5 flex items-center gap-1 px-1">
          {onSpeak && (
            <button
              type="button"
              onClick={() => (speaking ? onStopSpeak?.() : onSpeak(m))}
              title={speaking ? "Stop reading" : "Read this message aloud"}
              aria-label={speaking ? "Stop reading aloud" : "Read this message aloud"}
              className="flex items-center gap-1 rounded-full border border-transparent px-2 py-0.5 text-[0.65rem] font-medium text-muted-foreground transition hover:border-border hover:bg-white/[0.04] hover:text-foreground"
            >
              {speaking ? <Square className="size-2.5" /> : <Volume2 className="size-3" />}
              {speaking ? "Stop" : "Read"}
            </button>
          )}
          <button
            type="button"
            onClick={() => onCopy(m)}
            title="Copy message"
            aria-label="Copy message"
            className="flex items-center gap-1 rounded-full border border-transparent px-2 py-0.5 text-[0.65rem] font-medium text-muted-foreground transition hover:border-border hover:bg-white/[0.04] hover:text-foreground"
          >
            {copied ? (
              <Check className="size-3 text-[color:var(--success)]" />
            ) : (
              <Copy className="size-3" />
            )}
            {copied ? "Copied" : "Copy"}
          </button>
          {isLastAssistant && onRegenerate && !busy && (
            <button
              type="button"
              onClick={onRegenerate}
              title="Regenerate response"
              aria-label="Regenerate response"
              className="flex items-center gap-1 rounded-full border border-transparent px-2 py-0.5 text-[0.65rem] font-medium text-muted-foreground transition hover:border-border hover:bg-white/[0.04] hover:text-foreground"
            >
              <RotateCcw className="size-3" />
              Retry
            </button>
          )}
        </div>
      )}
    </div>
  );
});

export function ChatPanel({
  messages,
  input,
  setInput,
  onSend,
  onMic,
  onOpenLive,
  pushToTalk = false,
  onMicDown,
  onMicUp,
  listening,
  busy,
  onClearHistory,
  onDeleteDay,
  inputRef,
  attachment = null,
  onAttach,
  onSpeak,
  onStopSpeak,
  speaking = false,
  onRegenerate,
  threads,
  activeThreadId,
  activeThreadTitle,
  onSelectThread,
  onCreateThread,
  onRenameThread,
  onDeleteThread,
  onExportThread,
  minimized = false,
  onMinimizedChange,
  webSearch = false,
  onToggleWebSearch,
  personaPreset = "concise",
  onChangePersonaPreset,
}: Props) {
  const fileRef = useRef<HTMLInputElement>(null);

  const endRef = useRef<HTMLDivElement>(null);
  const scrollBoxRef = useRef<HTMLDivElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [avail, setAvail] = useState<{ w: number; h: number } | null>(null);
  const [view, setView] = useState<"live" | "history">("live");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyMessage = useCallback((m: Message) => {
    void navigator.clipboard
      .writeText(m.content)
      .then(() => {
        setCopiedId(m.id);
        setTimeout(() => setCopiedId((id) => (id === m.id ? null : id)), 1500);
      })
      .catch(() => {
        /* ignore clipboard rejection */
      });
  }, []);

  // Measure the column the panel lives in so the panel fills available space
  // by default and size controls work against real viewport bounds.
  useEffect(() => {
    const el = shellRef.current;
    if (!el) return;
    const read = () => {
      if (el.clientWidth || el.clientHeight) {
        setAvail({ w: el.clientWidth || DEFAULT_SIZE.w, h: el.clientHeight || DEFAULT_SIZE.h });
      }
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const maxW = Math.min(LIMITS.maxW, avail?.w ?? LIMITS.maxW);
  const currentH = size ? size.h : Math.max(LIMITS.minH, avail?.h ?? DEFAULT_SIZE.h);
  const appliedW = size ? clamp(size.w, LIMITS.minW, Math.max(LIMITS.minW, maxW)) : maxW;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SIZE_KEY);
      if (raw) {
        const s = JSON.parse(raw) as { w?: number; h?: number } | null;
        if (s && typeof s.w === "number" && typeof s.h === "number") {
          setSize({
            w: clamp(s.w, LIMITS.minW, LIMITS.maxW),
            h: clamp(s.h, LIMITS.minH, LIMITS.maxH),
          });
        }
      }
    } catch {
      /* ignore */
    }
  }, []);

  const commit = useCallback((next: { w: number; h: number } | null) => {
    setSize(next);
    try {
      if (next) localStorage.setItem(SIZE_KEY, JSON.stringify(next));
      else localStorage.removeItem(SIZE_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  const nudge = useCallback(
    (dw: number, dh: number) =>
      commit({
        w: clamp(appliedW + dw, LIMITS.minW, Math.max(LIMITS.minW, maxW)),
        h: clamp(currentH + dh, LIMITS.minH, LIMITS.maxH),
      }),
    [commit, appliedW, maxW, currentH],
  );

  const startDrag = useCallback(
    (e: React.PointerEvent, mode: "both" | "vertical") => {
      e.preventDefault();
      const startX = e.clientX;
      const startY = e.clientY;
      const start = { w: appliedW, h: currentH };
      const next = (ev: PointerEvent) => ({
        w:
          mode === "both"
            ? clamp(start.w + (ev.clientX - startX) * 2, LIMITS.minW, Math.max(LIMITS.minW, maxW))
            : start.w,
        h: clamp(start.h + (ev.clientY - startY), LIMITS.minH, LIMITS.maxH),
      });
      const move = (ev: PointerEvent) => setSize(next(ev));
      const up = (ev: PointerEvent) => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        commit(next(ev));
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
    },
    [commit, appliedW, maxW, currentH],
  );

  useEffect(() => {
    if (view !== "live") return;
    const box = scrollBoxRef.current;
    if (box) {
      box.scrollTop = box.scrollHeight;
    }
  }, [messages, busy, view]);

  // Auto-grow the composer: one quiet line at rest, up to ~6 lines while typing,
  // so long drafts stay readable without scrolling inside the bar.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    if (!input) {
      el.style.height = "24px";
      return;
    }
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [input, inputRef]);

  const atMaxW = appliedW >= maxW - 1;
  const atMaxH = currentH >= LIMITS.maxH;
  const atMinW = appliedW <= LIMITS.minW;
  const atMinH = currentH <= LIMITS.minH;

  if (minimized) {
    return (
      <div ref={shellRef} className="mt-auto flex w-full flex-col items-end">
        <div className="panel w-full p-2.5">
          <div className="mb-2 flex items-center justify-between gap-2 px-1">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={`size-2 shrink-0 rounded-full ${
                  busy
                    ? "animate-pulse bg-[color:var(--neon)]"
                    : listening
                      ? "animate-pulse bg-[color:var(--signal)]"
                      : "bg-[color:var(--neon)]/70"
                }`}
              />
              <span className="truncate text-xs font-medium text-foreground">
                {activeThreadTitle || "Command & Chat"}
              </span>
              <span className="shrink-0 font-mono text-[0.62rem] text-muted-foreground">
                ({messages.length})
              </span>
            </div>
            {onMinimizedChange && (
              <button
                type="button"
                onClick={() => onMinimizedChange(false)}
                title="Expand chat box"
                aria-label="Expand chat box"
                className="flex items-center gap-1 rounded-lg border border-border bg-white/[0.04] px-2 py-1 text-[0.68rem] font-medium text-foreground transition hover:border-white/25 hover:bg-white/[0.08]"
              >
                <ChevronUp className="size-3.5 text-[color:var(--neon)]" />
                <span>Open</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] p-1 transition focus-within:border-white/25">
            <button
              type="button"
              onClick={pushToTalk ? undefined : onMic}
              onPointerDown={pushToTalk ? () => onMicDown?.() : undefined}
              onPointerUp={pushToTalk ? () => onMicUp?.() : undefined}
              onPointerLeave={pushToTalk && listening ? () => onMicUp?.() : undefined}
              title={pushToTalk ? "Hold to talk (or hold Space)" : "Toggle listening"}
              aria-label={pushToTalk ? "Hold to talk" : "Toggle microphone"}
              className={`grid size-8 shrink-0 place-items-center rounded-lg transition ${
                listening
                  ? "bg-[color:var(--neon)]/20 text-[color:var(--neon)] ring-1 ring-[color:var(--neon)]/50"
                  : "text-muted-foreground hover:bg-white/[0.07] hover:text-foreground"
              }`}
            >
              {listening ? <Mic className="size-3.5" /> : <MicOff className="size-3.5" />}
            </button>
            {onToggleWebSearch && (
              <button
                type="button"
                onClick={onToggleWebSearch}
                title={webSearch ? "Web search grounding ON" : "Web search grounding OFF"}
                aria-label="Toggle web search grounding"
                aria-pressed={webSearch}
                className={`grid size-8 shrink-0 place-items-center rounded-lg transition ${
                  webSearch
                    ? "bg-[color:var(--neon)]/20 text-[color:var(--neon)] ring-1 ring-[color:var(--neon)]/50"
                    : "text-muted-foreground hover:bg-white/[0.07] hover:text-foreground"
                }`}
              >
                <Globe className="size-3.5" />
              </button>
            )}
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (!busy && (input.trim() || attachment)) {
                    onSend();
                    onMinimizedChange?.(false);
                  }
                }
              }}
              placeholder="Ask Jarvis or run a command…"
              aria-label="Quick command input"
              className="h-8 min-w-0 flex-1 bg-transparent px-2 text-xs text-foreground outline-none placeholder:text-muted-foreground"
            />
            <button
              type="button"
              onClick={() => {
                onSend();
                onMinimizedChange?.(false);
              }}
              disabled={busy || (!input.trim() && !attachment)}
              aria-label="Send"
              className="grid size-8 shrink-0 place-items-center rounded-lg bg-foreground text-background transition hover:opacity-90 disabled:bg-white/[0.08] disabled:text-muted-foreground disabled:opacity-50"
            >
              {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div ref={shellRef} className="flex w-full min-h-0 flex-1 flex-col items-center">
      <div
        className="panel @container flex flex-col overflow-hidden"
        style={
          size
            ? {
                width: appliedW,
                maxWidth: "100%",
                height: size.h,
                minHeight: Math.min(size.h, LIMITS.minH),
              }
            : { width: "100%", height: "100%", minHeight: LIMITS.minH }
        }
      >
        {/* Minimalist glass header bar */}
        <div className="flex items-center justify-between gap-2 border-b border-border bg-white/[0.02] px-3 py-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <div className="inline-flex shrink-0 rounded-lg border border-border bg-black/30 p-0.5">
              <button
                type="button"
                onClick={() => setView("live")}
                className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-[0.7rem] font-medium transition ${
                  view === "live"
                    ? "bg-white/[0.1] text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <MessageSquare className="size-3" />
                Live
              </button>
              <button
                type="button"
                onClick={() => setView("history")}
                className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-[0.7rem] font-medium transition ${
                  view === "history"
                    ? "bg-white/[0.1] text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <History className="size-3" />
                {threads ? `Threads (${threads.length})` : "History"}
              </button>
            </div>
            {onCreateThread && (
              <button
                type="button"
                onClick={() => {
                  onCreateThread();
                  setView("live");
                }}
                title="Start a new chat thread"
                aria-label="New chat thread"
                className="flex shrink-0 items-center gap-1 rounded-lg border border-border bg-white/[0.04] px-2 py-1 text-[0.7rem] font-medium text-foreground transition hover:border-white/25 hover:bg-white/[0.08]"
              >
                <SquarePen className="size-3 text-[color:var(--neon)]" />
                <span className="hidden @[380px]:inline">New</span>
              </button>
            )}
            <span className="hidden truncate text-[0.7rem] text-muted-foreground @[560px]:inline">
              {activeThreadTitle ?? `${messages.length} entries`} ·{" "}
              <span className="font-mono text-[0.62rem]">
                {pushToTalk ? "Push-to-talk" : "Continuous"}
              </span>
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {onExportThread && activeThreadId && messages.length > 0 && (
              <div className="hidden items-center gap-0.5 rounded-lg border border-border bg-white/[0.03] p-0.5 @[440px]:flex">
                <button
                  type="button"
                  onClick={() => onExportThread(activeThreadId, "md")}
                  title="Export active thread as Markdown"
                  aria-label="Export active thread as Markdown"
                  className="flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[0.62rem] text-muted-foreground transition hover:bg-white/[0.08] hover:text-foreground"
                >
                  <Download className="size-3" /> .md
                </button>
                <button
                  type="button"
                  onClick={() => onExportThread(activeThreadId, "json")}
                  title="Export active thread as JSON"
                  aria-label="Export active thread as JSON"
                  className="rounded-md px-1.5 py-0.5 font-mono text-[0.62rem] text-muted-foreground transition hover:bg-white/[0.08] hover:text-foreground"
                >
                  .json
                </button>
              </div>
            )}
            <div className="hidden items-center gap-0.5 rounded-lg border border-border bg-black/25 p-0.5 @[620px]:flex">
              <button
                type="button"
                onClick={() => nudge(-80, -60)}
                disabled={atMinW && atMinH}
                title="Shrink conversation panel"
                aria-label="Shrink conversation panel"
                className="grid size-6 place-items-center rounded-md text-muted-foreground transition hover:bg-white/[0.08] hover:text-foreground disabled:opacity-30"
              >
                <Minus className="size-3" />
              </button>
              <span className="px-1 font-mono text-[0.6rem] text-muted-foreground tabular-nums">
                {Math.round(appliedW)}×{Math.round(currentH)}
              </span>
              <button
                type="button"
                onClick={() => nudge(80, 60)}
                disabled={atMaxW && atMaxH}
                title="Grow conversation panel"
                aria-label="Grow conversation panel"
                className="grid size-6 place-items-center rounded-md text-muted-foreground transition hover:bg-white/[0.08] hover:text-foreground disabled:opacity-30"
              >
                <Plus className="size-3" />
              </button>
              <button
                type="button"
                onClick={() => commit(size ? null : { w: maxW, h: LIMITS.maxH })}
                title={size ? "Fill available space" : "Maximise conversation panel"}
                aria-label={size ? "Fill available space" : "Maximise conversation panel"}
                className="grid size-6 place-items-center rounded-md text-muted-foreground transition hover:bg-white/[0.08] hover:text-foreground"
              >
                <Maximize2 className="size-3" />
              </button>
            </div>
            <button
              type="button"
              onClick={onClearHistory}
              disabled={messages.length === 0}
              title="Clear conversation history"
              aria-label="Clear conversation history"
              className="flex items-center gap-1.5 rounded-lg border border-border bg-white/[0.03] px-2.5 py-1 text-[0.7rem] font-medium text-muted-foreground transition hover:border-destructive/50 hover:text-destructive disabled:opacity-35"
            >
              <Trash2 className="size-3" />
              <span className="hidden @[380px]:inline">Clear</span>
            </button>
            {onMinimizedChange && (
              <button
                type="button"
                onClick={() => onMinimizedChange(true)}
                title="Minimize chat box"
                aria-label="Minimize chat box"
                className="grid size-7 place-items-center rounded-lg border border-border bg-white/[0.03] text-muted-foreground transition hover:border-white/25 hover:text-foreground"
              >
                <Minimize2 className="size-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Message stream */}
        <div
          ref={scrollBoxRef}
          className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:px-5"
          style={{ scrollbarGutter: "stable" }}
        >
          {view === "history" && (
            <HistoryBrowser
              messages={messages}
              onDeleteDay={onDeleteDay}
              threads={threads}
              activeThreadId={activeThreadId}
              onSelectThread={(id) => {
                onSelectThread?.(id);
                setView("live");
              }}
              onCreateThread={() => {
                onCreateThread?.();
                setView("live");
              }}
              onRenameThread={onRenameThread}
              onDeleteThread={onDeleteThread}
              onExportThread={onExportThread}
            />
          )}
          {view === "live" && messages.length === 0 && (
            <div className="flex h-full min-h-36 flex-col items-center justify-center gap-2 text-center">
              <p className="font-display text-base font-medium tracking-tight text-foreground/90">
                Ready when you are
              </p>
              <p className="text-xs text-muted-foreground">
                Ask anything, paste an image, or press{" "}
                <kbd className="rounded border border-border bg-white/[0.05] px-1.5 py-0.5 font-mono text-[0.65rem] text-foreground/80">
                  Space
                </kbd>{" "}
                to speak
              </p>
            </div>
          )}
          {view === "live" &&
            messages.map((m, idx) => (
              <MessageItem
                key={m.id}
                m={m}
                isLastAssistant={m.role === "assistant" && idx === messages.length - 1}
                busy={busy}
                speaking={speaking}
                copied={copiedId === m.id}
                onCopy={copyMessage}
                onSpeak={onSpeak}
                onStopSpeak={onStopSpeak}
                onRegenerate={onRegenerate}
              />
            ))}

          {view === "live" && busy && (
            <div className="flex items-center gap-2 px-1 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin text-[color:var(--neon)]" />
              <span>Thinking…</span>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Composer dock */}
        <div className="border-t border-border bg-white/[0.015] p-3 pb-2">
          {attachment && (
            <div className="mb-2 flex items-center gap-2.5 rounded-xl border border-border bg-white/[0.04] px-3 py-2">
              <img
                src={attachment.dataUrl}
                alt={attachment.name}
                className="size-9 rounded-lg border border-white/15 object-cover"
              />
              <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                {attachment.name}
              </span>
              <button
                type="button"
                onClick={() => onAttach?.(null)}
                aria-label="Remove attached image"
                className="grid size-6 place-items-center rounded-full border border-border text-muted-foreground transition hover:border-white/25 hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            </div>
          )}

          <div className="rounded-2xl border border-white/12 bg-white/[0.04] p-2 transition focus-within:border-white/25 focus-within:bg-white/[0.055]">
            <div className="flex items-end gap-1.5">
              <textarea
                ref={inputRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onPaste={(e) => {
                  const file = Array.from(e.clipboardData.files).find((f) =>
                    f.type.startsWith("image/"),
                  );
                  if (file && onAttach) {
                    e.preventDefault();
                    onAttach(file);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    onSend();
                  }
                }}
                placeholder="Ask anything, paste an image, or run a command… (Ctrl+K)"
                className="max-h-[168px] min-h-9 w-full min-w-0 flex-1 resize-none overflow-y-auto bg-transparent px-2 py-1.5 text-base leading-snug text-foreground outline-none placeholder:text-muted-foreground sm:text-sm"
              />

              <button
                type="button"
                onClick={onSend}
                disabled={busy || (!input.trim() && !attachment)}
                aria-label="Send"
                className="grid size-9 shrink-0 place-items-center rounded-xl bg-foreground text-background transition hover:opacity-90 disabled:bg-white/[0.08] disabled:text-muted-foreground disabled:opacity-50"
              >
                <Send className="size-4" />
              </button>
            </div>

            <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-1.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={pushToTalk ? undefined : onMic}
                  onPointerDown={pushToTalk ? () => onMicDown?.() : undefined}
                  onPointerUp={pushToTalk ? () => onMicUp?.() : undefined}
                  onPointerLeave={pushToTalk && listening ? () => onMicUp?.() : undefined}
                  title={pushToTalk ? "Hold to talk (or hold Space)" : "Toggle listening"}
                  aria-label={pushToTalk ? "Hold to talk" : "Toggle microphone"}
                  className={`grid size-8 shrink-0 place-items-center rounded-lg transition ${
                    listening
                      ? "bg-[color:var(--neon)]/20 text-[color:var(--neon)] ring-1 ring-[color:var(--neon)]/50"
                      : "text-muted-foreground hover:bg-white/[0.07] hover:text-foreground"
                  }`}
                >
                  {listening ? <Mic className="size-3.5" /> : <MicOff className="size-3.5" />}
                </button>

                {onOpenLive && (
                  <button
                    type="button"
                    onClick={onOpenLive}
                    title="Jarvis Live — Gemini-style floating voice orb"
                    aria-label="Open Jarvis Live"
                    className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[0.7rem] font-medium text-muted-foreground transition hover:bg-white/[0.07] hover:text-[color:var(--neon)]"
                  >
                    <Radio className="size-3.5 text-[color:var(--neon)]" />
                    <span>Live</span>
                  </button>
                )}

                {onAttach && (
                  <>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0] ?? null;
                        onAttach(file);
                        e.target.value = "";
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      title="Attach an image for Jarvis to analyse"
                      aria-label="Attach an image"
                      className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition hover:bg-white/[0.07] hover:text-foreground"
                    >
                      <ImagePlus className="size-3.5" />
                    </button>
                  </>
                )}

                {onToggleWebSearch && (
                  <button
                    type="button"
                    onClick={onToggleWebSearch}
                    title={
                      webSearch ? "Live web search grounding: ON" : "Live web search grounding: OFF"
                    }
                    aria-label="Toggle live web search grounding"
                    aria-pressed={webSearch}
                    className={`flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-[0.7rem] font-medium transition ${
                      webSearch
                        ? "bg-[color:var(--neon)]/20 text-[color:var(--neon)] ring-1 ring-[color:var(--neon)]/50"
                        : "text-muted-foreground hover:bg-white/[0.07] hover:text-foreground"
                    }`}
                  >
                    <Globe className="size-3.5" />
                    <span>Web</span>
                  </button>
                )}
              </div>

              {onChangePersonaPreset && (
                <label className="flex items-center gap-1 rounded-lg border border-border bg-white/[0.03] px-2 py-1 text-[0.7rem] text-muted-foreground transition hover:border-white/25 hover:text-foreground">
                  <Sparkles className="size-3 shrink-0 text-[color:var(--neon)]" />
                  <select
                    aria-label="Prompt persona mode"
                    value={personaPreset}
                    onChange={(e) => onChangePersonaPreset(e.target.value)}
                    className="cursor-pointer bg-transparent font-medium text-foreground outline-none"
                  >
                    {PERSONA_PRESETS.map((p) => (
                      <option
                        key={p.id}
                        value={p.id}
                        className="bg-popover text-popover-foreground"
                      >
                        {p.short}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          </div>
        </div>

        <div className="relative h-3 shrink-0 select-none">
          <div
            onPointerDown={(e) => startDrag(e, "vertical")}
            title="Drag to resize height"
            aria-label="Drag to resize conversation panel height"
            role="separator"
            className="absolute inset-x-0 bottom-0 grid h-3 cursor-ns-resize place-items-center text-muted-foreground/50 transition hover:text-foreground"
          >
            <GripHorizontal className="size-3" />
          </div>
          <div
            onPointerDown={(e) => startDrag(e, "both")}
            title="Drag to resize width and height"
            aria-label="Drag to resize conversation panel"
            role="separator"
            className="absolute right-0 bottom-0 size-3.5 cursor-nwse-resize rounded-br-xl border-r-2 border-b-2 border-white/20 transition hover:border-white/50"
          />
        </div>
      </div>
    </div>
  );
}
