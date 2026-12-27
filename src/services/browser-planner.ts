export type BrowserStepType =
  | "navigate"
  | "search"
  | "type"
  | "click"
  | "scroll"
  | "back"
  | "wait"
  | "extract";

export type BrowserStep = {
  type: BrowserStepType;
  url?: string;
  target?: string;
  query?: string;
  value?: string;
  submit?: boolean;
  direction?: "up" | "down";
  amount?: number;
  ms?: number;
  description: string;
  requiresConfirmation?: boolean;
};

export type BrowserPlan = {
  label: string;
  needsSummary: boolean;
  steps: BrowserStep[];
};

export type BrowserAutomationProgress = {
  id: string;
  label: string;
  status:
    | "connecting"
    | "running"
    | "awaiting_confirmation"
    | "completed"
    | "cancelled"
    | "error";
  currentSite: string;
  currentStep: string;
  progress: number;
  totalSteps: number;
};

export type BrowserAutomationResult = {
  ok: boolean;
  cancelled?: boolean;
  url?: string;
  title?: string;
  headings?: string[];
  resultItems?: string[];
  text?: string;
  error?: string;
};

const SITE_URLS = {
  youtube: "https://www.youtube.com",
  google: "https://www.google.com",
  github: "https://github.com",
  wikipedia: "https://en.wikipedia.org",
  amazon: "https://www.amazon.in",
  reddit: "https://www.reddit.com",
  linkedin: "https://www.linkedin.com",
  stackoverflow: "https://stackoverflow.com",
} as const;

const ALLOWED_STEP_TYPES = new Set<BrowserStepType>([
  "navigate",
  "search",
  "type",
  "click",
  "scroll",
  "back",
  "wait",
  "extract",
]);

/**
 * Detects whether a user utterance is requesting interactive/multi-step browser
 * automation rather than simple URL launch or general chat.
 */
export function isBrowserAutomationRequest(raw: string): boolean {
  const lower = raw.trim().toLowerCase();
  if (!lower) return false;
  if (
    /\b(?:scroll\s+(?:down|up)|click\s+(?:on\s+)?|read\s+(?:the\s+)?(?:page|readme|results|content)|summarize\s+(?:the\s+)?(?:page|results|findings|readme)|inspect\s+(?:its\s+|the\s+)?readme|show\s+me\s+the\s+results|fill\s+(?:out\s+)?(?:the\s+)?form|go\s+back\s+on\s+(?:the\s+)?page)\b/.test(
      lower,
    )
  ) {
    return true;
  }
  if (
    /\b(?:search|look\s+up|find)\s+(?:google|youtube|github|wikipedia|amazon|reddit)\s+for\b/.test(
      lower,
    )
  ) {
    return true;
  }
  if (
    /^(?:open|launch|go\s+to)\s+(?:chrome|youtube|google|github|wikipedia|amazon|reddit)\b.*\b(?:and|then|,)\b.*\b(?:search|find|click|scroll|read|inspect|summarize|show\s+me)\b/.test(
      lower,
    )
  ) {
    return true;
  }
  return false;
}

/**
 * Deterministic 0ms planner for common multi-step browser workflows (YouTube, Google,
 * GitHub README inspection, scrolling, clicking, and page reading).
 */
