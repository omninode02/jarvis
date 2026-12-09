export type WebSearchHit = {
  title: string;
  url: string;
  snippet: string;
};

export type WebSearchResponse = {
  provider: "tavily" | "serper" | "brave";
  results: WebSearchHit[];
} | null;

function env(name: string) {
  return process.env[name]?.trim() || undefined;
}

async function searchTavily(query: string, key: string, signal: AbortSignal): Promise<WebSearchHit[]> {
  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: key,
      query,
      search_depth: "basic",
      max_results: 5,
      include_answer: false,
    }),
    signal,
  });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    results?: Array<{ title?: string; url?: string; content?: string }>;
  };
  return (data.results ?? [])
    .filter((r) => r.url && r.title)
    .slice(0, 5)
    .map((r) => ({
      title: String(r.title).slice(0, 120),
      url: String(r.url),
      snippet: String(r.content ?? "").slice(0, 320),
    }));
}

async function searchSerper(query: string, key: string, signal: AbortSignal): Promise<WebSearchHit[]> {
  const res = await fetch("https://google.serper.dev/search", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-API-KEY": key },
    body: JSON.stringify({ q: query, num: 5 }),
    signal,
  });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    organic?: Array<{ title?: string; link?: string; snippet?: string }>;
  };
  return (data.organic ?? [])
    .filter((r) => r.link && r.title)
    .slice(0, 5)
    .map((r) => ({
      title: String(r.title).slice(0, 120),
      url: String(r.link),
      snippet: String(r.snippet ?? "").slice(0, 320),
    }));
}

async function searchBrave(query: string, key: string, signal: AbortSignal): Promise<WebSearchHit[]> {
  const res = await fetch(
    `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=5`,
    {
      headers: { Accept: "application/json", "X-Subscription-Token": key },
      signal,
    },
  );
  if (!res.ok) return [];
  const data = (await res.json()) as {
    web?: { results?: Array<{ title?: string; url?: string; description?: string }> };
  };
  return (data.web?.results ?? [])
    .filter((r) => r.url && r.title)
    .slice(0, 5)
    .map((r) => ({
      title: String(r.title).slice(0, 120),
      url: String(r.url),
      snippet: String(r.description ?? "").slice(0, 320),
    }));
}

/**
 * Runs a live web search against Tavily, Brave, or Serper when a key is available.
 * Auto-detects key prefixes (`tvly-` -> Tavily, `BSA` -> Brave) or falls back to Serper.
 */
export async function runWebSearch(query: string, userKey?: string): Promise<WebSearchResponse> {
  const cleanQuery = query.trim().slice(0, 400);
  if (!cleanQuery) return null;

  const custom = userKey?.trim() || undefined;
  const tavilyKey = (custom?.startsWith("tvly-") ? custom : undefined) || env("TAVILY_API_KEY");
  const braveKey = (custom?.startsWith("BSA") ? custom : undefined) || env("BRAVE_SEARCH_API_KEY");
  const serperKey =
    (custom && !custom.startsWith("tvly-") && !custom.startsWith("BSA") ? custom : undefined) ||
    env("SERPER_API_KEY") ||
    env("SEARCH_API_KEY");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    if (tavilyKey) {
      const results = await searchTavily(cleanQuery, tavilyKey, controller.signal);
      if (results.length) return { provider: "tavily", results };
    }
    if (braveKey) {
      const results = await searchBrave(cleanQuery, braveKey, controller.signal);
      if (results.length) return { provider: "brave", results };
    }
    if (serperKey) {
      const results = await searchSerper(cleanQuery, serperKey, controller.signal);
      if (results.length) return { provider: "serper", results };
    }
    return null;
  } catch (err) {
    console.error("[search] web search failed:", err);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function hasServerSearchKey() {
  return Boolean(env("TAVILY_API_KEY") || env("BRAVE_SEARCH_API_KEY") || env("SERPER_API_KEY") || env("SEARCH_API_KEY"));
}
