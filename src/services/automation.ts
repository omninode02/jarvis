export type AutomationResult = { url: string; reply: string; label?: string } | null;

type Site = { url: string; label: string; search?: (q: string) => string };

const SITES: Record<string, Site> = {
  youtube: {
    url: "https://www.youtube.com",
    label: "YouTube",
    search: (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
  },
  google: {
    url: "https://www.google.com",
    label: "Google",
    search: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`,
  },
  chatgpt: { url: "https://chat.openai.com", label: "ChatGPT" },
  github: { url: "https://github.com", label: "GitHub" },
  spotify: {
    url: "https://open.spotify.com",
    label: "Spotify",
    search: (q) => `https://open.spotify.com/search/${encodeURIComponent(q)}`,
  },
  gmail: { url: "https://mail.google.com", label: "Gmail" },
  mail: { url: "https://mail.google.com", label: "Gmail" },
  netflix: { url: "https://www.netflix.com", label: "Netflix" },
  primevideo: { url: "https://www.primevideo.com", label: "Prime Video" },
  hotstar: { url: "https://www.hotstar.com", label: "Hotstar" },
  amazon: { url: "https://www.amazon.in", label: "Amazon" },
  flipkart: { url: "https://www.flipkart.com", label: "Flipkart" },
  discord: { url: "https://discord.com/app", label: "Discord" },
  instagram: { url: "https://www.instagram.com", label: "Instagram" },
  facebook: { url: "https://www.facebook.com", label: "Facebook" },
  reddit: { url: "https://www.reddit.com", label: "Reddit" },
  linkedin: { url: "https://www.linkedin.com", label: "LinkedIn" },
  x: { url: "https://x.com", label: "X" },
  twitter: { url: "https://x.com", label: "X" },
  maps: { url: "https://maps.google.com", label: "Google Maps" },
  googlemaps: { url: "https://maps.google.com", label: "Google Maps" },
  whatsapp: { url: "https://web.whatsapp.com", label: "WhatsApp" },
  telegram: { url: "https://web.telegram.org", label: "Telegram" },
  drive: { url: "https://drive.google.com", label: "Google Drive" },
  googledrive: { url: "https://drive.google.com", label: "Google Drive" },
  calendar: { url: "https://calendar.google.com", label: "Google Calendar" },
  translate: { url: "https://translate.google.com", label: "Google Translate" },
  wikipedia: {
    url: "https://www.wikipedia.org",
    label: "Wikipedia",
    search: (q) => `https://en.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(q)}`,
  },
  stackoverflow: { url: "https://stackoverflow.com", label: "Stack Overflow" },
  lovable: { url: "https://lovable.dev", label: "Lovable" },
  figma: { url: "https://www.figma.com", label: "Figma" },
  notion: { url: "https://www.notion.so", label: "Notion" },
  canva: { url: "https://www.canva.com", label: "Canva" },
  leetcode: { url: "https://leetcode.com", label: "LeetCode" },
  weather: { url: "https://www.google.com/search?q=weather", label: "Weather" },
  news: { url: "https://news.google.com", label: "Google News" },
  chatgpt5: { url: "https://chat.openai.com", label: "ChatGPT" },
  gemini: { url: "https://gemini.google.com", label: "Gemini" },
  grok: { url: "https://grok.com", label: "Grok" },
};

export const QUICK_LAUNCH = [
  "youtube",
  "google",
  "chatgpt",
  "github",
  "spotify",
  "gmail",
] as const;

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9. ]/g, "")
    .replace(/\s+/g, "")
    .replace(/\.(com|in|org|net|io|dev)$/, "");

function findSite(target: string): Site | null {
  const key = norm(target);
  if (!key) return null;
  const exact = SITES[key];
  if (exact) return exact;
  const hit = Object.keys(SITES).find((k) => k.includes(key) || key.includes(k));
  return (hit ? SITES[hit] : null) ?? null;
}

export function siteLabel(key: string) {
  return SITES[key]?.label ?? key;
}

export function siteUrl(key: string) {
  return SITES[key]?.url ?? "https://www.google.com";
}

