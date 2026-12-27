export type AutomationResult = {
  url: string;
  reply: string;
  label?: string;
  siteKey?: string;
} | null;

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
  chatgpt: {
    url: "https://chatgpt.com",
    label: "ChatGPT",
    search: (q) => `https://chatgpt.com/?q=${encodeURIComponent(q)}`,
  },
  github: {
    url: "https://github.com",
    label: "GitHub",
    search: (q) => `https://github.com/search?q=${encodeURIComponent(q)}`,
  },
  spotify: {
    url: "https://open.spotify.com",
    label: "Spotify",
    search: (q) => `https://open.spotify.com/search/${encodeURIComponent(q)}`,
  },
  gmail: { url: "https://mail.google.com", label: "Gmail" },
  mail: { url: "https://mail.google.com", label: "Gmail" },
  netflix: {
    url: "https://www.netflix.com",
    label: "Netflix",
    search: (q) => `https://www.netflix.com/search?q=${encodeURIComponent(q)}`,
  },
  primevideo: { url: "https://www.primevideo.com", label: "Prime Video" },
  hotstar: { url: "https://www.hotstar.com", label: "Hotstar" },
  amazon: {
    url: "https://www.amazon.in",
    label: "Amazon",
    search: (q) => `https://www.amazon.in/s?k=${encodeURIComponent(q)}`,
  },
  flipkart: {
    url: "https://www.flipkart.com",
    label: "Flipkart",
    search: (q) => `https://www.flipkart.com/search?q=${encodeURIComponent(q)}`,
  },
  discord: { url: "https://discord.com/app", label: "Discord" },
  instagram: { url: "https://www.instagram.com", label: "Instagram" },
  facebook: { url: "https://www.facebook.com", label: "Facebook" },
  reddit: {
    url: "https://www.reddit.com",
    label: "Reddit",
    search: (q) => `https://www.reddit.com/search/?q=${encodeURIComponent(q)}`,
  },
  linkedin: {
    url: "https://www.linkedin.com",
    label: "LinkedIn",
    search: (q) => `https://www.linkedin.com/search/results/all/?keywords=${encodeURIComponent(q)}`,
  },
  x: {
    url: "https://x.com",
    label: "X",
    search: (q) => `https://x.com/search?q=${encodeURIComponent(q)}`,
  },
  twitter: {
    url: "https://x.com",
    label: "X",
    search: (q) => `https://x.com/search?q=${encodeURIComponent(q)}`,
  },
  maps: {
    url: "https://maps.google.com",
    label: "Google Maps",
    search: (q) => `https://www.google.com/maps/search/${encodeURIComponent(q)}`,
  },
  googlemaps: {
    url: "https://maps.google.com",
    label: "Google Maps",
    search: (q) => `https://www.google.com/maps/search/${encodeURIComponent(q)}`,
  },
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
  chatgpt5: {
    url: "https://chatgpt.com",
    label: "ChatGPT",
    search: (q) => `https://chatgpt.com/?q=${encodeURIComponent(q)}`,
  },
  gemini: { url: "https://gemini.google.com/app", label: "Gemini" },
  grok: { url: "https://grok.com", label: "Grok" },
  claude: {
    url: "https://claude.ai/new",
    label: "Claude",
    search: (q) => `https://claude.ai/new?q=${encodeURIComponent(q)}`,
  },
  perplexity: {
    url: "https://www.perplexity.ai",
    label: "Perplexity",
    search: (q) => `https://www.perplexity.ai/search?q=${encodeURIComponent(q)}`,
  },
  deepseek: { url: "https://chat.deepseek.com", label: "DeepSeek" },
  copilot: { url: "https://copilot.microsoft.com", label: "Copilot" },
  aistudio: { url: "https://aistudio.google.com", label: "AI Studio" },
  mistral: { url: "https://chat.mistral.ai", label: "Mistral" },
  poe: { url: "https://poe.com", label: "Poe" },
  huggingchat: { url: "https://huggingface.co/chat", label: "HuggingChat" },
};

export const QUICK_LAUNCH = [
  "gemini",
  "chatgpt",
  "claude",
  "perplexity",
  "youtube",
  "google",
  "github",
  "gmail",
] as const;

export const LLM_PORTALS = [
  "gemini",
  "chatgpt",
  "claude",
  "perplexity",
  "deepseek",
  "grok",
] as const;

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9. ]/g, "")
    .replace(/\s+/g, "")
    .replace(/\.(com|in|org|net|io|dev)$/, "");

function findSiteEntry(target: string): { key: string; site: Site } | null {
  const key = norm(target);
  if (!key) return null;
  const exact = SITES[key];
  if (exact) return { key, site: exact };
  const hit = Object.keys(SITES).find((k) => k.includes(key) || key.includes(k));
  return hit && SITES[hit] ? { key: hit, site: SITES[hit]! } : null;
}

function findSite(target: string): Site | null {
  return findSiteEntry(target)?.site ?? null;
}

export function siteLabel(key: string) {
  return SITES[key]?.label ?? key;
}

export function siteUrl(key: string) {
  return SITES[key]?.url ?? "https://www.google.com";
}

