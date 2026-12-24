export type Reminder = {
  id: string;
  text: string;
  dueAt: number;
  fired: boolean;
  kind?: "reminder" | "timer";
  durationMs?: number;
};

export type Suggestion = { label: string; command: string };

const UNITS: Record<string, number> = {
  s: 1000,
  sec: 1000,
  secs: 1000,
  second: 1000,
  seconds: 1000,
  m: 60000,
  min: 60000,
  mins: 60000,
  minute: 60000,
  minutes: 60000,
  h: 3600000,
  hr: 3600000,
  hrs: 3600000,
  hour: 3600000,
  hours: 3600000,
  d: 86400000,
  day: 86400000,
  days: 86400000,
};

const REMINDER_HEAD_RE =
  /^(?:(?:can\s+you|could\s+you|please)\s+)*(?:remind(?:\s+me)?|reminder|set(?:\s+an?)?\s+(?:reminder|alarm)|create(?:\s+an?)?\s+(?:reminder|alarm)|add(?:\s+an?)?\s+(?:reminder|alarm)|notify\s+me|alert\s+me|ping\s+me|wake\s+me(?:\s+up)?|alarm(?:\s+(?:for|at|in))?|remember(?:\s+(?:to|that|me\s+to))?|don'?t\s+let\s+me\s+forget(?:\s+to)?)\b/i;

const REL_UNIT_RE =
  /\b(?:(?:in|after|for)\s+)?(\d+(?:\.\d+)?)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|[smhd])\b/i;

const REL_SINGULAR_RE = /\b(?:(?:in|after|for)\s+)?an?\s+(second|minute|hour)\b/i;