export function buildDeterministicBrowserPlan(raw: string): BrowserPlan | null {
  const text = raw.trim();
  const lower = text.toLowerCase();

  // Example A: "open YouTube, search for robotics tutorials and show me the results"
  const ytMatch = lower.match(
    /(?:open\s+youtube[\s,]+(?:and\s+)?(?:search|find|look\s+up)\s+(?:for\s+)?|search\s+youtube\s+for\s+)(.+?)(?:\s+(?:and|then)\s+(?:show\s+me\s+the\s+results|summarize.*|read.*))?$/i,
  );
  if (ytMatch?.[1]) {
    const query = ytMatch[1].trim().replace(/[.!?]+$/, "");
    return {
      label: `YouTube: "${query}"`,
      needsSummary: true,
      steps: [
        { type: "navigate", url: SITE_URLS.youtube!, description: "Opening YouTube" },
        {
          type: "search",
          target: "search",
          query,
          description: `Searching YouTube for "${query}"`,
        },
        { type: "wait", ms: 900, description: "Waiting for YouTube results" },
        { type: "extract", description: "Extracting top video results" },
      ],
    };
  }

  // Example B: "search Google for the latest developments in artificial intelligence"
  const googleMatch = lower.match(
    /(?:open\s+google[\s,]+(?:and\s+)?(?:search|find|look\s+up)\s+(?:for\s+)?|search\s+google\s+for\s+)(.+?)(?:\s+(?:and|then)\s+(?:summarize.*|show\s+me.*|read.*))?$/i,
  );
  if (googleMatch?.[1]) {
    const query = googleMatch[1].trim().replace(/[.!?]+$/, "");
    return {
      label: `Google: "${query}"`,
      needsSummary: true,
      steps: [
        { type: "navigate", url: SITE_URLS.google!, description: "Opening Google" },
        {
          type: "search",
          target: "q",
          query,
          description: `Searching Google for "${query}"`,
        },
        { type: "wait", ms: 900, description: "Waiting for search results" },
        { type: "extract", description: "Reading Google search results" },
      ],
    };
  }

  // Example C: "open GitHub, navigate to my repository and inspect its README"
  if (
    /\bgithub\b/.test(lower) &&
    (/\breadme\b/.test(lower) || /\bmy\s+repo(?:sitory)?\b/.test(lower))
  ) {
    const repoMatch = text.match(/\b([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+)\b/);
    const targetUrl = repoMatch?.[1]
      ? `https://github.com/${repoMatch[1]}`
      : "https://github.com/omninode02/jarvis";
    return {
      label: `Inspect GitHub README`,
      needsSummary: true,
      steps: [
        { type: "navigate", url: targetUrl, description: `Opening ${targetUrl}` },
        { type: "wait", ms: 900, description: "Loading repository & README" },
        { type: "scroll", direction: "down", amount: 500, description: "Scrolling to README" },
        { type: "extract", description: "Extracting README contents" },
      ],
    };
  }

  // Direct scroll commands on active browser page
  const scrollMatch = lower.match(/^scroll\s+(down|up)(?:\s+(?:the\s+)?page)?$/);
  if (scrollMatch?.[1]) {
    const dir = scrollMatch[1] as "up" | "down";
    return {
      label: `Scroll ${dir}`,
      needsSummary: false,
      steps: [{ type: "scroll", direction: dir, amount: 700, description: `Scrolling ${dir}` }],
    };
  }

  // Direct click commands on active browser page
  const clickMatch = text.match(/^click\s+(?:on\s+|the\s+)?(.+)$/i);
  if (clickMatch?.[1]) {
    const target = clickMatch[1].trim().replace(/[.!?]+$/, "");
    const risky = /\b(?:submit|send|publish|buy|purchase|checkout|order|delete|confirm|pay)\b/i.test(
      target,
    );
    return {
      label: `Click "${target}"`,
      needsSummary: false,
      steps: [
        {
          type: "click",
          target,
          description: `Clicking "${target}"`,
          requiresConfirmation: risky,
        },
      ],
    };
  }

  // Read / summarize current active page
  if (/^(?:read|summarize|inspect)\s+(?:this|the)\s+(?:page|tab|screen|article)$/i.test(lower)) {
    return {
      label: "Read current page",
      needsSummary: true,
      steps: [{ type: "extract", description: "Reading active page content" }],
    };
  }

  // Navigate to explicit URL
  const urlMatch = text.match(/^(?:open|go\s+to|navigate\s+to)\s+(https?:\/\/\S+|[a-z0-9.-]+\.[a-z]{2,}\S*)$/i);
  if (urlMatch?.[1]) {
    return {
      label: `Open ${urlMatch[1]}`,
      needsSummary: false,
      steps: [{ type: "navigate", url: urlMatch[1], description: `Navigating to ${urlMatch[1]}` }],
    };
  }

  return null;
}

/**
 * Validates and sanitizes structured JSON steps returned by Ollama/Cloud AI.
 * Rejects arbitrary code or unsupported step types.
 */
export function parseStructuredBrowserPlan(
  rawJson: string,
  fallbackLabel = "Browser workflow",
): BrowserPlan | null {
  const match = rawJson.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[0]) as {
      label?: unknown;
      needsSummary?: unknown;
      steps?: Array<Record<string, unknown>>;
    };
    if (!Array.isArray(parsed.steps) || parsed.steps.length === 0) return null;
    const steps: BrowserStep[] = [];
    for (const item of parsed.steps.slice(0, 8)) {
      const type = String(item?.["type"] || "") as BrowserStepType;
      if (!ALLOWED_STEP_TYPES.has(type)) continue;
      const desc = String(item?.["description"] || `${type} step`).slice(0, 120);
      const step: BrowserStep = {
        type,
        description: desc,
      };
      if (typeof item["url"] === "string") step.url = item["url"];
      if (typeof item["target"] === "string") step.target = item["target"];
      if (typeof item["query"] === "string") step.query = item["query"];
      if (typeof item["value"] === "string") step.value = item["value"];
      if (typeof item["submit"] === "boolean") step.submit = item["submit"];
      if (item["direction"] === "up" || item["direction"] === "down") step.direction = item["direction"];
      if (typeof item["amount"] === "number") step.amount = item["amount"];
      if (typeof item["ms"] === "number") step.ms = item["ms"];
      if (
        item["requiresConfirmation"] === true ||
        (type === "click" &&
          /\b(?:submit|send|publish|buy|purchase|checkout|delete|pay)\b/i.test(
            step.target || desc,
          )) ||
        (type === "type" && step.submit === true && step.target !== "search" && step.target !== "q")
      ) {
        step.requiresConfirmation = true;
      }
      steps.push(step);
    }
    if (steps.length === 0) return null;
    return {
      label: typeof parsed.label === "string" ? parsed.label : fallbackLabel,
      needsSummary: Boolean(parsed.needsSummary ?? true),
      steps,
    };
  } catch {
    return null;
  }
}

export const BROWSER_PLANNER_SYSTEM_PROMPT = [
  "You are a browser automation planner. Convert the user's request into a strict JSON object with:",
  '{"label":"short task name","needsSummary":true,"steps":[...]}',
  "Allowed step types ONLY:",
  '- {"type":"navigate","url":"https://...","description":"..."}',
  '- {"type":"search","target":"search","query":"...","description":"..."}',
  '- {"type":"type","target":"field hint","value":"...","submit":false,"requiresConfirmation":false,"description":"..."}',
  '- {"type":"click","target":"button or link text","requiresConfirmation":false,"description":"..."}',
  '- {"type":"scroll","direction":"down","amount":650,"description":"..."}',
  '- {"type":"wait","ms":900,"description":"..."}',
  '- {"type":"extract","description":"Read page content"}',
  "Set requiresConfirmation:true before submitting forms, sending messages, publishing, or purchasing.",
  "Output ONLY valid JSON. Never output code.",
].join("\n");