/** Parse a natural-language command into a browser action. Supports chained and follow-up commands. */
export function parseCommand(
  raw: string,
  context?: { activeSiteKey?: string | null },
): AutomationResult {
  const text = raw
    .trim()
    .toLowerCase()
    .replace(/[.!?]+$/, "");
  if (!text) return null;

  // Chained: "open youtube and search for lo-fi beats" / "open amazon and find keyboard"
  const chained = text.match(
    /^(?:open|launch|go to|goto|visit|pull up|switch to)\s+([a-z0-9. ]+?)\s+(?:and|then|,)\s+(?:to\s+)?(?:search|find|look up|play|ask|query|prompt)(?:\s+(?:for|about|to))?\s+(.+)$/,
  );
  if (chained?.[1] && chained[2]) {
    const entry = findSiteEntry(chained[1].trim());
    const query = chained[2].trim();
    if (entry) {
      if (entry.site.search) {
        return {
          url: entry.site.search(query),
          reply: `Opening ${entry.site.label} and searching for "${query}".`,
          label: entry.site.label,
          siteKey: entry.key,
        };
      }
      return {
        url: entry.site.url,
        reply: `Opening ${entry.site.label}.`,
        label: entry.site.label,
        siteKey: entry.key,
      };
    }
  }

  // "play <query> on youtube" / "play <query>" (uses active YouTube/Spotify if opened)
  const play = text.match(/^play\s+(.+?)(?:\s+(?:on|in)\s+(youtube|spotify))?$/);
  if (play) {
    const query = play[1] ?? "";
    const targetKey =
      play[2] ??
      (context?.activeSiteKey === "spotify" || context?.activeSiteKey === "youtube"
        ? context.activeSiteKey
        : "youtube");
    const site = SITES[targetKey] ?? SITES["youtube"]!;
    if (site?.search)
      return {
        url: site.search(query),
        reply: `Playing "${query}" on ${site.label}.`,
        label: site.label,
        siteKey: targetKey,
      };
  }

  // "search <site> for <query>" / "search for <query> on <site>"
  const searchMatch =
    text.match(/^(?:search|find|look up|google|youtube)\s+(?:on\s+)?([a-z]+)\s+(?:for\s+)?(.+)$/) ||
    text.match(/^(?:search|find|look up)\s+(?:for\s+)?(.+?)\s+on\s+([a-z]+)$/);
  if (searchMatch) {
    const a = searchMatch[1] ?? "";
    const b = searchMatch[2] ?? "";
    const entryA = findSiteEntry(a);
    const entryB = findSiteEntry(b);
    if (entryA?.site.search)
      return {
        url: entryA.site.search(b),
        reply: `Searching ${entryA.site.label} for "${b}".`,
        label: entryA.site.label,
        siteKey: entryA.key,
      };
    if (entryB?.site.search)
      return {
        url: entryB.site.search(a),
        reply: `Searching ${entryB.site.label} for "${a}".`,
        label: entryB.site.label,
        siteKey: entryB.key,
      };
  }

  // Follow-up search on active site (e.g. after "open youtube", user says "search lo-fi beats")
  const activeEntry = context?.activeSiteKey
    ? findSiteEntry(context.activeSiteKey)
    : null;
  const followUpSearch = text.match(/^(?:search|look up|find)\s+(?:for\s+)?(?:a\s+video\s+(?:about|of|on)\s+)?(.+)$/);
  if (followUpSearch?.[1] && activeEntry?.site.search) {
    const query = followUpSearch[1].trim();
    return {
      url: activeEntry.site.search(query),
      reply: `Searching ${activeEntry.site.label} for "${query}".`,
      label: activeEntry.site.label,
      siteKey: activeEntry.key,
    };
  }

  // plain "search <query>" / "google <query>" → Google
  const plain = text.match(/^(?:search|google|look up|find)\s+(?:for\s+)?(.+)$/);
  if (plain?.[1]) {
    return {
      url: SITES["google"]!.search!(plain[1]),
      reply: `Searching Google for "${plain[1]}".`,
      label: "Google",
      siteKey: "google",
    };
  }

  // "ask <llm/site> <prompt>" / "ask <llm> about <topic>"
  const askMatch = text.match(
    /^(?:ask|query|prompt)\s+([a-z0-9 ]+?)\s+(?:to\s+|about\s+|for\s+)?(.+)$/,
  );
  if (askMatch?.[1] && askMatch[2]) {
    const entry = findSiteEntry(askMatch[1].trim());
    if (entry) {
      if (entry.site.search) {
        return {
          url: entry.site.search(askMatch[2].trim()),
          reply: `Directing you to ${entry.site.label} with your prompt.`,
          label: entry.site.label,
          siteKey: entry.key,
        };
      }
      return {
        url: entry.site.url,
        reply: `Directing you to ${entry.site.label}.`,
        label: entry.site.label,
        siteKey: entry.key,
      };
    }
  }

  // Follow-up prompt on active AI/search site (e.g. after "open chatgpt", user says "ask write a poem")
  const followUpAsk = text.match(/^(?:ask|query|prompt|type)\s+(?:to\s+|about\s+)?(.+)$/);
  if (followUpAsk?.[1] && activeEntry?.site.search) {
    const query = followUpAsk[1].trim();
    return {
      url: activeEntry.site.search(query),
      reply: `Sending your prompt to ${activeEntry.site.label}.`,
      label: activeEntry.site.label,
      siteKey: activeEntry.key,
    };
  }

  // "open/launch/go to/direct me to/switch to <site>"
  const openMatch = text.match(
    /^(?:open|launch|go to|goto|start|visit|browse|show me|take me to|direct me to|switch to|pull up)\s+(.+)$/,
  );
  if (openMatch) {
    const target = (openMatch[1] ?? "")
      .replace(/^(the|my|a)\s+/, "")
      .replace(/\s+(website|site|app|page|for me|please|now)$/g, "")
      .trim();

    if (/^https?:\/\//.test(target)) return { url: target, reply: `Navigating to ${target}.` };

    const entry = findSiteEntry(target);
    if (entry) {
      return {
        url: entry.site.url,
        reply: `Opening ${entry.site.label}.`,
        label: entry.site.label,
        siteKey: entry.key,
      };
    }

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
  if (/^https?:\/\//.test(text))
    return { url: text, reply: `Navigating to ${text}.`, label: "Web" };
  if (/^[\w-]+\.[a-z]{2,}(\/\S*)?$/.test(text)) {
    return { url: `https://${text}`, reply: `Navigating to ${text}.`, label: text };
  }
  if (/^[a-z0-9 ]{2,24}$/.test(text)) {
    const bare = SITES[norm(text)];
    if (bare) return { url: bare.url, reply: `Opening ${bare.label}.`, label: bare.label };
  }

  return null;
}

/** Opens a URL in a compact popup window (or compact Electron window) instead of full-screen. */
export function launch(url: string, targetWindow?: Window | null): boolean {
  if (typeof window === "undefined") return false;
  const desktop = (
    window as unknown as {
      jarvisDesktop?: {
        openCompactApp?: (u: string) => void;
        openExternal?: (u: string) => void;
      };
    }
  ).jarvisDesktop;
  if (desktop?.openCompactApp) {
    desktop.openCompactApp(url);
    return true;
  }
  if (desktop?.openExternal) {
    desktop.openExternal(url);
    return true;
  }
  const openerWin = targetWindow ?? window;
  // NOTE: passing "noopener" makes window.open return null even on success.
  const win =
    openerWin.open(
      url,
      "jarvis-compact-app",
      "width=920,height=640,popup=yes,resizable=yes,scrollbars=yes",
    ) || openerWin.open(url, "_blank");
  if (win) {
    try {
      win.opener = null;
      win.focus();
    } catch {
      /* cross-origin: ignore */
    }
    return true;
  }
  const a = openerWin.document.createElement("a");
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  openerWin.document.body.appendChild(a);
  a.click();
  a.remove();
  return false;
}

export type LocalControlPayload = {
  kind: "app" | "folder" | "system" | "file_search";
  id: string;
  value?: number | string | undefined;
};

export type LocalControlActionResult = {
  ok: boolean;
  reply: string;
  spoken?: string | undefined;
  cancelled?: boolean | undefined;
};

export type LocalControlMatch = {
  payload: LocalControlPayload;
  label: string;
};

type DesktopLocalBridge = {
  runLocalAction?:
    ((payload: LocalControlPayload) => Promise<LocalControlActionResult>) | undefined;
};

const LOCAL_APPS: Record<string, { id: string; label: string }> = {
  vscode: { id: "vscode", label: "VS Code" },
  "vs code": { id: "vscode", label: "VS Code" },
  "visual studio code": { id: "vscode", label: "VS Code" },
  "code editor": { id: "vscode", label: "VS Code" },
  cursor: { id: "cursor", label: "Cursor" },
  "cursor ide": { id: "cursor", label: "Cursor" },
  "cursor editor": { id: "cursor", label: "Cursor" },
  terminal: { id: "terminal", label: "Windows Terminal" },
  "windows terminal": { id: "terminal", label: "Windows Terminal" },
  wt: { id: "terminal", label: "Windows Terminal" },
  powershell: { id: "powershell", label: "PowerShell" },
  pwsh: { id: "powershell", label: "PowerShell" },
  "power shell": { id: "powershell", label: "PowerShell" },
  cmd: { id: "cmd", label: "Command Prompt" },
  "command prompt": { id: "cmd", label: "Command Prompt" },
  explorer: { id: "explorer", label: "File Explorer" },
  "file explorer": { id: "explorer", label: "File Explorer" },
  files: { id: "explorer", label: "File Explorer" },
  "my computer": { id: "explorer", label: "File Explorer" },
  "this pc": { id: "explorer", label: "File Explorer" },
  notepad: { id: "notepad", label: "Notepad" },
  calculator: { id: "calculator", label: "Calculator" },
  calc: { id: "calculator", label: "Calculator" },
  paint: { id: "paint", label: "Paint" },
  mspaint: { id: "paint", label: "Paint" },
  "ms paint": { id: "paint", label: "Paint" },
  "snipping tool": { id: "snipping_tool", label: "Snipping Tool" },
  "screen snip": { id: "snipping_tool", label: "Snipping Tool" },
  snip: { id: "snipping_tool", label: "Snipping Tool" },
  "task manager": { id: "task_manager", label: "Task Manager" },
  taskmgr: { id: "task_manager", label: "Task Manager" },
  "control panel": { id: "control_panel", label: "Control Panel" },
  "windows settings": { id: "settings", label: "Windows Settings" },
  "system settings": { id: "settings", label: "Windows Settings" },
  "pc settings": { id: "settings", label: "Windows Settings" },
  "sound settings": { id: "sound_settings", label: "Sound Settings" },
  "audio settings": { id: "sound_settings", label: "Sound Settings" },
  "display settings": { id: "display_settings", label: "Display Settings" },
  "wifi settings": { id: "wifi_settings", label: "Wi-Fi Settings" },
  "wi-fi settings": { id: "wifi_settings", label: "Wi-Fi Settings" },
  "bluetooth settings": { id: "bluetooth_settings", label: "Bluetooth Settings" },
  "device manager": { id: "device_manager", label: "Device Manager" },
  chrome: { id: "chrome", label: "Google Chrome" },
  "google chrome": { id: "chrome", label: "Google Chrome" },
  edge: { id: "edge", label: "Microsoft Edge" },
  "microsoft edge": { id: "edge", label: "Microsoft Edge" },
  "spotify app": { id: "spotify_app", label: "Spotify Desktop" },
  "spotify desktop": { id: "spotify_app", label: "Spotify Desktop" },
  "desktop spotify": { id: "spotify_app", label: "Spotify Desktop" },
  "discord app": { id: "discord_app", label: "Discord Desktop" },
  "discord desktop": { id: "discord_app", label: "Discord Desktop" },
  "desktop discord": { id: "discord_app", label: "Discord Desktop" },
  word: { id: "word", label: "Microsoft Word" },
  "microsoft word": { id: "word", label: "Microsoft Word" },
  "ms word": { id: "word", label: "Microsoft Word" },
  excel: { id: "excel", label: "Microsoft Excel" },
  "microsoft excel": { id: "excel", label: "Microsoft Excel" },
  "ms excel": { id: "excel", label: "Microsoft Excel" },
  powerpoint: { id: "powerpoint", label: "Microsoft PowerPoint" },
  "microsoft powerpoint": { id: "powerpoint", label: "Microsoft PowerPoint" },
  "ms powerpoint": { id: "powerpoint", label: "Microsoft PowerPoint" },
};

const LOCAL_FOLDERS: Record<string, { id: string; label: string }> = {
  downloads: { id: "downloads", label: "Downloads" },
  "downloads folder": { id: "downloads", label: "Downloads" },
  documents: { id: "documents", label: "Documents" },
  "documents folder": { id: "documents", label: "Documents" },
  desktop: { id: "desktop", label: "Desktop" },
  "desktop folder": { id: "desktop", label: "Desktop" },
  pictures: { id: "pictures", label: "Pictures" },
  "pictures folder": { id: "pictures", label: "Pictures" },
  "photos folder": { id: "pictures", label: "Pictures" },
  music: { id: "music", label: "Music" },
  "music folder": { id: "music", label: "Music" },
  videos: { id: "videos", label: "Videos" },
  "videos folder": { id: "videos", label: "Videos" },
  "home folder": { id: "home", label: "Home" },
  "user folder": { id: "home", label: "Home" },
};

/** Parses local Windows desktop app launch, user folder, and OS system control commands. */
export function parseLocalControlCommand(raw: string): LocalControlMatch | null {
  const text = raw
    .trim()
    .toLowerCase()
    .replace(/[.!?]+$/, "")
    .replace(/\s+(?:please|now|for me)$/g, "")
    .trim();
  if (!text) return null;

  // Never intercept explicit informational questions ("how do I mute volume")
  if (/^(?:how|why|what|when|where|can you explain|tell me about)\b/.test(text)) {
    return null;
  }

  // Audio & volume
  if (
    /^(?:(?:toggle\s+)?mute|unmute)(?:\s+(?:the\s+)?(?:system\s+|pc\s+|computer\s+)?(?:volume|sound|audio|speakers?))?$/.test(
      text,
    ) ||
    /^(?:turn\s+)?mute\s+(?:the\s+)?(?:volume|sound|audio)$/.test(text)
  ) {
    return { payload: { kind: "system", id: "volume_mute" }, label: "System Volume Mute" };
  }

  const volUp = text.match(
    /^(?:(?:turn|set)\s+(?:the\s+)?volume\s+up|volume\s+up|(?:increase|raise|boost)\s+(?:the\s+)?(?:system\s+|pc\s+)?volume|louder)(?:\s+(?:by\s+)?(\d{1,2})\s*%?)?$/,
  );
  if (volUp) {
    const step = volUp[1] ? Number(volUp[1]) : undefined;
    return {
      payload: { kind: "system", id: "volume_up", ...(step ? { value: step } : {}) },
      label: "Volume Up",
    };
  }

  const volDown = text.match(
    /^(?:(?:turn|set)\s+(?:the\s+)?volume\s+down|volume\s+down|(?:decrease|lower|reduce)\s+(?:the\s+)?(?:system\s+|pc\s+)?volume|quieter)(?:\s+(?:by\s+)?(\d{1,2})\s*%?)?$/,
  );
  if (volDown) {
    const step = volDown[1] ? Number(volDown[1]) : undefined;
    return {
      payload: { kind: "system", id: "volume_down", ...(step ? { value: step } : {}) },
      label: "Volume Down",
    };
  }

  // Media transport
  if (
    /^(?:(?:play|pause|resume|toggle)\s+(?:media|playback|music|audio)|play\s*\/?\s*pause|pause\s+video)$/.test(
      text,
    )
  ) {
    return { payload: { kind: "system", id: "media_play_pause" }, label: "Media Play / Pause" };
  }
  if (/^(?:next\s+(?:song|track)|skip\s+(?:this\s+)?(?:song|track))$/.test(text)) {
    return { payload: { kind: "system", id: "media_next" }, label: "Next Track" };
  }
  if (/^(?:(?:previous|prev|last)\s+(?:song|track))$/.test(text)) {
    return { payload: { kind: "system", id: "media_prev" }, label: "Previous Track" };
  }

  // Display brightness
  const brightSet =
    text.match(
      /^(?:set|change|adjust)\s+(?:the\s+)?(?:screen\s+|display\s+)?brightness\s+(?:to\s+)?(\d{1,3})\s*%?$/,
    ) || text.match(/^brightness\s+(?:to\s+)?(\d{1,3})\s*%?$/);
  if (brightSet?.[1]) {
    const pct = Math.max(5, Math.min(100, Number(brightSet[1])));
    return {
      payload: { kind: "system", id: "brightness_set", value: pct },
      label: `Display Brightness (${pct}%)`,
    };
  }

  const brightUp = text.match(
    /^(?:(?:turn|set)\s+(?:the\s+)?(?:screen\s+)?brightness\s+up|brightness\s+up|(?:increase|raise)\s+(?:the\s+)?(?:screen\s+)?brightness)(?:\s+(?:by\s+)?(\d{1,2})\s*%?)?$/,
  );
  if (brightUp) {
    const delta = brightUp[1] ? Number(brightUp[1]) : undefined;
    return {
      payload: { kind: "system", id: "brightness_up", ...(delta ? { value: delta } : {}) },
      label: "Brightness Up",
    };
  }

  const brightDown = text.match(
    /^(?:(?:turn|set)\s+(?:the\s+)?(?:screen\s+)?brightness\s+down|brightness\s+down|(?:decrease|lower|dim)\s+(?:the\s+)?(?:screen\s+)?brightness)(?:\s+(?:by\s+)?(\d{1,2})\s*%?)?$/,
  );
  if (brightDown) {
    const delta = brightDown[1] ? Number(brightDown[1]) : undefined;
    return {
      payload: { kind: "system", id: "brightness_down", ...(delta ? { value: delta } : {}) },
      label: "Brightness Down",
    };
  }

  // Workspace, window, screenshot & power controls
  if (/^(?:show\s+(?:the\s+)?desktop|minimize\s+all(?:\s+windows)?)$/.test(text)) {
    return { payload: { kind: "system", id: "show_desktop" }, label: "Show Desktop" };
  }
  if (/^(?:restore|unminimize|show)\s+(?:all\s+)?windows$/.test(text)) {
    return { payload: { kind: "system", id: "restore_windows" }, label: "Restore Windows" };
  }
  if (/^(?:switch\s+to\s+)?(?:next|right)\s+(?:virtual\s+)?desktop$/.test(text)) {
    return { payload: { kind: "system", id: "desktop_next" }, label: "Next Virtual Desktop" };
  }
  if (/^(?:switch\s+to\s+)?(?:previous|prev|left)\s+(?:virtual\s+)?desktop$/.test(text)) {
    return { payload: { kind: "system", id: "desktop_prev" }, label: "Previous Virtual Desktop" };
  }
  if (/^(?:minimize|hide)\s+(?:jarvis|this\s+window|console)$/.test(text)) {
    return { payload: { kind: "system", id: "minimize_jarvis" }, label: "Minimize J.A.R.V.I.S." };
  }
  if (
    /^(?:close\s+(?:the\s+|this\s+)?(?:active|current|foreground)\s+window|close\s+window)$/.test(
      text,
    )
  ) {
    return { payload: { kind: "system", id: "close_active_window" }, label: "Close Active Window" };
  }
  if (
    /^(?:take\s+(?:a\s+)?screenshot|screenshot|capture\s+(?:the\s+)?screen|snip\s+(?:the\s+)?screen)$/.test(
      text,
    )
  ) {
    return { payload: { kind: "app", id: "snipping_tool" }, label: "Snipping Tool" };
  }
  if (/^lock\s+(?:the\s+|my\s+)?(?:screen|computer|pc|laptop|windows|session)$/.test(text)) {
    return { payload: { kind: "system", id: "lock_screen" }, label: "Lock Windows" };
  }
  if (
    /^(?:put\s+(?:the\s+|my\s+)?(?:pc|computer|laptop|system)\s+to\s+sleep|sleep\s+(?:pc|computer|windows|mode))$/.test(
      text,
    )
  ) {
    return { payload: { kind: "system", id: "sleep" }, label: "Sleep PC" };
  }
  if (/^(?:restart|reboot)\s+(?:the\s+|my\s+)?(?:pc|computer|laptop|windows|system)$/.test(text)) {
    return { payload: { kind: "system", id: "restart" }, label: "Restart PC" };
  }
  if (
    /^(?:shut\s*down|power\s+off|turn\s+off)\s+(?:the\s+|my\s+)?(?:pc|computer|laptop|windows|system)$/.test(
      text,
    )
  ) {
    return { payload: { kind: "system", id: "shutdown" }, label: "Shut Down PC" };
  }

  // Open / launch / start folder or desktop app
  const openMatch = text.match(/^(?:open|launch|start|run|pull up|show me|go to)\s+(.+)$/);
  const baseTarget = (openMatch?.[1] ?? text).replace(/^(?:the|my)\s+/, "").trim();
  const withoutWinPrefix = baseTarget.replace(/^windows\s+/, "").trim();
  const strippedSuffix = withoutWinPrefix
    .replace(/\s+(?:app|program|application|editor|ide)$/g, "")
    .trim();

  const candidates = [baseTarget, withoutWinPrefix, strippedSuffix];
  if (openMatch) {
    for (const c of candidates) {
      const folder = LOCAL_FOLDERS[c];
      if (folder) {
        return { payload: { kind: "folder", id: folder.id }, label: `${folder.label} folder` };
      }
    }
  }

  for (const c of candidates) {
    const app = LOCAL_APPS[c];
    if (app) {
      return { payload: { kind: "app", id: app.id }, label: app.label };
    }
  }

  // Local file & Start Menu app search:
  // e.g. "open me resume", "open my resume", "open resume.pdf", "search downloads for invoice", "find file notes"
  const folderSearchMatch = text.match(
    /^(?:search|find|check|look in)\s+(?:my\s+)?(desktop|documents|downloads)\s+(?:folder\s+)?(?:for\s+)?(.+)$/,
  );
  if (folderSearchMatch?.[1] && folderSearchMatch[2]) {
    const folder = folderSearchMatch[1];
    const q = folderSearchMatch[2].trim();
    return {
      payload: { kind: "file_search", id: "find", value: `${folder}|${q}` },
      label: `Search ${folder} for "${q}"`,
    };
  }

  const findFileMatch = text.match(
    /^(?:find|locate|search)\s+(?:my\s+|me\s+)?(?:files?|documents?|apps?)\s+(?:named\s+|called\s+|for\s+)?(.+)$/,
  );
  if (findFileMatch?.[1]) {
    const q = findFileMatch[1].trim();
    return {
      payload: { kind: "file_search", id: "find", value: q },
      label: `Find local file "${q}"`,
    };
  }

  if (openMatch?.[1]) {
    const rawTarget = openMatch[1].trim();
    const hasPersonalHint = /^(?:my|me|the)\s+/.test(rawTarget);
    const cleanedFileQuery = rawTarget
      .replace(/^(?:my|me|the)\s+/, "")
      .replace(/\s+(?:file|document|doc|pdf|for me|please|now)$/g, "")
      .trim();
    const hasFileExt = /\.[a-z0-9]{2,5}$/i.test(cleanedFileQuery) && !/\.(com|org|net|io|dev|in|ai)$/i.test(cleanedFileQuery);
    const isDomain = /^[\w-]+\.[a-z]{2,}(\/\S*)?$/i.test(cleanedFileQuery);
    const isChainedWeb = /\s+(?:and|then)\s+(?:search|find|look up|play|ask|query|prompt)\b/i.test(
      cleanedFileQuery,
    );
    const isKnownWeb = Boolean(findSiteEntry(cleanedFileQuery)) || /^https?:\/\//.test(cleanedFileQuery);

    if (
      cleanedFileQuery &&
      !isDomain &&
      !isChainedWeb &&
      (hasPersonalHint || hasFileExt || (!isKnownWeb && /^[a-z0-9._\- ]{2,40}$/i.test(cleanedFileQuery)))
    ) {
      return {
        payload: { kind: "file_search", id: "open", value: cleanedFileQuery },
        label: `Open "${cleanedFileQuery}"`,
      };
    }
  }

  return null;
}

/** Executes an allowlisted local Windows app/OS command via Electron, or reports desktop requirement cleanly. */
export async function executeLocalControlCommand(
  match: LocalControlMatch,
): Promise<LocalUtilityResult> {
  const desktop =
    typeof window !== "undefined"
      ? (window as unknown as { jarvisDesktop?: DesktopLocalBridge }).jarvisDesktop
      : undefined;

  if (!desktop?.runLocalAction) {
    return {
      reply: `**${match.label}** requires the **J.A.R.V.I.S. Windows Desktop** companion (\`npm run desktop\`), because browsers block direct access to local apps and OS hardware controls.`,
      spoken: `${match.label} requires the Jarvis Windows desktop app.`,
      tag: "Desktop · App Required",
    };
  }

  try {
    const res = await desktop.runLocalAction(match.payload);
    return {
      reply: res.reply,
      spoken: res.spoken ?? res.reply,
      tag: res.ok
        ? "Desktop · Local OS"
        : res.cancelled
          ? "Desktop · Cancelled"
          : "Desktop · Unavailable",
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Desktop action failed.";
    return {
      reply: `Could not run **${match.label}**: ${msg}`,
      spoken: `Could not run ${match.label}.`,
      tag: "Desktop · Error",
    };
  }
}

export type LocalUtilityResult = {
  reply: string;
  spoken?: string | undefined;
  tag: string;
} | null;

// ---------------------------------------------------------------------------
// 1. Safe Recursive-Descent Math Evaluator (0 external deps, no eval)
// ---------------------------------------------------------------------------

type MathToken =
  { type: "num"; value: number } | { type: "id"; value: string } | { type: "op"; value: string };

const MATH_CONSTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
};

const MATH_FUNCS: Record<string, (...args: number[]) => number> = {
  sqrt: (x) => Math.sqrt(x),
  cbrt: (x) => Math.cbrt(x),
  abs: (x) => Math.abs(x),
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  tan: (x) => Math.tan(x),
  log: (x) => Math.log10(x),
  log10: (x) => Math.log10(x),
  ln: (x) => Math.log(x),
  log2: (x) => Math.log2(x),
  exp: (x) => Math.exp(x),
  round: (x) => Math.round(x),
  floor: (x) => Math.floor(x),
  ceil: (x) => Math.ceil(x),
  min: (...xs) => Math.min(...xs),
  max: (...xs) => Math.max(...xs),
};

function tokenizeMath(expr: string): MathToken[] | null {
  const out: MathToken[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i]!;
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = "";
      let dots = 0;
      while (i < expr.length && /[0-9._]/.test(expr[i]!)) {
        const c = expr[i]!;
        if (c === ".") dots++;
        if (c !== "_") numStr += c;
        i++;
      }
      if (dots > 1) return null;
      const val = Number(numStr);
      if (!Number.isFinite(val)) return null;
      out.push({ type: "num", value: val });
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let id = "";
      while (i < expr.length && /[a-zA-Z0-9]/.test(expr[i]!)) {
        id += expr[i]!.toLowerCase();
        i++;
      }
      if (!(id in MATH_CONSTS) && !(id in MATH_FUNCS)) return null;
      out.push({ type: "id", value: id });
      continue;
    }
    if (ch === "*" && expr[i + 1] === "*") {
      out.push({ type: "op", value: "^" });
      i += 2;
      continue;
    }
    if ("+-*/%^(),".includes(ch)) {
      out.push({ type: "op", value: ch });
      i++;
      continue;
    }
    return null;
  }
  return out.length ? out : null;
}

function evalTokens(tokens: MathToken[]): number | null {
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];

  const parseExpr = (): number | null => {
    let left = parseTerm();
    if (left === null) return null;
    while (peek()?.type === "op" && (peek()!.value === "+" || peek()!.value === "-")) {
      const op = next()!.value;
      const right = parseTerm();
      if (right === null) return null;
      left = op === "+" ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number | null => {
    let left = parsePower();
    if (left === null) return null;
    while (
      peek()?.type === "op" &&
      (peek()!.value === "*" || peek()!.value === "/" || peek()!.value === "%")
    ) {
      const op = next()!.value;
      const right = parsePower();
      if (right === null) return null;
      if ((op === "/" || op === "%") && right === 0) return null;
      left = op === "*" ? left * right : op === "/" ? left / right : left % right;
    }
    return left;
  };

  const parsePower = (): number | null => {
    const base = parseUnary();
    if (base === null) return null;
    if (peek()?.type === "op" && peek()!.value === "^") {
      next();
      const exp = parsePower();
      if (exp === null) return null;
      return Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number | null => {
    if (peek()?.type === "op" && (peek()!.value === "+" || peek()!.value === "-")) {
      const op = next()!.value;
      const val = parseUnary();
      if (val === null) return null;
      return op === "-" ? -val : val;
    }
    return parsePrimary();
  };

  const parsePrimary = (): number | null => {
    const tok = peek();
    if (!tok) return null;
    if (tok.type === "num") {
      next();
      return tok.value;
    }
    if (tok.type === "op" && tok.value === "(") {
      next();
      const val = parseExpr();
      if (val === null || peek()?.type !== "op" || peek()!.value !== ")") return null;
      next();
      return val;
    }
    if (tok.type === "id") {
      next();
      if (tok.value in MATH_CONSTS) return MATH_CONSTS[tok.value]!;
      const fn = MATH_FUNCS[tok.value];
      if (!fn || peek()?.type !== "op" || peek()!.value !== "(") return null;
      next();
      const args: number[] = [];
      if (!(peek()?.type === "op" && peek()!.value === ")")) {
        for (;;) {
          const arg = parseExpr();
          if (arg === null) return null;
          args.push(arg);
          if (peek()?.type === "op" && peek()!.value === ",") {
            next();
            continue;
          }
          break;
        }
      }
      if (peek()?.type !== "op" || peek()!.value !== ")") return null;
      next();
      if (args.length === 0) return null;
      return fn(...args);
    }
    return null;
  };

  const res = parseExpr();
  if (res === null || pos !== tokens.length || !Number.isFinite(res)) return null;
  return res;
}

function formatNumber(n: number): string {
  if (Math.abs(n) < 1e-12) return "0";
  if (Number.isInteger(n) && Math.abs(n) < 1e15) return n.toLocaleString("en-US");
  const rounded = Number(n.toPrecision(10));
  return Math.abs(rounded) >= 1e9 || Math.abs(rounded) < 1e-5
    ? rounded.toString()
    : rounded.toLocaleString("en-US", { maximumFractionDigits: 6 });
}

function tryMath(raw: string): LocalUtilityResult {
  const cleaned = raw
    .trim()
    .replace(/^(?:calc(?:ulate)?|compute|eval(?:uate)?|what(?:'s| is))\s+/i, "")
    .replace(/[=?]+$/g, "")
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/[−–]/g, "-")
    .trim();
  if (!cleaned) return null;

  // "25% of 480"
  const pctOf = /^([+-]?\d+(?:\.\d+)?)\s*%\s+of\s+([+-]?\d+(?:\.\d+)?)$/i.exec(cleaned);
  if (pctOf) {
    const p = Number(pctOf[1]);
    const base = Number(pctOf[2]);
    const val = (p / 100) * base;
    const out = formatNumber(val);
    return {
      reply: `**${p}% of ${formatNumber(base)}** = \`${out}\``,
      spoken: `${p} percent of ${base} is ${out}.`,
      tag: "Local · Calculator",
    };
  }

  // "1500 + 18%" or "1500 - 10%"
  const pctDelta = /^([+-]?\d+(?:\.\d+)?)\s*([+-])\s*(\d+(?:\.\d+)?)\s*%$/.exec(cleaned);
  if (pctDelta) {
    const base = Number(pctDelta[1]);
    const sign = pctDelta[2] === "-" ? -1 : 1;
    const pct = Number(pctDelta[3]);
    const val = base * (1 + (sign * pct) / 100);
    const out = formatNumber(val);
    return {
      reply: `\`${cleaned}\` = \`${out}\``,
      spoken: `The result is ${out}.`,
      tag: "Local · Calculator",
    };
  }

  // Avoid matching plain integers like "42" or dates like "2026-12-09" unless explicit math op/func exists.
  const hasMathSignal =
    /[+*/%^()]/.test(cleaned) ||
    /\b(?:sqrt|cbrt|abs|sin|cos|tan|log|log10|ln|log2|exp|round|floor|ceil|min|max)\s*\(/i.test(
      cleaned,
    );
  if (!hasMathSignal || /^\d{4}-\d{1,2}-\d{1,2}$/.test(cleaned)) return null;

  const tokens = tokenizeMath(cleaned);
  if (!tokens) return null;
  const value = evalTokens(tokens);
  if (value === null) return null;

  const out = formatNumber(value);
  return {
    reply: `\`${cleaned}\` = **${out}**`,
    spoken: `${out}`,
    tag: "Local · Calculator",
  };
}

// ---------------------------------------------------------------------------
// 2. Unit Conversions
// ---------------------------------------------------------------------------

type LinearUnit = {
  group: "length" | "mass" | "volume" | "speed" | "data" | "time";
  factor: number;
  label: string;
};

const LINEAR_UNITS: Record<string, LinearUnit> = {
  // length -> meters
  mm: { group: "length", factor: 0.001, label: "mm" },
  millimeter: { group: "length", factor: 0.001, label: "mm" },
  millimeters: { group: "length", factor: 0.001, label: "mm" },
  cm: { group: "length", factor: 0.01, label: "cm" },
  centimeter: { group: "length", factor: 0.01, label: "cm" },
  centimeters: { group: "length", factor: 0.01, label: "cm" },
  m: { group: "length", factor: 1, label: "m" },
  meter: { group: "length", factor: 1, label: "m" },
  meters: { group: "length", factor: 1, label: "m" },
  metre: { group: "length", factor: 1, label: "m" },
  metres: { group: "length", factor: 1, label: "m" },
  km: { group: "length", factor: 1000, label: "km" },
  kilometer: { group: "length", factor: 1000, label: "km" },
  kilometers: { group: "length", factor: 1000, label: "km" },
  in: { group: "length", factor: 0.0254, label: "in" },
  inch: { group: "length", factor: 0.0254, label: "in" },
  inches: { group: "length", factor: 0.0254, label: "in" },
  ft: { group: "length", factor: 0.3048, label: "ft" },
  foot: { group: "length", factor: 0.3048, label: "ft" },
  feet: { group: "length", factor: 0.3048, label: "ft" },
  yd: { group: "length", factor: 0.9144, label: "yd" },
  yard: { group: "length", factor: 0.9144, label: "yd" },
  yards: { group: "length", factor: 0.9144, label: "yd" },
  mi: { group: "length", factor: 1609.344, label: "mi" },
  mile: { group: "length", factor: 1609.344, label: "mi" },
  miles: { group: "length", factor: 1609.344, label: "mi" },
  // mass -> grams
  mg: { group: "mass", factor: 0.001, label: "mg" },
  g: { group: "mass", factor: 1, label: "g" },
  gram: { group: "mass", factor: 1, label: "g" },
  grams: { group: "mass", factor: 1, label: "g" },
  kg: { group: "mass", factor: 1000, label: "kg" },
  kilogram: { group: "mass", factor: 1000, label: "kg" },
  kilograms: { group: "mass", factor: 1000, label: "kg" },
  oz: { group: "mass", factor: 28.349523125, label: "oz" },
  ounce: { group: "mass", factor: 28.349523125, label: "oz" },
  ounces: { group: "mass", factor: 28.349523125, label: "oz" },
  lb: { group: "mass", factor: 453.59237, label: "lb" },
  lbs: { group: "mass", factor: 453.59237, label: "lb" },
  pound: { group: "mass", factor: 453.59237, label: "lb" },
  pounds: { group: "mass", factor: 453.59237, label: "lb" },
  tonne: { group: "mass", factor: 1_000_000, label: "t" },
  tonnes: { group: "mass", factor: 1_000_000, label: "t" },
  // volume -> milliliters
  ml: { group: "volume", factor: 1, label: "mL" },
  l: { group: "volume", factor: 1000, label: "L" },
  liter: { group: "volume", factor: 1000, label: "L" },
  liters: { group: "volume", factor: 1000, label: "L" },
  litre: { group: "volume", factor: 1000, label: "L" },
  litres: { group: "volume", factor: 1000, label: "L" },
  cup: { group: "volume", factor: 236.5882365, label: "cups" },
  cups: { group: "volume", factor: 236.5882365, label: "cups" },
  gal: { group: "volume", factor: 3785.411784, label: "gal" },
  gallon: { group: "volume", factor: 3785.411784, label: "gal" },
  gallons: { group: "volume", factor: 3785.411784, label: "gal" },
  // speed -> m/s
  "m/s": { group: "speed", factor: 1, label: "m/s" },
  ms: { group: "speed", factor: 1, label: "m/s" },
  "km/h": { group: "speed", factor: 1 / 3.6, label: "km/h" },
  kmh: { group: "speed", factor: 1 / 3.6, label: "km/h" },
  kph: { group: "speed", factor: 1 / 3.6, label: "km/h" },
  mph: { group: "speed", factor: 0.44704, label: "mph" },
  knot: { group: "speed", factor: 0.514444, label: "knots" },
  knots: { group: "speed", factor: 0.514444, label: "knots" },
  // data -> bytes (binary base 1024)
  b: { group: "data", factor: 1, label: "B" },
  byte: { group: "data", factor: 1, label: "B" },
  bytes: { group: "data", factor: 1, label: "B" },
  kb: { group: "data", factor: 1024, label: "KB" },
  kilobyte: { group: "data", factor: 1024, label: "KB" },
  kilobytes: { group: "data", factor: 1024, label: "KB" },
  mb: { group: "data", factor: 1024 ** 2, label: "MB" },
  megabyte: { group: "data", factor: 1024 ** 2, label: "MB" },
  megabytes: { group: "data", factor: 1024 ** 2, label: "MB" },
  gb: { group: "data", factor: 1024 ** 3, label: "GB" },
  gigabyte: { group: "data", factor: 1024 ** 3, label: "GB" },
  gigabytes: { group: "data", factor: 1024 ** 3, label: "GB" },
  tb: { group: "data", factor: 1024 ** 4, label: "TB" },
  terabyte: { group: "data", factor: 1024 ** 4, label: "TB" },
  terabytes: { group: "data", factor: 1024 ** 4, label: "TB" },
  // time -> seconds
  sec: { group: "time", factor: 1, label: "s" },
  secs: { group: "time", factor: 1, label: "s" },
  second: { group: "time", factor: 1, label: "s" },
  seconds: { group: "time", factor: 1, label: "s" },
  min: { group: "time", factor: 60, label: "min" },
  mins: { group: "time", factor: 60, label: "min" },
  minute: { group: "time", factor: 60, label: "min" },
  minutes: { group: "time", factor: 60, label: "min" },
  hr: { group: "time", factor: 3600, label: "hr" },
  hrs: { group: "time", factor: 3600, label: "hr" },
  hour: { group: "time", factor: 3600, label: "hr" },
  hours: { group: "time", factor: 3600, label: "hr" },
  day: { group: "time", factor: 86400, label: "days" },
  days: { group: "time", factor: 86400, label: "days" },
  week: { group: "time", factor: 604800, label: "weeks" },
  weeks: { group: "time", factor: 604800, label: "weeks" },
};

function normTempUnit(u: string): "C" | "F" | "K" | null {
  const s = u.toLowerCase().replace(/^°/, "");
  if (s === "c" || s === "celsius" || s === "degc") return "C";
  if (s === "f" || s === "fahrenheit" || s === "degf") return "F";
  if (s === "k" || s === "kelvin") return "K";
  return null;
}

function tryUnitConversion(raw: string): LocalUtilityResult {
  const m =
    /^(?:convert\s+)?([+-]?\d+(?:\.\d+)?)\s*([a-zA-Z°/]+)\s+(?:to|in|into|as)\s+([a-zA-Z°/]+)$/i.exec(
      raw.trim().replace(/[?!.]+$/, ""),
    );
  if (!m) return null;

  const amount = Number(m[1]);
  const fromRaw = m[2]!;
  const toRaw = m[3]!;
  if (!Number.isFinite(amount)) return null;

  // Temperature
  const tFrom = normTempUnit(fromRaw);
  const tTo = normTempUnit(toRaw);
  if (tFrom && tTo) {
    const cVal = tFrom === "C" ? amount : tFrom === "F" ? ((amount - 32) * 5) / 9 : amount - 273.15;
    const out = tTo === "C" ? cVal : tTo === "F" ? (cVal * 9) / 5 + 32 : cVal + 273.15;
    const fmt = formatNumber(out);
    const suf = (u: "C" | "F" | "K") => (u === "K" ? "K" : `°${u}`);
    return {
      reply: `**${formatNumber(amount)} ${suf(tFrom)}** = **${fmt} ${suf(tTo)}**`,
      spoken: `${amount} degrees ${tFrom} is ${fmt} degrees ${tTo}.`,
      tag: "Local · Converter",
    };
  }

  const uFrom = LINEAR_UNITS[fromRaw.toLowerCase()];
  const uTo = LINEAR_UNITS[toRaw.toLowerCase()];
  if (uFrom && uTo && uFrom.group === uTo.group) {
    const converted = (amount * uFrom.factor) / uTo.factor;
    const fmt = formatNumber(converted);
    return {
      reply: `**${formatNumber(amount)} ${uFrom.label}** = **${fmt} ${uTo.label}**`,
      spoken: `${amount} ${uFrom.label} is ${fmt} ${uTo.label}.`,
      tag: "Local · Converter",
    };
  }

  return null;
}

// ---------------------------------------------------------------------------
// 3. Timezone Conversions & Live World Time (Intl.DateTimeFormat)
// ---------------------------------------------------------------------------

const TIMEZONES: Record<string, { iana: string; label: string }> = {
  ist: { iana: "Asia/Kolkata", label: "IST (Asia/Kolkata)" },
  india: { iana: "Asia/Kolkata", label: "IST (India)" },
  kolkata: { iana: "Asia/Kolkata", label: "IST (Kolkata)" },
  delhi: { iana: "Asia/Kolkata", label: "IST (Delhi)" },
  mumbai: { iana: "Asia/Kolkata", label: "IST (Mumbai)" },
  bangalore: { iana: "Asia/Kolkata", label: "IST (Bangalore)" },
  pst: { iana: "America/Los_Angeles", label: "PT (Los Angeles)" },
  pdt: { iana: "America/Los_Angeles", label: "PT (Los Angeles)" },
  pt: { iana: "America/Los_Angeles", label: "PT (Los Angeles)" },
  la: { iana: "America/Los_Angeles", label: "PT (Los Angeles)" },
  sf: { iana: "America/Los_Angeles", label: "PT (San Francisco)" },
  est: { iana: "America/New_York", label: "ET (New York)" },
  edt: { iana: "America/New_York", label: "ET (New York)" },
  et: { iana: "America/New_York", label: "ET (New York)" },
  nyc: { iana: "America/New_York", label: "ET (New York)" },
  newyork: { iana: "America/New_York", label: "ET (New York)" },
  cst: { iana: "America/Chicago", label: "CT (Chicago)" },
  cdt: { iana: "America/Chicago", label: "CT (Chicago)" },
  ct: { iana: "America/Chicago", label: "CT (Chicago)" },
  mst: { iana: "America/Denver", label: "MT (Denver)" },
  mdt: { iana: "America/Denver", label: "MT (Denver)" },
  mt: { iana: "America/Denver", label: "MT (Denver)" },
  utc: { iana: "UTC", label: "UTC" },
  gmt: { iana: "UTC", label: "GMT/UTC" },
  uk: { iana: "Europe/London", label: "London" },
  bst: { iana: "Europe/London", label: "London" },
  london: { iana: "Europe/London", label: "London" },
  cet: { iana: "Europe/Berlin", label: "CET (Berlin)" },
  cest: { iana: "Europe/Berlin", label: "CEST (Berlin)" },
  paris: { iana: "Europe/Paris", label: "Paris" },
  berlin: { iana: "Europe/Berlin", label: "Berlin" },
  dubai: { iana: "Asia/Dubai", label: "Dubai (GST)" },
  gst: { iana: "Asia/Dubai", label: "Dubai (GST)" },
  singapore: { iana: "Asia/Singapore", label: "Singapore (SGT)" },
  sgt: { iana: "Asia/Singapore", label: "Singapore (SGT)" },
  tokyo: { iana: "Asia/Tokyo", label: "Tokyo (JST)" },
  jst: { iana: "Asia/Tokyo", label: "Tokyo (JST)" },
  sydney: { iana: "Australia/Sydney", label: "Sydney (AET)" },
  aest: { iana: "Australia/Sydney", label: "Sydney (AET)" },
  aedt: { iana: "Australia/Sydney", label: "Sydney (AET)" },
};

function findTz(token: string) {
  return TIMEZONES[token.toLowerCase().replace(/[^a-z]/g, "")] ?? null;
}

function formatInZone(date: Date, iana: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: iana,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

/** Iteratively resolve a target wall-clock hour/minute in an IANA timezone for today. */
function wallTimeToUtc(hour24: number, minute: number, iana: string): Date {
  const now = new Date();
  let guess = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
    hour24,
    minute,
    0,
  );
  const partsFmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: iana,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  for (let pass = 0; pass < 3; pass++) {
    const parts = Object.fromEntries(
      partsFmt.formatToParts(new Date(guess)).map((p) => [p.type, p.value]),
    );
    const gh = Number(parts["hour"]) % 24;
    const gm = Number(parts["minute"]);
    const diffMin = hour24 * 60 + minute - (gh * 60 + gm);
    // Keep same-day delta within [-720, +720]
    const wrapped = diffMin > 720 ? diffMin - 1440 : diffMin < -720 ? diffMin + 1440 : diffMin;
    guess += wrapped * 60_000;
  }
  return new Date(guess);
}

function tryTimezone(raw: string): LocalUtilityResult {
  const cleaned = raw.trim().replace(/[?!.]+$/, "");

  // "what time in Tokyo" / "time in London"
  const cityNow =
    /^(?:what(?:'s| is)(?: the)?\s+)?(?:current\s+)?time(?:\s+is\s+it)?\s+in\s+([a-zA-Z\s]+)$/i.exec(
      cleaned,
    );
  if (cityNow?.[1]) {
    const tz = findTz(cityNow[1]);
    if (!tz) return null;
    const formatted = formatInZone(new Date(), tz.iana);
    return {
      reply: `**${tz.label}:** ${formatted}`,
      spoken: `In ${tz.label}, it is ${formatted}.`,
      tag: "Local · World Clock",
    };
  }

  // "IST to PST" or "convert 3:30 pm IST to EST" or "14:00 UTC in IST"
  const conv =
    /^(?:convert\s+)?(?:(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s+)?([a-zA-Z\s]+?)\s+(?:to|in|into)\s+([a-zA-Z\s]+)$/i.exec(
      cleaned,
    );
  if (!conv) return null;

  const fromTz = findTz(conv[4] ?? "");
  const toTz = findTz(conv[5] ?? "");
  if (!fromTz || !toTz) return null;

  let instant = new Date();
  if (conv[1]) {
    let hour = Number(conv[1]);
    const minute = Number(conv[2] ?? 0);
    const meridiem = conv[3]?.toLowerCase();
    if (hour > 23 || minute > 59) return null;
    if (meridiem === "pm" && hour < 12) hour += 12;
    if (meridiem === "am" && hour === 12) hour = 0;
    instant = wallTimeToUtc(hour, minute, fromTz.iana);
  }

  const fromStr = formatInZone(instant, fromTz.iana);
  const toStr = formatInZone(instant, toTz.iana);
  return {
    reply: `**${fromTz.label}:** ${fromStr}\n**${toTz.label}:** ${toStr}`,
    spoken: `${fromStr} in ${fromTz.label} is ${toStr} in ${toTz.label}.`,
    tag: "Local · Timezone",
  };
}

// ---------------------------------------------------------------------------
// 4. Currency Conversions (free keyless open.er-api + 6h localStorage cache)
// ---------------------------------------------------------------------------

const FX_CACHE_KEY = "rakz.assistant.fx.v1";
const FX_TTL_MS = 6 * 3600_000;

const CURRENCY_CODES: Record<string, string> = {
  $: "USD",
  usd: "USD",
  dollar: "USD",
  dollars: "USD",
  "₹": "INR",
  rs: "INR",
  inr: "INR",
  rupee: "INR",
  rupees: "INR",
  "€": "EUR",
  eur: "EUR",
  euro: "EUR",
  euros: "EUR",
  "£": "GBP",
  gbp: "GBP",
  pound: "GBP",
  pounds: "GBP",
  "¥": "JPY",
  jpy: "JPY",
  yen: "JPY",
  aud: "AUD",
  cad: "CAD",
  chf: "CHF",
  cny: "CNY",
  rmb: "CNY",
  sgd: "SGD",
  aed: "AED",
  sar: "SAR",
  krw: "KRW",
  hkd: "HKD",
  nzd: "NZD",
  brl: "BRL",
  mxn: "MXN",
  zar: "ZAR",
  thb: "THB",
  myr: "MYR",
  idr: "IDR",
  php: "PHP",
  vnd: "VND",
  try: "TRY",
  pln: "PLN",
};

type FxCacheEntry = { rates: Record<string, number>; updatedAt: string; fetchedAt: number };

async function getFxRate(base: string): Promise<FxCacheEntry | null> {
  try {
    const raw = localStorage.getItem(FX_CACHE_KEY);
    if (raw) {
      const store = JSON.parse(raw) as Record<string, FxCacheEntry>;
      const cached = store[base];
      if (cached && Date.now() - cached.fetchedAt < FX_TTL_MS) return cached;
    }
  } catch {
    /* ignore cache read */
  }

  try {
    const res = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(base)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      result?: string;
      time_last_update_utc?: string;
      rates?: Record<string, number>;
    };
    if (data.result !== "success" || !data.rates) return null;
    const entry: FxCacheEntry = {
      rates: data.rates,
      updatedAt: data.time_last_update_utc ?? "latest",
      fetchedAt: Date.now(),
    };
    try {
      const prev = JSON.parse(localStorage.getItem(FX_CACHE_KEY) || "{}") as Record<
        string,
        FxCacheEntry
      >;
      prev[base] = entry;
      localStorage.setItem(FX_CACHE_KEY, JSON.stringify(prev));
    } catch {
      /* ignore quota */
    }
    return entry;
  } catch {
    return null;
  }
}

async function tryCurrency(raw: string): Promise<LocalUtilityResult> {
  const cleaned = raw.trim().replace(/[?!.]+$/, "");
  const symMatch =
    /^(?:convert\s+)?([$₹€£¥])\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s+(?:to|in|into)\s+([a-zA-Z]{3}|[$₹€£¥]|dollars?|rupees?|euros?|pounds?|yen)$/i.exec(
      cleaned,
    );
  const codeMatch =
    /^(?:convert\s+)?(\d+(?:,\d{3})*(?:\.\d+)?)\s*([a-zA-Z]{2,8}|[$₹€£¥])\s+(?:to|in|into)\s+([a-zA-Z]{2,8}|[$₹€£¥])$/i.exec(
      cleaned,
    );
  const match = symMatch || codeMatch;
  if (!match) return null;

  const numStr = (symMatch ? symMatch[2] : codeMatch![1])!.replace(/,/g, "");
  const fromToken = (symMatch ? symMatch[1] : codeMatch![2])!.toLowerCase();
  const toToken = match[3]!.toLowerCase();
  const amount = Number(numStr);
  const from = CURRENCY_CODES[fromToken];
  const to = CURRENCY_CODES[toToken];
  if (!Number.isFinite(amount) || !from || !to) return null;

  if (from === to) {
    return {
      reply: `**${formatNumber(amount)} ${from}** = **${formatNumber(amount)} ${to}**`,
      spoken: `${amount} ${from}.`,
      tag: "Local · Currency",
    };
  }

  const fx = await getFxRate(from);
  const rate = fx?.rates[to];
  if (!fx || typeof rate !== "number") {
    return {
      reply: `Unable to fetch live FX rate for **${from} → ${to}** right now (offline or rate service unreachable).`,
      spoken: `Currency lookup is offline right now.`,
      tag: "Local · Currency",
    };
  }

  const converted = amount * rate;
  const formattedOut = converted.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return {
    reply: `**${formatNumber(amount)} ${from}** = **${formattedOut} ${to}**\n• Rate: \`1 ${from} = ${rate.toFixed(4)} ${to}\` (0 LLM credits)`,
    spoken: `${amount} ${from} is approximately ${formattedOut} ${to}.`,
    tag: "Local · Currency",
  };
}

/**
 * Resolves math expressions, unit conversions, timezone queries, and currency conversions
 * locally with 0 LLM API calls.
 */
export async function parseLocalUtility(raw: string): Promise<LocalUtilityResult> {
  const text = raw.trim();
  if (!text) return null;

  const tz = tryTimezone(text);
  if (tz) return tz;

  const unit = tryUnitConversion(text);
  if (unit) return unit;

  const fx = await tryCurrency(text);
  if (fx) return fx;

  const math = tryMath(text);
  if (math) return math;

  return null;
}