/** Parses natural reminders ("remind me to X in 10m", "remember to call mom at 5:30 pm", "in 1h 30m"). */
export function parseReminder(raw: string): Omit<Reminder, "id" | "fired"> | null {
  const rawTrim = raw.trim();
  if (!REMINDER_HEAD_RE.test(rawTrim)) return null;

  // Normalize "a.m." / "p.m." -> "am" / "pm"
  const text = rawTrim.replace(/\b([ap])\.m\.?/gi, (_, ap: string) => ap.toLowerCase() + "m");

  const relativeHalf = /\b(?:(?:in|after|for)\s+)?half\s+(?:an\s+)?hour\b/i.exec(text);
  const relativeSingular = REL_SINGULAR_RE.exec(text);
  const relativeMatches = Array.from(
    text.matchAll(
      /\b(?:(?:in|after|for)\s+)?(\d+(?:\.\d+)?)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|[smhd])\b/gi,
    ),
  );
  const isTomorrow = /\btomorrow\b/i.test(text);
  const isToday = /\btoday\b/i.test(text);
  const explicitDate =
    /\bon\s+(\d{4}-\d{2}-\d{2}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2})\b/i.exec(
      text,
    );
  const noonMid = /\b(?:(?:at|for|by)\s+)?(noon|midnight)\b/i.exec(text);
  const absoluteWithPrep = /\b(?:at|for|by)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i.exec(text);
  const absoluteMeridiem = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i.exec(text);
  const absoluteClock = /\b([01]?\d|2[0-3]):([0-5]\d)\b/.exec(text);
  const absolute = absoluteWithPrep || absoluteMeridiem || absoluteClock;

  const now = new Date();
  let dueAt = 0;

  if (relativeHalf) {
    dueAt = Date.now() + 30 * 60_000;
  } else if (relativeMatches.length > 0) {
    let totalMs = 0;
    for (const match of relativeMatches) {
      const amount = Number(match[1]);
      const unit = UNITS[match[2]!.toLowerCase()] ?? 60000;
      if (Number.isFinite(amount) && amount > 0) {
        totalMs += Math.round(amount * unit);
      }
    }
    if (totalMs <= 0) return null;
    dueAt = Date.now() + totalMs;
  } else if (relativeSingular?.[1]) {
    const unit = UNITS[relativeSingular[1].toLowerCase()] ?? 60000;
    dueAt = Date.now() + unit;
  } else if (noonMid || absolute) {
    let hour = 0;
    let minute = 0;
    let suffix: string | undefined;

    if (noonMid?.[1]) {
      hour = noonMid[1].toLowerCase() === "noon" ? 12 : 0;
      minute = 0;
      suffix = hour === 12 ? "pm" : "am";
    } else if (absolute) {
      hour = Number(absolute[1]);
      minute = Number(absolute[2] ?? 0);
      suffix = absolute[3]?.toLowerCase();
      if (hour > 23 || minute > 59) return null;
      if (suffix === "pm" && hour < 12) hour += 12;
      if (suffix === "am" && hour === 12) hour = 0;
    }

    const target = new Date(now);
    if (explicitDate?.[1]) {
      const parsedDate = Date.parse(`${explicitDate[1]} ${now.getFullYear()}`);
      if (!Number.isNaN(parsedDate)) {
        const d = new Date(parsedDate);
        target.setFullYear(d.getFullYear(), d.getMonth(), d.getDate());
      }
    } else if (isTomorrow) {
      target.setDate(target.getDate() + 1);
    }

    target.setHours(hour, minute, 0, 0);

    // If user typed e.g. "at 3" without am/pm at 1:17 PM, prefer 3:00 PM today over 3:00 AM tomorrow.
    if (
      !suffix &&
      !isTomorrow &&
      !explicitDate &&
      hour >= 1 &&
      hour <= 11 &&
      target.getTime() <= now.getTime()
    ) {
      const pmCandidate = new Date(target);
      pmCandidate.setHours(hour + 12, minute, 0, 0);
      if (pmCandidate.getTime() > now.getTime()) {
        target.setHours(hour + 12, minute, 0, 0);
      }
    }

    if (!isToday && !isTomorrow && !explicitDate && target.getTime() <= now.getTime()) {
      target.setDate(target.getDate() + 1);
    }
    dueAt = target.getTime();
  } else {
    return null;
  }

  const task = text
    .replace(REMINDER_HEAD_RE, "")
    .replace(/\b(?:(?:in|after|for)\s+)?half\s+(?:an\s+)?hour\b/gi, "")
    .replace(
      /\b(?:(?:in|after|for)\s+)?\d+(?:\.\d+)?\s*(?:seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|[smhd])\b/gi,
      "",
    )
    .replace(/\b(?:(?:in|after|for)\s+)?an?\s+(?:second|minute|hour)\b/gi, "")
    .replace(
      /\bon\s+(?:\d{4}-\d{2}-\d{2}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2})\b/i,
      "",
    )
    .replace(/\b(?:(?:at|for|by)\s+)?(?:noon|midnight)\b/i, "")
    .replace(/\b(?:at|for|by)\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?\b/i, "")
    .replace(/\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/i, "")
    .replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b/, "")
    .replace(/\b(?:tomorrow|today)\b/gi, "")
    .replace(/^\s*(?:me\s+)?(?:to|that|about|for)\b\s*/i, "")
    .replace(/\s+(?:to|that|about|for)\s*$/i, "")
    .replace(/\s{2,}/g, " ")
    .replace(/^[,.\-:\s]+|[,.\-:\s]+$/g, "")
    .trim();

  return { text: task || "your reminder", dueAt };
}

/** Formats a timestamp as a concise human clock string ("2:30 PM" or "Tomorrow, 9:00 AM"). */
export function formatReminderTime(dueAt: number, now = Date.now()): string {
  const target = new Date(dueAt);
  const cur = new Date(now);
  const timeStr = target.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const sameDay =
    target.getFullYear() === cur.getFullYear() &&
    target.getMonth() === cur.getMonth() &&
    target.getDate() === cur.getDate();
  if (sameDay) return timeStr;
  const tom = new Date(cur);
  tom.setDate(cur.getDate() + 1);
  const isTomorrow =
    target.getFullYear() === tom.getFullYear() &&
    target.getMonth() === tom.getMonth() &&
    target.getDate() === tom.getDate();
  if (isTomorrow) return `Tomorrow, ${timeStr}`;
  return `${target.toLocaleDateString([], { month: "short", day: "numeric" })}, ${timeStr}`;
}

