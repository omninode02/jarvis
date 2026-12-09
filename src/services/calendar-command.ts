export type CalendarIntent =
  | { kind: "create"; summary: string; startIso: string; durationMinutes: number }
  | { kind: "list" };

const CREATE_HEAD =
  /^(?:schedule|add (?:a )?(?:task|event|meeting)?\s*(?:to|on|in)?\s*(?:my )?(?:google )?calendar|book|create (?:a )?(?:task|event|meeting)|put)\b/i;

const LIST_HEAD =
  /^(?:what(?:'s| is)? (?:on )?(?:my )?(?:schedule|calendar|agenda)|show (?:me )?(?:my )?(?:calendar|schedule|agenda|upcoming events)|upcoming events|my agenda)\b/i;

const DURATIONS = /\bfor\s+(\d+)\s*(min|mins|minute|minutes|hour|hours|hr|hrs)\b/i;

/** Resolves "tomorrow at 5pm" / "at 17:30" / "in 2 hours" into a concrete Date. */
function resolveWhen(text: string): Date | null {
  const relative = /\bin\s+(\d+)\s*(min|mins|minute|minutes|hour|hours|hr|hrs|day|days)\b/i.exec(text);
  if (relative) {
    const n = Number(relative[1]);
    const u = relative[2]!.toLowerCase();
    const ms = u.startsWith("day") ? 86400000 : u.startsWith("h") ? 3600000 : 60000;
    return new Date(Date.now() + n * ms);
  }

  const clock = /\bat\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i.exec(text);
  if (!clock) return null;

  let hour = Number(clock[1]);
  const minute = Number(clock[2] ?? 0);
  const suffix = clock[3]?.toLowerCase();
  if (suffix === "pm" && hour < 12) hour += 12;
  if (suffix === "am" && hour === 12) hour = 0;

  const target = new Date();
  if (/\btomorrow\b/i.test(text)) target.setDate(target.getDate() + 1);
  target.setHours(hour, minute, 0, 0);
  if (!/\btomorrow\b/i.test(text) && target.getTime() <= Date.now()) {
    target.setDate(target.getDate() + 1);
  }
  return target;
}

/** Parses a spoken/typed line into a Google Calendar intent, or null when it isn't one. */
export function parseCalendarCommand(raw: string): CalendarIntent | null {
  const text = raw.trim();
  if (!text) return null;

  if (LIST_HEAD.test(text)) return { kind: "list" };
  if (!CREATE_HEAD.test(text) && !/\b(?:to|on|in)\s+(?:my\s+)?(?:google\s+)?calendar\b/i.test(text)) {
    return null;
  }

  const when = resolveWhen(text);
  if (!when) return null;

  const durationMatch = DURATIONS.exec(text);
  const durationMinutes = durationMatch
    ? Number(durationMatch[1]) * (/^h/i.test(durationMatch[2]!) ? 60 : 1)
    : 60;

  const summary = text
    .replace(CREATE_HEAD, "")
    .replace(/\b(?:to|on|in)\s+(?:my\s+)?(?:google\s+)?calendar\b/gi, "")
    .replace(/\bin\s+\d+\s*\w+\b/i, "")
    .replace(/\bat\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?\b/i, "")
    .replace(DURATIONS, "")
    .replace(/\b(?:today|tomorrow)\b/gi, "")
    .replace(/^\s*(?:a|an|the|me|my|to|for|task|event|meeting)\b/i, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  return {
    kind: "create",
    summary: summary || "New task",
    startIso: when.toISOString(),
    durationMinutes: Math.min(Math.max(durationMinutes, 5), 1440),
  };
}

export function formatWhen(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}
