import { useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  MessagesSquare,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { Message } from "./ChatPanel";
import type { ChatThread } from "@/hooks/useThreads";

type Props = {
  messages: Message[];
  onDeleteDay: (dayKey: string) => void;
  threads?: ChatThread[] | undefined;
  activeThreadId?: string | undefined;
  onSelectThread?: ((id: string) => void) | undefined;
  onCreateThread?: (() => void) | undefined;
  onRenameThread?: ((id: string, title: string) => void) | undefined;
  onDeleteThread?: ((id: string) => void) | undefined;
  onExportThread?: ((id: string, format: "md" | "json") => void) | undefined;
};

type Group = { key: string; label: string; at: number; items: Message[] };

function labelFor(at: number) {
  const d = new Date(at);
  const days = Math.floor((Date.now() - at) / 86400000);
  const today = new Date().toDateString() === d.toDateString();
  if (today) return "Today";
  if (days <= 1) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "short", day: "2-digit", month: "short" });
}

function formatUpdated(at: number) {
  const d = new Date(at);
  const today = new Date().toDateString() === d.toDateString();
  return today
    ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString(undefined, { day: "2-digit", month: "short" });
}

/** Browse named conversation threads (search, rename, export .md/.json) or day-grouped timeline. */
export function HistoryBrowser({
  messages,
  onDeleteDay,
  threads,
  activeThreadId,
  onSelectThread,
  onCreateThread,
  onRenameThread,
  onDeleteThread,
  onExportThread,
}: Props) {
  const hasThreads = Boolean(threads && threads.length > 0);
  const [mode, setMode] = useState<"threads" | "timeline">(hasThreads ? "threads" : "timeline");
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const filteredThreads = useMemo(() => {
    if (!threads) return [];
    const q = query.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.messages.some((m) => m.content.toLowerCase().includes(q)),
    );
  }, [threads, query]);

  const groups = useMemo<Group[]>(() => {
    const q = query.trim().toLowerCase();
    const map = new Map<string, Group>();
    for (const m of messages) {
      if (q && !m.content.toLowerCase().includes(q)) continue;
      const at = m.at ?? Date.now();
      const key = new Date(at).toDateString();
      const existing = map.get(key);
      if (existing) {
        existing.items.push(m);
        existing.at = Math.max(existing.at, at);
      } else {
        map.set(key, { key, label: labelFor(at), at, items: [m] });
      }
    }
    return [...map.values()].sort((a, b) => b.at - a.at);
  }, [messages, query]);

  const startRename = (t: ChatThread) => {
    setEditingId(t.id);
    setDraftTitle(t.title);
  };

  const commitRename = (id: string) => {
    if (draftTitle.trim()) onRenameThread?.(id, draftTitle.trim());
    setEditingId(null);
  };

  return (
    <div className="space-y-3">
      {/* Search + Mode Switcher + New Chat */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-40 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={mode === "threads" ? "Search threads & messages…" : "Filter messages…"}
            aria-label="Search conversation history"
            className="h-8 w-full rounded-xl border border-input bg-white/[0.04] pr-3 pl-8 text-xs text-foreground outline-none placeholder:text-muted-foreground focus:border-white/30"
          />
        </div>

        {hasThreads && (
          <div className="inline-flex rounded-lg border border-border bg-black/30 p-0.5">
            <button
              type="button"
              onClick={() => setMode("threads")}
              className={`rounded-md px-2.5 py-1 text-[0.68rem] font-medium transition ${
                mode === "threads" ? "bg-white/[0.1] text-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Threads
            </button>
            <button
              type="button"
              onClick={() => setMode("timeline")}
              className={`rounded-md px-2.5 py-1 text-[0.68rem] font-medium transition ${
                mode === "timeline" ? "bg-white/[0.1] text-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              By Day
            </button>
          </div>
        )}

        {onCreateThread && (
          <button
            type="button"
            onClick={onCreateThread}
            className="flex h-8 items-center gap-1 rounded-xl border border-white/15 bg-white/[0.05] px-3 text-xs font-medium text-foreground transition hover:border-white/30 hover:bg-white/[0.09]"
          >
            <Plus className="size-3.5 text-[color:var(--neon)]" /> New Chat
          </button>
        )}
      </div>

      {/* Named Threads List */}
      {mode === "threads" && hasThreads && (
        <div className="space-y-2">
          {filteredThreads.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">No matching threads.</p>
          ) : (
            filteredThreads.map((t) => {
              const isActive = t.id === activeThreadId;
              const isEditing = editingId === t.id;
              return (
                <div
                  key={t.id}
                  className={`group rounded-2xl border p-3 transition ${
                    isActive
                      ? "border-[color:var(--neon)]/45 bg-white/[0.055]"
                      : "border-border bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.04]"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {isEditing ? (
                      <form
                        className="flex min-w-0 flex-1 items-center gap-1.5"
                        onSubmit={(e) => {
                          e.preventDefault();
                          commitRename(t.id);
                        }}
                      >
                        <input
                          autoFocus
                          value={draftTitle}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          className="h-7 min-w-0 flex-1 rounded-lg border border-white/25 bg-black/40 px-2 text-xs text-foreground outline-none"
                        />
                        <button
                          type="submit"
                          aria-label="Save thread title"
                          className="grid size-7 place-items-center rounded-lg border border-border text-[color:var(--success)] hover:bg-white/[0.08]"
                        >
                          <Check className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label="Cancel rename"
                          className="grid size-7 place-items-center rounded-lg border border-border text-muted-foreground hover:bg-white/[0.08]"
                        >
                          <X className="size-3.5" />
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectThread?.(t.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-2">
                          <span className="truncate text-xs font-medium text-foreground">
                            {t.title}
                          </span>
                          {isActive && (
                            <span className="shrink-0 rounded-full border border-[color:var(--neon)]/40 bg-[color:var(--neon)]/10 px-2 py-0.5 font-mono text-[0.58rem] text-[color:var(--neon)]">
                              Active
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 flex items-center gap-2 font-mono text-[0.65rem] text-muted-foreground">
                          <span>{t.messages.length} msgs</span>
                          <span>·</span>
                          <span>{formatUpdated(t.updatedAt)}</span>
                        </p>
                      </button>
                    )}

                    {!isEditing && (
                      <div className="flex shrink-0 items-center gap-1">
                        {onRenameThread && (
                          <button
                            type="button"
                            onClick={() => startRename(t)}
                            title="Rename thread"
                            aria-label={`Rename ${t.title}`}
                            className="grid size-7 place-items-center rounded-lg border border-border text-muted-foreground transition hover:border-white/25 hover:text-foreground"
                          >
                            <Pencil className="size-3" />
                          </button>
                        )}
                        {onExportThread && (
                          <>
                            <button
                              type="button"
                              onClick={() => onExportThread(t.id, "md")}
                              title="Export as Markdown (.md)"
                              aria-label={`Export ${t.title} as Markdown`}
                              className="flex h-7 items-center gap-1 rounded-lg border border-border px-2 font-mono text-[0.62rem] text-muted-foreground transition hover:border-white/25 hover:text-foreground"
                            >
                              <Download className="size-3" />
                              .md
                            </button>
                            <button
                              type="button"
                              onClick={() => onExportThread(t.id, "json")}
                              title="Export as JSON (.json)"
                              aria-label={`Export ${t.title} as JSON`}
                              className="flex h-7 items-center gap-1 rounded-lg border border-border px-2 font-mono text-[0.62rem] text-muted-foreground transition hover:border-white/25 hover:text-foreground"
                            >
                              .json
                            </button>
                          </>
                        )}
                        {onDeleteThread && (
                          <button
                            type="button"
                            onClick={() => onDeleteThread(t.id)}
                            title="Delete thread"
                            aria-label={`Delete ${t.title}`}
                            className="grid size-7 place-items-center rounded-lg border border-border text-muted-foreground transition hover:border-destructive/50 hover:text-destructive"
                          >
                            <Trash2 className="size-3" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Day-grouped Timeline */}
      {mode === "timeline" && (
        <div className="space-y-3">
          {groups.length === 0 ? (
            <p className="py-10 text-center text-xs text-muted-foreground">
              No archived sessions yet
            </p>
          ) : (
            groups.map((g) => {
              const open = !collapsed[g.key];
              return (
                <section key={g.key} className="rounded-2xl border border-border bg-white/[0.02]">
                  <div className="flex items-center gap-2 px-3 py-2">
                    <button
                      type="button"
                      onClick={() => setCollapsed((c) => ({ ...c, [g.key]: open }))}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      aria-expanded={open}
                    >
                      {open ? (
                        <ChevronDown className="size-3.5 shrink-0 text-[color:var(--neon)]" />
                      ) : (
                        <ChevronRight className="size-3.5 shrink-0 text-[color:var(--neon)]" />
                      )}
                      <span className="truncate text-xs font-medium text-foreground">{g.label}</span>
                      <span className="flex shrink-0 items-center gap-1 font-mono text-[0.65rem] text-muted-foreground">
                        <MessagesSquare className="size-3" /> {g.items.length}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteDay(g.key)}
                      title={`Delete ${g.label} session`}
                      aria-label={`Delete ${g.label} session`}
                      className="grid size-6 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground transition hover:border-destructive/50 hover:text-destructive"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                  {open && (
                    <div className="space-y-2 border-t border-border px-3 py-3">
                      {g.items.map((m) => (
                        <div key={m.id} className="flex flex-col gap-1">
                          <span className="font-mono text-[0.62rem] text-muted-foreground">
                            {m.role === "user" ? "You" : "Jarvis"} ·{" "}
                            {m.at ? new Date(m.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""}
                          </span>
                          <p
                            className={`rounded-xl border px-3 py-2 text-xs whitespace-pre-wrap ${
                              m.role === "user"
                                ? "border-white/15 bg-white/[0.08]"
                                : "border-border bg-white/[0.03]"
                            }`}
                          >
                            {m.content}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