/** Parses "start pomodoro", "focus 25m", "short break", or "timer for 10 minutes". */
export function parseTimer(raw: string): { text: string; durationMs: number } | null {
  const text = raw.trim();
  if (/\b(?:start\s+)?pomodoro\b/i.test(text)) {
    return { text: "Pomodoro Focus", durationMs: 25 * 60_000 };
  }
  if (/^(?:start\s+)?short\s+break$/i.test(text)) {
    return { text: "Short Break", durationMs: 5 * 60_000 };
  }
  if (/^(?:start\s+)?long\s+break$/i.test(text)) {
    return { text: "Long Break", durationMs: 15 * 60_000 };
  }
  const timerHead =
    /^(?:set\s+a\s+|start\s+(?:a\s+)?)?(?:timer|focus(?:\s+timer)?|countdown)\b/i.test(text);
  if (!timerHead) return null;
  const rel =
    /(\d+(?:\.\d+)?)\s*(s|sec|secs|second|seconds|m|min|mins|minute|minutes|h|hr|hrs|hour|hours)\b/i.exec(
      text,
    );
  if (!rel) {
    if (/\bfocus\b/i.test(text)) return { text: "Focus Session", durationMs: 25 * 60_000 };
    return null;
  }
  const amount = Number(rel[1]);
  const unitToken = rel[2]!.toLowerCase();
  const unitMs = unitToken.startsWith("s") ? 1000 : unitToken.startsWith("h") ? 3_600_000 : 60_000;
  const durationMs = Math.round(amount * unitMs);
  if (durationMs < 1000 || durationMs > 24 * 3_600_000) return null;
  const label = /\bbreak\b/i.test(text) ? "Break Timer" : "Focus Timer";
  return { text: label, durationMs };
}