/** Parse a natural-language command into a browser action. Returns null if not an automation command. */
export function parseCommand(raw: string): AutomationResult {
  const text = raw.trim().toLowerCase().replace(/[.!?]+$/, "");
  if (!text) return null;

  // "play <query> on youtube" / "play <query>"
  const play = text.match(/^play\s+(.+?)(?:\s+(?:on|in)\s+(youtube|spotify))?$/);
  if (play) {
    const query = play[1] ?? "";
    const site = SITES[play[2] ?? "youtube"] ?? SITES["youtube"]!;
    if (site?.search) return { url: site.search(query), reply: `Playing "${query}" on ${site.label}.`, label: site.label };
  }

  // "search <site> for <query>" / "search for <query> on <site>"
  const searchMatch =
    text.match(/^(?:search|find|look up|google|youtube)\s+(?:on\s+)?([a-z]+)\s+(?:for\s+)?(.+)$/) ||
    text.match(/^(?:search|find|look up)\s+(?:for\s+)?(.+?)\s+on\s+([a-z]+)$/);
  if (searchMatch) {
    const a = searchMatch[1] ?? "";
    const b = searchMatch[2] ?? "";
    const siteA = findSite(a);
    const siteB = findSite(b);
    if (siteA?.search) return { url: siteA.search(b), reply: `Searching ${siteA.label} for "${b}".`, label: siteA.label };
    if (siteB?.search) return { url: siteB.search(a), reply: `Searching ${siteB.label} for "${a}".`, label: siteB.label };
  }

  // plain "search <query>" / "google <query>" → Google
  const plain = text.match(/^(?:search|google|look up|find)\s+(?:for\s+)?(.+)$/);
  if (plain?.[1]) {
    return {
      url: SITES["google"]!.search!(plain[1]),
      reply: `Searching Google for "${plain[1]}".`,
      label: "Google",
    };
  }

  // "open/launch/go to <site>"
  const openMatch = text.match(
    /^(?:open|launch|go to|goto|start|visit|browse|show me|take me to|pull up)\s+(.+)$/,
  );
  if (openMatch) {
    const target = (openMatch[1] ?? "")
      .replace(/^(the|my|a)\s+/, "")
      .replace(/\s+(website|site|app|page|for me|please|now)$/g, "")
      .trim();

    if (/^https?:\/\//.test(target)) return { url: target, reply: `Navigating to ${target}.` };

    const site = findSite(target);
    if (site) return { url: site.url, reply: `Opening ${site.label}.` };

    if (/^[\w-]+\.[a-z]{2,}(\/\S*)?$/.test(target)) {
      return { url: `https://${target}`, reply: `Navigating to ${target}.` };
    }

    // Unknown single/two-word target → try it as a domain, else search
    if (/^[a-z0-9 ]{2,30}$/.test(target)) {
      return {
        url: `https://www.${norm(target)}.com`,
        reply: `Opening ${target}.`,
        label: target,
      };
    }
  }

  // bare target: "youtube", "netflix", "example.com", "https://…"
  if (/^https?:\/\//.test(text)) return { url: text, reply: `Navigating to ${text}.`, label: "Web" };
  if (/^[\w-]+\.[a-z]{2,}(\/\S*)?$/.test(text)) {
    return { url: `https://${text}`, reply: `Navigating to ${text}.`, label: text };
  }
  if (/^[a-z0-9 ]{2,24}$/.test(text)) {
    const bare = SITES[norm(text)];
    if (bare) return { url: bare.url, reply: `Opening ${bare.label}.`, label: bare.label };
  }

  return null;
}

/** Opens a URL in a new tab; falls back to same-tab navigation if popups are blocked. */
export function launch(url: string): boolean {
  if (typeof window === "undefined") return false;
  // NOTE: passing "noopener" makes window.open return null even on success,
  // which previously triggered the fallback and opened the tab twice.
  const win = window.open(url, "_blank");
  if (win) {
    try {
      win.opener = null;
    } catch {
      /* cross-origin: ignore */
    }
    return true;
  }
  const a = document.createElement("a");
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  document.body.appendChild(a);
  a.click();
  a.remove();
  return false;
}
