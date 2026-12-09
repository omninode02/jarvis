const GATEWAY_URL = "https://connector-gateway.lovable.dev/google_calendar/calendar/v3";

function headers() {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["GOOGLE_CALENDAR_API_KEY"];
  if (!lovableKey || !connectionKey) {
    throw new Error("Google Calendar is not connected for this project.");
  }
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${lovableKey}`,
    "X-Connection-Api-Key": connectionKey,
  };
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${GATEWAY_URL}${path}`, { ...init, headers: headers() });
  if (!res.ok) {
    const body = await res.text();
    console.error(`Calendar request failed [${res.status}]: ${body}`);
    throw new Error(`Calendar request failed [${res.status}]: ${body}`);
  }
  return (await res.json()) as T;
}

export type CalendarEvent = {
  id: string;
  summary: string;
  htmlLink: string;
  start: string;
  end: string;
};

type ApiEvent = {
  id: string;
  summary?: string;
  htmlLink?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
};

const shape = (e: ApiEvent): CalendarEvent => ({
  id: e.id,
  summary: e.summary ?? "(no title)",
  htmlLink: e.htmlLink ?? "",
  start: e.start?.dateTime ?? e.start?.date ?? "",
  end: e.end?.dateTime ?? e.end?.date ?? "",
});

/** Creates a timed event on the connected primary calendar. */
export async function createEvent(input: {
  summary: string;
  startIso: string;
  endIso: string;
  timeZone: string;
  description?: string | undefined;
}): Promise<CalendarEvent> {
  const event = await call<ApiEvent>("/calendars/primary/events", {
    method: "POST",
    body: JSON.stringify({
      summary: input.summary,
      description: input.description,
      start: { dateTime: input.startIso, timeZone: input.timeZone },
      end: { dateTime: input.endIso, timeZone: input.timeZone },
      reminders: { useDefault: true },
    }),
  });
  return shape(event);
}

/** Lists the next upcoming events on the connected primary calendar. */
export async function listUpcoming(max: number): Promise<CalendarEvent[]> {
  const params = new URLSearchParams({
    timeMin: new Date().toISOString(),
    maxResults: String(max),
    singleEvents: "true",
    orderBy: "startTime",
  });
  const data = await call<{ items?: ApiEvent[] }>(`/calendars/primary/events?${params}`);
  return (data.items ?? []).map(shape);
}