export function formatCountdown(dueAt: number, now = Date.now()): string {
  const totalSec = Math.max(0, Math.ceil((dueAt - now) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function formatDue(dueAt: number, now = Date.now()) {
  const ms = dueAt - now;
  if (ms <= 0) return "now";
  const totalSec = Math.ceil(ms / 1000);
  if (totalSec < 60) return `${totalSec}s`;
  const totalMin = Math.floor(totalSec / 60);
  const remSec = totalSec % 60;
  if (totalMin < 5 && remSec > 0) return `${totalMin}m ${remSec}s`;
  if (totalMin < 60) return `${Math.round(totalSec / 60)}m`;
  const hrs = Math.floor(totalMin / 60);
  return `${hrs}h ${totalMin % 60}m`;
}

const TOPIC_SUGGESTIONS: Array<{ test: RegExp; items: Suggestion[] }> = [
  {
    test: /\b(weather|rain|temperature|forecast)\b/i,
    items: [
      { label: "Open forecast", command: "open weather" },
      { label: "Plan around it", command: "Given that forecast, what should I plan for today?" },
    ],
  },
  {
    test: /\b(code|bug|error|typescript|react|deploy)\b/i,
    items: [
      { label: "Show a fix", command: "Show me the smallest working fix with code." },
      { label: "Open GitHub", command: "open github" },
    ],
  },
  {
    test: /\b(song|music|play|album|artist)\b/i,
    items: [
      { label: "Play on Spotify", command: "open spotify" },
      { label: "Similar picks", command: "Suggest 3 similar tracks." },
    ],
  },
  {
    test: /\b(news|headline|market|stock)\b/i,
    items: [
      { label: "Open news", command: "open news" },
      { label: "Summarize impact", command: "Summarize why that matters in 3 bullets." },
    ],
  },
  {
    test: /\b(email|mail|inbox|reply)\b/i,
    items: [
      { label: "Open Gmail", command: "open gmail" },
      { label: "Draft a reply", command: "Draft a short professional reply." },
    ],
  },
];

/** Suggests the likely next action from the last exchange — proactive, one tap away. */
export function suggestNext(lastUser: string, lastAssistant: string): Suggestion[] {
  const blob = `${lastUser} ${lastAssistant}`;
  const found = TOPIC_SUGGESTIONS.find((entry) => entry.test.test(blob));
  const base: Suggestion[] = found ? [...found.items] : [];
  if (base.length < 3) {
    base.push({ label: "Go deeper", command: "Expand on that with more detail." });
  }
  if (base.length < 3 && /\?/.test(lastUser)) {
    base.push({ label: "Give steps", command: "Give me the steps as a numbered checklist." });
  }
  return base.slice(0, 3);
}

/** Time-of-day briefing offered once per session when the console is idle. */
export function briefingSuggestion(date = new Date()): Suggestion {
  const h = date.getHours();
  if (h < 12)
    return {
      label: "Morning briefing",
      command: "Give me a short morning briefing and my focus for today.",
    };
  if (h < 17)
    return {
      label: "Afternoon check-in",
      command: "What should I prioritise for the rest of today?",
    };
  return {
    label: "Evening wrap-up",
    command: "Wrap up my day and suggest one thing to prep for tomorrow.",
  };
}

// ---------------------------------------------------------------------------
// Persistent Local Tasks & Notes (0 LLM credits, stored in localStorage)
// ---------------------------------------------------------------------------

export type LocalTaskItem = {
  id: string;
  text: string;
  kind: "task" | "note";
  done: boolean;
  createdAt: number;
};

const TASKS_KEY = "rakz.assistant.tasks.v1";

export function loadLocalTasks(): LocalTaskItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(TASKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LocalTaskItem[]) : [];
  } catch {
    return [];
  }
}

function saveLocalTasks(items: LocalTaskItem[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(TASKS_KEY, JSON.stringify(items));
  } catch {
    /* ignore storage quota errors */
  }
}

function formatTaskList(items: LocalTaskItem[], filterKind?: "task" | "note"): string {
  const list = filterKind ? items.filter((i) => i.kind === filterKind) : items;
  if (list.length === 0) {
    return filterKind === "note"
      ? "You have no saved notes yet. Say `note: <text>` to save one."
      : "Your task list is empty. Say `add <item> to my tasks` to add one.";
  }
  const label =
    filterKind === "note" ? "Saved Notes" : filterKind === "task" ? "Tasks" : "Tasks & Notes";
  const lines = list.map((item, idx) => {
    if (item.kind === "note") return `${idx + 1}. [Note] ${item.text}`;
    return `${idx + 1}. [${item.done ? "x" : " "}] ${item.text}`;
  });
  return `**${label} (${list.length}):**\n${lines.join("\n")}`;
}

function findItemIndex(
  items: LocalTaskItem[],
  target: string,
  filterKind?: "task" | "note",
): number {
  const num = /^#?(\d+)$/.exec(target.trim());
  const pool = filterKind ? items.filter((i) => i.kind === filterKind) : items;
  if (num?.[1]) {
    const pick = pool[Number(num[1]) - 1];
    return pick ? items.findIndex((i) => i.id === pick.id) : -1;
  }
  const q = target.trim().toLowerCase();
  return items.findIndex(
    (i) => (!filterKind || i.kind === filterKind) && i.text.toLowerCase().includes(q),
  );
}

/** Handles local tasks and quick notes ("add milk to my tasks", "show tasks", "note: ...", etc.). */
export function handleTaskCommand(
  raw: string,
): { reply: string; spoken?: string | undefined; tag: string } | null {
  const text = raw.trim();
  const low = text.toLowerCase().replace(/[.!?]+$/, "");

  // List tasks / notes
  if (
    /^(?:show|list|view|get|check|what are)\s+(?:all\s+)?(?:my\s+)?(?:tasks?|to-?dos?)$/i.test(
      low,
    ) ||
    low === "tasks" ||
    low === "todo" ||
    low === "to-do"
  ) {
    const items = loadLocalTasks();
    const openCount = items.filter((i) => i.kind === "task" && !i.done).length;
    return {
      reply: formatTaskList(items, "task"),
      spoken: openCount ? `You have ${openCount} open tasks.` : "Your task list is empty.",
      tag: "Local · Tasks",
    };
  }
  if (
    /^(?:show|list|view|get|check|what are)\s+(?:all\s+)?(?:my\s+)?notes$/i.test(low) ||
    low === "notes"
  ) {
    const items = loadLocalTasks();
    const count = items.filter((i) => i.kind === "note").length;
    return {
      reply: formatTaskList(items, "note"),
      spoken: count ? `You have ${count} saved notes.` : "No saved notes yet.",
      tag: "Local · Notes",
    };
  }
  if (/^(?:show|list)\s+(?:tasks\s+and\s+notes|notes\s+and\s+tasks)$/i.test(low)) {
    const items = loadLocalTasks();
    return {
      reply: formatTaskList(items),
      spoken: `You have ${items.length} saved items.`,
      tag: "Local · Tasks",
    };
  }

  // Clear completed / all tasks or notes
  if (/^(?:clear|remove|delete)\s+(?:all\s+)?(?:done|completed)\s+tasks?$/i.test(low)) {
    const items = loadLocalTasks();
    const kept = items.filter((i) => !(i.kind === "task" && i.done));
    const removed = items.length - kept.length;
    saveLocalTasks(kept);
    return {
      reply: removed ? `Cleared **${removed}** completed task(s).` : "No completed tasks to clear.",
      spoken: removed ? `Cleared ${removed} completed tasks.` : "No completed tasks to clear.",
      tag: "Local · Tasks",
    };
  }
  if (/^(?:clear|delete)\s+(?:all\s+)?(?:my\s+)?tasks$/i.test(low)) {
    const items = loadLocalTasks().filter((i) => i.kind !== "task");
    saveLocalTasks(items);
    return { reply: "Cleared all tasks.", spoken: "Cleared all tasks.", tag: "Local · Tasks" };
  }
  if (/^(?:clear|delete)\s+(?:all\s+)?(?:my\s+)?notes$/i.test(low)) {
    const items = loadLocalTasks().filter((i) => i.kind !== "note");
    saveLocalTasks(items);
    return { reply: "Cleared all notes.", spoken: "Cleared all notes.", tag: "Local · Notes" };
  }

  // Complete / check off a task
  const doneMatch =
    /^(?:complete|finish|done|check off|mark(?:\s+done)?)\s+(?:task\s+)?(.+?)(?:\s+as\s+done|\s+done)?$/i.exec(
      text,
    );
  if (doneMatch?.[1]) {
    const items = loadLocalTasks();
    const idx = findItemIndex(items, doneMatch[1], "task");
    if (idx >= 0) {
      const target = items[idx]!;
      items[idx] = { ...target, done: true };
      saveLocalTasks(items);
      return {
        reply: `Completed task: ~~${target.text}~~`,
        spoken: `Marked ${target.text} as done.`,
        tag: "Local · Tasks",
      };
    }
    if (/^(?:task\s+)?#?\d+$/i.test(doneMatch[1].trim())) {
      return { reply: `Task ${doneMatch[1]} not found.`, tag: "Local · Tasks" };
    }
  }

  // Delete single task or note
  const delMatch = /^(?:delete|remove)\s+(task|note)\s+(.+)$/i.exec(text);
  if (delMatch?.[1] && delMatch[2]) {
    const kind = delMatch[1].toLowerCase() as "task" | "note";
    const items = loadLocalTasks();
    const idx = findItemIndex(items, delMatch[2], kind);
    if (idx < 0) {
      return { reply: `Could not find ${kind} "${delMatch[2]}".`, tag: "Local · Tasks" };
    }
    const [removed] = items.splice(idx, 1);
    saveLocalTasks(items);
    return {
      reply: `Removed ${kind}: **${removed!.text}**`,
      spoken: `Removed ${removed!.text}.`,
      tag: kind === "note" ? "Local · Notes" : "Local · Tasks",
    };
  }

  // Add note: "note: ...", "add note ...", "save note ..."
  const addNote =
    /^(?:note\s*:\s*|add\s+(?:a\s+)?note\s*:?\s+|save\s+(?:a\s+)?note\s*:?\s+|take\s+(?:a\s+)?note\s*:?\s+)(.+)$/i.exec(
      text,
    );
  if (addNote?.[1]) {
    const noteText = addNote[1].trim();
    const items = loadLocalTasks();
    items.push({
      id: crypto.randomUUID(),
      text: noteText,
      kind: "note",
      done: false,
      createdAt: Date.now(),
    });
    saveLocalTasks(items);
    return {
      reply: `Saved note: **${noteText}**`,
      spoken: `Saved note: ${noteText}.`,
      tag: "Local · Notes",
    };
  }

  // Add task: "add milk to my tasks", "add task ...", "todo: ..."
  const addToTasks = /^add\s+(.+?)\s+to\s+(?:my\s+)?(?:tasks?|to-?do(?:\s+list)?|notes?)$/i.exec(
    text,
  );
  if (addToTasks?.[1]) {
    const isNote = /\bnotes?$/i.test(text);
    const body = addToTasks[1].trim();
    const items = loadLocalTasks();
    items.push({
      id: crypto.randomUUID(),
      text: body,
      kind: isNote ? "note" : "task",
      done: false,
      createdAt: Date.now(),
    });
    saveLocalTasks(items);
    return {
      reply: isNote ? `Saved note: **${body}**` : `Added task: **${body}**`,
      spoken: isNote ? `Saved note ${body}.` : `Added ${body} to your tasks.`,
      tag: isNote ? "Local · Notes" : "Local · Tasks",
    };
  }

  const addDirect = /^(?:add\s+(?:a\s+)?task\s*:?\s+|to-?do\s*:\s*)(.+)$/i.exec(text);
  if (addDirect?.[1]) {
    const body = addDirect[1].trim();
    const items = loadLocalTasks();
    items.push({
      id: crypto.randomUUID(),
      text: body,
      kind: "task",
      done: false,
      createdAt: Date.now(),
    });
    saveLocalTasks(items);
    return {
      reply: `Added task: **${body}**`,
      spoken: `Added ${body} to your tasks.`,
      tag: "Local · Tasks",
    };
  }

  return null;
}

// ---------------------------------------------------------------------------
// Instant System Status (Battery, Network Speed, Active Timers)
// ---------------------------------------------------------------------------

export type SystemStatusContext = {
  reminders: Reminder[];
  online: boolean;
  fps: number;
  avgTtfb: number;
  p95: number;
};

type BatteryManagerLike = {
  level: number;
  charging: boolean;
  chargingTime: number;
  dischargingTime: number;
};
type NetworkInfoLike = {
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
  saveData?: boolean;
};

async function readBatteryLine(): Promise<string> {
  if (typeof navigator === "undefined" || !("getBattery" in navigator)) {
    return "Battery: API not supported in this browser (try Chrome/Edge/Electron).";
  }
  try {
    const getBattery = (navigator as Navigator & { getBattery: () => Promise<BatteryManagerLike> })
      .getBattery;
    const b = await getBattery();
    const pct = Math.round(b.level * 100);
    const state = b.charging ? "Charging" : "On battery";
    const remSec = b.charging ? b.chargingTime : b.dischargingTime;
    const eta =
      Number.isFinite(remSec) && remSec > 0
        ? ` · ${Math.floor(remSec / 3600)}h ${Math.floor((remSec % 3600) / 60)}m ${b.charging ? "to full" : "left"}`
        : "";
    return `Battery: **${pct}%** (${state}${eta})`;
  } catch {
    return "Battery: status unavailable.";
  }
}

function readNetworkLine(ctx: SystemStatusContext): string {
  const nav =
    typeof navigator !== "undefined"
      ? (navigator as Navigator & { connection?: NetworkInfoLike })
      : undefined;
  const conn = nav?.connection;
  const parts = [ctx.online ? "**Online**" : "**Offline**"];
  if (conn?.effectiveType) parts.push(conn.effectiveType.toUpperCase());
  if (typeof conn?.downlink === "number" && conn.downlink > 0)
    parts.push(`${conn.downlink} Mbps downlink`);
  if (typeof conn?.rtt === "number" && conn.rtt > 0) parts.push(`${conn.rtt} ms RTT`);
  if (ctx.avgTtfb > 0) parts.push(`AI TTFB avg ${ctx.avgTtfb} ms`);
  return `Network: ${parts.join(" · ")}`;
}

function formatTimersBlock(reminders: Reminder[]): { reply: string; spoken: string } {
  const now = Date.now();
  const active = reminders
    .filter((r) => !r.fired && r.dueAt > now)
    .sort((a, b) => a.dueAt - b.dueAt);
  if (active.length === 0) {
    return {
      reply: "Active Timers & Reminders: **None running.**",
      spoken: "No active timers or reminders.",
    };
  }
  const lines = active.map(
    (r, i) =>
      `${i + 1}. **${r.text}** (${r.kind === "timer" ? "Timer" : "Reminder"}) — \`${formatCountdown(r.dueAt, now)}\` left`,
  );
  return {
    reply: `**Active Timers & Reminders (${active.length}):**\n${lines.join("\n")}`,
    spoken: `You have ${active.length} active timer or reminder. Next is ${active[0]!.text} in ${formatDue(active[0]!.dueAt)}.`,
  };
}

/** Handles instant 0-credit queries for battery, network speed, active timers, and system status. */
export async function handleSystemStatusCommand(
  raw: string,
  ctx: SystemStatusContext,
): Promise<{ reply: string; spoken?: string | undefined; tag: string } | null> {
  const low = raw
    .trim()
    .toLowerCase()
    .replace(/[?!.]+$/, "");
  if (!low) return null;

  if (
    /^(?:check\s+|show\s+|what(?:'s| is)\s+(?:my\s+)?)?battery(?:\s+status|\s+level|\s+percentage)?$/i.test(
      low,
    )
  ) {
    const line = await readBatteryLine();
    return { reply: line, spoken: line.replace(/\*\*/g, ""), tag: "Local · Battery" };
  }

  if (
    /^(?:check\s+|show\s+|what(?:'s| is)\s+(?:my\s+)?)?(?:network(?:\s+speed|\s+status)?|internet(?:\s+speed)?|wifi(?:\s+status)?|connection(?:\s+status)?)$/i.test(
      low,
    )
  ) {
    const line = readNetworkLine(ctx);
    return { reply: line, spoken: line.replace(/\*\*/g, ""), tag: "Local · Network" };
  }

  if (
    /^(?:show\s+|list\s+|check\s+|what are\s+(?:my\s+)?)?(?:active\s+)?(?:timers?|reminders?|countdowns?)$/i.test(
      low,
    )
  ) {
    const res = formatTimersBlock(ctx.reminders);
    return { ...res, tag: "Local · Timers" };
  }

  if (/^(?:show\s+|check\s+)?(?:system\s+status|device\s+status|status)$/i.test(low)) {
    const [bat, net, timers] = [
      await readBatteryLine(),
      readNetworkLine(ctx),
      formatTimersBlock(ctx.reminders),
    ];
    const openTasks = loadLocalTasks().filter((t) => t.kind === "task" && !t.done).length;
    const reply = [
      `**System Status (0 LLM credits)**`,
      `• ${bat}`,
      `• ${net}`,
      `• Performance: **${ctx.fps} FPS**`,
      `• Open Tasks: **${openTasks}**`,
      `• ${timers.reply.replace(/^\*\*Active Timers & Reminders[^*]*\*\*:\n?/, "Timers: ")}`,
    ].join("\n");
    return {
      reply,
      spoken: `${bat.replace(/\*\*/g, "")}. ${ctx.online ? "Online" : "Offline"}. ${openTasks} open tasks.`,
      tag: "Local · System",
    };
  }

  return null;
}
