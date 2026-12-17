import { useCallback, useEffect, useMemo, useState } from "react";
import type { Message } from "@/components/Chat/ChatPanel";

export type ChatThread = {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: Message[];
};

const THREADS_KEY = "rakz.assistant.threads.v1";
const ACTIVE_THREAD_KEY = "rakz.assistant.activeThread.v1";
const LEGACY_HISTORY_KEY = "rakz.assistant.history.v2";
const RETENTION_MS = 3 * 86400000;
const MAX_STORED = 400;
const MAX_THREADS = 40;

export function pruneMessages(list: Message[]): Message[] {
  const cutoff = Date.now() - RETENTION_MS;
  return list.filter((m) => !m.at || m.at >= cutoff).slice(-MAX_STORED);
}

function makeThread(title = "New Chat", messages: Message[] = []): ChatThread {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    title,
    createdAt: now,
    updatedAt: now,
    messages,
  };
}

function deriveTitle(messages: Message[], fallback = "New Chat"): string {
  const firstUser = messages.find((m) => m.role === "user" && m.content.trim());
  if (!firstUser) return fallback;
  const clean = firstUser.content.trim().replace(/\s+/g, " ");
  return clean.length > 44 ? `${clean.slice(0, 44)}…` : clean;
}

function sanitizeFilename(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "jarvis-thread"
  );
}

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function useThreads() {
  const [threads, setThreads] = useState<ChatThread[]>(() => [makeThread()]);
  const [activeId, setActiveId] = useState<string>("");
  const [loaded, setLoaded] = useState(false);

  // Hydrate from localStorage (migrating legacy single-stream history on first load).
  useEffect(() => {
    try {
      const rawThreads = localStorage.getItem(THREADS_KEY);
      const rawActive = localStorage.getItem(ACTIVE_THREAD_KEY);
      if (rawThreads) {
        const parsed = (JSON.parse(rawThreads) as ChatThread[])
          .map((t) => ({ ...t, messages: pruneMessages(t.messages ?? []) }))
          .slice(0, MAX_THREADS);
        if (parsed.length > 0) {
          setThreads(parsed);
          const validActive = parsed.some((t) => t.id === rawActive) ? rawActive! : parsed[0]!.id;
          setActiveId(validActive);
          setLoaded(true);
          return;
        }
      }

      const legacyRaw = localStorage.getItem(LEGACY_HISTORY_KEY);
      const legacyMsgs = legacyRaw ? pruneMessages(JSON.parse(legacyRaw) as Message[]) : [];
      const initial = makeThread(deriveTitle(legacyMsgs, "New Chat"), legacyMsgs);
      setThreads([initial]);
      setActiveId(initial.id);
    } catch {
      const fallback = makeThread();
      setThreads([fallback]);
      setActiveId(fallback.id);
    }
    setLoaded(true);
  }, []);

  // Persist threads + active id + keep legacy key synced with active thread for 3-day recall compatibility.
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(THREADS_KEY, JSON.stringify(threads));
      if (activeId) localStorage.setItem(ACTIVE_THREAD_KEY, activeId);
      const current = threads.find((t) => t.id === activeId) ?? threads[0];
      if (current) {
        localStorage.setItem(LEGACY_HISTORY_KEY, JSON.stringify(pruneMessages(current.messages)));
      }
    } catch {
      /* ignore quota errors */
    }
  }, [threads, activeId, loaded]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeId) ?? threads[0]!,
    [threads, activeId],
  );

  const messages = activeThread?.messages ?? [];

  const setMessages = useCallback(
    (updater: Message[] | ((prev: Message[]) => Message[])) => {
      setThreads((prev) => {
        const targetId = activeId || prev[0]?.id;
        return prev.map((t) => {
          if (t.id !== targetId) return t;
          const nextMsgs = typeof updater === "function" ? updater(t.messages) : updater;
          const nextTitle =
            t.title === "New Chat" && nextMsgs.length > 0
              ? deriveTitle(nextMsgs, t.title)
              : t.title;
          return {
            ...t,
            title: nextTitle,
            updatedAt: Date.now(),
            messages: nextMsgs,
          };
        });
      });
    },
    [activeId],
  );

  const createThread = useCallback(() => {
    // Reuse current thread if it's already an empty "New Chat".
    if (activeThread && activeThread.messages.length === 0 && activeThread.title === "New Chat") {
      setActiveId(activeThread.id);
      return activeThread.id;
    }
    const fresh = makeThread();
    setThreads((prev) => [fresh, ...prev].slice(0, MAX_THREADS));
    setActiveId(fresh.id);
    return fresh.id;
  }, [activeThread]);

  const selectThread = useCallback((id: string) => {
    setActiveId(id);
  }, []);

  const renameThread = useCallback((id: string, title: string) => {
    const clean = title.trim();
    if (!clean) return;
    setThreads((prev) => prev.map((t) => (t.id === id ? { ...t, title: clean } : t)));
  }, []);

  const deleteThread = useCallback(
    (id: string) => {
      setThreads((prev) => {
        const remaining = prev.filter((t) => t.id !== id);
        if (remaining.length === 0) {
          const fresh = makeThread();
          setActiveId(fresh.id);
          return [fresh];
        }
        if (id === activeId) {
          setActiveId(remaining[0]!.id);
        }
        return remaining;
      });
    },
    [activeId],
  );

  const clearAllThreads = useCallback(() => {
    const fresh = makeThread();
    setThreads([fresh]);
    setActiveId(fresh.id);
    try {
      localStorage.removeItem(LEGACY_HISTORY_KEY);
    } catch {
      /* ignore storage errors */
    }
  }, []);

  const exportThread = useCallback(
    (id: string, format: "md" | "json") => {
      const thread = threads.find((t) => t.id === id) ?? activeThread;
      if (!thread) return;
      const slug = sanitizeFilename(thread.title);
      if (format === "json") {
        downloadFile(`${slug}.json`, JSON.stringify(thread, null, 2), "application/json");
        return;
      }
      const lines = [
        `# ${thread.title}`,
        "",
        `_Exported ${new Date().toLocaleString()}_`,
        "",
        ...thread.messages.flatMap((m) => {
          const who = m.role === "user" ? "You" : "Jarvis";
          const ts = m.at ? ` (${new Date(m.at).toLocaleString()})` : "";
          return [`## ${who}${ts}`, "", m.content, ""];
        }),
      ];
      downloadFile(`${slug}.md`, lines.join("\n"), "text/markdown;charset=utf-8");
    },
    [threads, activeThread],
  );

  const sortedThreads = useMemo(
    () => [...threads].sort((a, b) => b.updatedAt - a.updatedAt),
    [threads],
  );

  return {
    threads: sortedThreads,
    activeThread,
    activeId: activeThread?.id ?? activeId,
    messages,
    setMessages,
    loaded,
    createThread,
    selectThread,
    renameThread,
    deleteThread,
    clearAllThreads,
    exportThread,
  };
}
