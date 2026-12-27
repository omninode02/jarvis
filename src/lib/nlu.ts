export type SpeechNuance =
  | "urgent"
  | "confused"
  | "detailed"
  | "casual"
  | "followup"
  | "neutral";

export type NluResult = {
  /** Original user utterance trimmed. */
  raw: string;
  /** Cleaned command string with conversational fillers and polite prefixes stripped. */
  commandText: string;
  /** Detected emotional / conversational nuance for LLM adaptation. */
  nuance: SpeechNuance;
  /** Guidance string for the LLM system prompt when nuance is non-neutral. */
  nuanceHint: string;
};

const POLITE_PREFIXES = [
  /^(?:hey|hi|hello|yo|ok|okay)\s+(?:jarvis|assistant)[,.:!\s]+/i,
  /^(?:jarvis|assistant)[,.:!\s]+/i,
  /^(?:um+|uh+|erm+|hmm+|well|so|actually|basically|literally)[,.\s]+/i,
  /^(?:please|kindly)\s+/i,
  /^(?:can|could|would|will)\s+you\s+(?:please\s+)?(?:just\s+)?/i,
  /^(?:i\s+(?:want|need|would\s+like)\s+you\s+to)\s+/i,
  /^(?:go\s+ahead\s+and|please\s+go\s+ahead\s+and)\s+/i,
  /^(?:could\s+you\s+help\s+me\s+(?:to\s+)?|help\s+me\s+(?:to\s+)?)/i,
];

const POLITE_SUFFIXES = [
  /\s+(?:for\s+me|right\s+now|asap|please|thanks|thank\s+you)[.!?]*$/i,
];

/**
 * Strips spoken filler words, politeness wrappers, and resolves simple pronoun
 * references (e.g. "on it" / "there") to the active site or topic.
 */
export function normalizeUtterance(
  raw: string,
  context?: { assistantName?: string; activeSiteLabel?: string | null },
): string {
  let text = raw.trim().replace(/\s+/g, " ");
  if (!text) return "";

  if (context?.assistantName) {
    const escaped = context.assistantName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    text = text.replace(
      new RegExp(`^(?:(?:hey|hi|hello|ok|okay)\\s+)?${escaped}[,.:!\\s]+`, "i"),
      "",
    );
  }

  // Strip stacked conversational openers (e.g. "Um, hey Jarvis, could you please...")
  for (let pass = 0; pass < 4; pass++) {
    const before = text;
    for (const pattern of POLITE_PREFIXES) {
      text = text.replace(pattern, "").trim();
    }
    if (text === before) break;
  }

  for (const suffix of POLITE_SUFFIXES) {
    text = text.replace(suffix, "").trim();
  }

  // Resolve contextual pronoun references like "search cats on it" -> "search cats on YouTube"
  if (context?.activeSiteLabel) {
    text = text.replace(
      /\b(?:on|in)\s+(?:it|there|that\s+(?:app|site|tab|page))\b/gi,
      `on ${context.activeSiteLabel}`,
    );
  }

  return text || raw.trim();
}

/**
 * Infers subtle conversational nuance from phrasing, punctuation, and follow-up cues
 * so the AI adapts its tone, depth, and directness to the user.
 */
export function detectSpeechNuance(raw: string): {
  nuance: SpeechNuance;
  hint: string;
} {
  const lower = raw.trim().toLowerCase();
  if (!lower) return { nuance: "neutral", hint: "" };

  if (
    /\b(?:quick|quickly|fast|asap|urgent|hurry|in\s+a\s+rush|tldr|tl;dr|short\s+answer|briefly)\b/.test(
      lower,
    )
  ) {
    return {
      nuance: "urgent",
      hint: "User wants a fast, direct, ultra-concise answer with zero fluff.",
    };
  }

  if (
    /\b(?:confused|don'?t\s+get\s+it|don'?t\s+understand|makes?\s+no\s+sense|eli5|like\s+i'?m\s+5|simpler|simple\s+terms|what\s+do\s+you\s+mean|lost\s+me)\b/.test(
      lower,
    )
  ) {
    return {
      nuance: "confused",
      hint: "User needs a clear, plain-language explanation with a simple concrete example.",
    };
  }

  if (
    /\b(?:in\s+detail|deep\s+dive|explain\s+thoroughly|step\s+by\s+step|walk\s+me\s+through|why\s+exactly|comprehensive)\b/.test(
      lower,
    )
  ) {
    return {
      nuance: "detailed",
      hint: "User wants a structured, thorough explanation rather than a one-liner.",
    };
  }

  if (
    /^(?:and\s+|also\s+|what\s+about\s+|how\s+about\s+|why\s*\??$|really\s*\??$|Wait,?\s+|actually\s+)/i.test(
      lower,
    ) ||
    (/\b(?:that|those|this|it|them|the\s+first\s+one|the\s+second\s+one|previous)\b/.test(lower) &&
      lower.split(/\s+/).length <= 12)
  ) {
    return {
      nuance: "followup",
      hint: "This is a contextual follow-up referring to the immediately preceding turn—stay anchored to that topic.",
    };
  }

  if (/\b(?:hey|yo|bro|buddy|cool|awesome|thanks|thank\s+you|haha|lol)\b/.test(lower)) {
    return {
      nuance: "casual",
      hint: "User is speaking casually—match a warm, natural conversational tone.",
    };
  }

  return { nuance: "neutral", hint: "" };
}

export function analyzeUtterance(
  raw: string,
  context?: { assistantName?: string; activeSiteLabel?: string | null },
): NluResult {
  const commandText = normalizeUtterance(raw, context);
  const { nuance, hint } = detectSpeechNuance(raw);
  return {
    raw: raw.trim(),
    commandText,
    nuance,
    nuanceHint: hint,
  };
}
