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
  second: 1000,
  seconds: 1000,
  sec: 1000,
  secs: 1000,
  minute: 60000,
  minutes: 60000,
  min: 60000,
  mins: 60000,
  hour: 3600000,
  hours: 3600000,
  hr: 3600000,
  hrs: 3600000,
  day: 86400000,
  days: 86400000,
};

/** Parses "remind me to X in 10 minutes" / "... at 5:30 pm" into a scheduled reminder. */
export function parseReminder(raw: string): Omit<Reminder, "id" | "fired"> | null {
  const text = raw.trim();
  const head = /^(?:remind me|reminder|set a reminder|remember to)\b/i.test(text);
  if (!head) return null;

  const relative = /\bin\s+(\d+(?:\.\d+)?)\s*(second|seconds|sec|secs|minute|minutes|min|mins|hour|hours|hr|hrs|day|days)\b/i.exec(text);
  const absolute = /\bat\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i.exec(text);

  let dueAt = 0;
  if (relative) {
    const amount = Number(relative[1]);
    const unit = UNITS[relative[2]!.toLowerCase()] ?? 60000;
    dueAt = Date.now() + amount * unit;
  } else if (absolute) {
    const now = new Date();
    let hour = Number(absolute[1]);
    const minute = Number(absolute[2] ?? 0);
    const suffix = absolute[3]?.toLowerCase();
    if (suffix === "pm" && hour < 12) hour += 12;
    if (suffix === "am" && hour === 12) hour = 0;
    const target = new Date(now);
    target.setHours(hour, minute, 0, 0);
    if (target.getTime() <= now.getTime()) target.setDate(target.getDate() + 1);
    dueAt = target.getTime();
  } else {
    return null;
  }

  const task = text
    .replace(/^(?:remind me|reminder|set a reminder|remember to)\b/i, "")
    .replace(/^\s*(?:to|that)\b/i, "")
    .replace(/\bin\s+\d+(?:\.\d+)?\s*\w+\b/i, "")
    .replace(/\bat\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?\b/i, "")
    .trim();

  return { text: task || "your reminder", dueAt };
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
  const timerHead = /^(?:set\s+a\s+|start\s+(?:a\s+)?)?(?:timer|focus(?:\s+timer)?|countdown)\b/i.test(text);
  if (!timerHead) return null;
  const rel = /(\d+(?:\.\d+)?)\s*(s|sec|secs|second|seconds|m|min|mins|minute|minutes|h|hr|hrs|hour|hours)\b/i.exec(text);
  if (!rel) {
    if (/\bfocus\b/i.test(text)) return { text: "Focus Session", durationMs: 25 * 60_000 };
    return null;
  }
  const amount = Number(rel[1]);
  const unitToken = rel[2]!.toLowerCase();
  const unitMs =
    unitToken.startsWith("s") ? 1000 : unitToken.startsWith("h") ? 3_600_000 : 60_000;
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

export function formatDue(dueAt: number) {
  const ms = dueAt - Date.now();
  if (ms <= 0) return "now";
  const mins = Math.round(ms / 60000);
  if (mins < 1) return `${Math.round(ms / 1000)}s`;
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m`;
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
  if (h < 12) return { label: "Morning briefing", command: "Give me a short morning briefing and my focus for today." };
  if (h < 17) return { label: "Afternoon check-in", command: "What should I prioritise for the rest of today?" };
  return { label: "Evening wrap-up", command: "Wrap up my day and suggest one thing to prep for tomorrow." };
}
