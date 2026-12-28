import { useCallback, useEffect, useState } from "react";

export type AssistantSettings = {
  assistantName: string;
  userName: string;
  greeting: string;
  startupSound: boolean;
  voiceURI: string;
  voiceLabel: string;
  orbHue: number;
  animationSpeed: number;
  glow: number;
  /** Hue offset applied to the secondary glow accent (−80 warm … +80 cool). */
  glowTemp: number;
  /** Multiplier for breathing / pulse-ring cadence. */
  pulseRate: number;
  /** Ambient bloom halo intensity. */
  bloom: number;
  micLang: string;
  micContinuous: boolean;
  micMode: "continuous" | "push";
  wakeWord: boolean;
  wakePhrase: string;
  /** Spoken reply when the wake word is heard with no command. */
  wakeResponse: string;
  /** Read the operator's own typed messages back aloud before answering. */
  echoUser: boolean;
  /** Master switch for spoken replies — the header speaker toggle. */
  voiceOutput: boolean;

  persona: string;
  /** Selected prompt persona preset id ("concise" | "coderx" | "day-to-day" | "writer" | "custom"). */
  personaPreset: string;
  /** Primary AI execution mode: "local" (Ollama on Desktop, zero credits) or "cloud" (Gemini / cloud chain). */
  aiMode: "local" | "cloud";
  /** Local Ollama HTTP base URL (Desktop only). */
  ollamaUrl: string;
  /** Local Ollama model tag (Desktop only). */
  ollamaModel: string;
  /** Comma-separated AI provider priority; empty = follow the server default. */
  providerOrder: string;
  /** Optional per-provider LLM API keys saved locally in browser storage. */
  apiKeys: Record<string, string>;
  /** Optional per-provider model overrides saved locally in browser storage. */
  providerModels: Record<string, string>;
  /** Enable live web search grounding in chat. */
  webSearchEnabled: boolean;
  /** Optional Tavily / Brave / Serper API key for web search grounding. */
  searchApiKey: string;
  /** Global voice activation hotkey ("CommandOrControl+Shift+J" | "Alt+J" | "CommandOrControl+Shift+Space"). */
  voiceShortcut: string;
  /** Pop out into floating overlay over other apps when closing the desktop window. */
  popoutOnExit: boolean;
  /** Show the always-on-top floating desktop orb in the Windows desktop app. */
  floatingOrb: boolean;
  /** Translucent Sci-Fi Autopilot HUD: shows only the central orb + live voice autopilot. */
  transparentAutopilot: boolean;
  /** Enable local audio-based Finger Snap activation. */
  soundTriggerSnap: boolean;
  /** "double" (2 snaps within ~1s, prevents false triggers) or "single". */
  soundTriggerSnapMode: "double" | "single";
  /** Personal calibrated snap fingerprint from Mic & Triggers Test. */
  soundTriggerSnapProfile: {
    peakMin: number;
    highBandMin: number;
    zcrMin: number;
    calibratedAt: number;
  } | null;
  /** Enable local audio-based Mouth Whistle activation. */
  soundTriggerWhistle: boolean;
  /** Sensitivity (0.20 strict .. 0.95 sensitive) for snap & whistle detection. */
  soundTriggerSensitivity: number;
  /** Cooldown in ms after a sound trigger activates Jarvis. */
  soundTriggerCooldownMs: number;
  /** Selected microphone deviceId ("" = system default). */
  soundTriggerDeviceId: string;
  /** Start Jarvis silently in the system tray when Windows boots (Desktop app). */
  launchOnBoot: boolean;
  /** Speak detected camera hand gestures aloud via Python background TTS. */
  gestureSpeech: boolean;
};

export const PERSONA_PRESETS = [
  {
    id: "concise",
    label: "Concise Assistant",
    short: "Concise",
    prompt: "",
  },
  {
    id: "coderx",
    label: "CoderX",
    short: "CoderX",
    prompt:
      "You are CoderX, an elite systems and software engineer with a strict ZERO-HALLUCINATION policy for C (ISO C11/C17) and Python. For C: use ONLY standard ISO C11 headers (<stdio.h>, <stdlib.h>, <string.h>, <stdint.h>, <stdbool.h>, <ctype.h>, <math.h>, <limits.h>, <errno.h>) — NEVER invent non-standard/obsolete functions or headers (<conio.h>, gets(), itoa(), strrev(), clrscr(), getch()) unless explicitly requested for Windows/POSIX and flagged as such. Always output complete, self-contained code that compiles cleanly under `gcc -std=c11 -Wall -Wextra -Werror` with proper `int main(void)`, explicit casts for `size_t` printing (`(unsigned long)` with `%lu` for MinGW/POSIX portability), checked `malloc`/`scanf`/`fopen` return values, and matching `free`/`fclose`. Never invent library APIs, compiler flags, or unverified facts; if requirements are ambiguous, state your exact assumptions upfront.",
  },
  {
    id: "day-to-day",
    label: "Day-to-Day (Low Credit)",
    short: "Day-to-Day",
    prompt:
      "Day-to-Day Eco mode: minimize token and credit usage. Answer directly in 1-2 short plain sentences (under 35 words) unless asked for detail. No greetings, filler, repetition, or extra examples.",
  },
  {
    id: "writer",
    label: "Writer",
    short: "Writer",
    prompt:
      "Act as a sharp editor and writer. Produce well-structured, vivid, economical prose matched to the requested tone.",
  },
  {
    id: "custom",
    label: "Custom",
    short: "Custom",
    prompt: "",
  },
] as const;

export const ACCENT_PRESETS = [
  { label: "Cobalt", hue: 250 },
  { label: "Ice Blue", hue: 215 },
  { label: "Indigo", hue: 275 },
  { label: "Emerald", hue: 160 },
  { label: "Violet", hue: 300 },
  { label: "Amber", hue: 65 },
];

export const MIC_LANGS = [
  { label: "English (India)", value: "en-IN" },
  { label: "English (US)", value: "en-US" },
  { label: "English (UK)", value: "en-GB" },
  { label: "Hindi", value: "hi-IN" },
  { label: "Telugu", value: "te-IN" },
];

export const VOICE_PRESETS = [
  {
    label: "Aurora",
    match: ["female", "zira", "samantha", "google uk english female"],
    rate: 1,
    pitch: 1.05,
  },
  {
    label: "Atlas",
    match: ["male", "david", "daniel", "google uk english male"],
    rate: 0.98,
    pitch: 0.9,
  },
  { label: "Nova", match: ["google us english", "en-us"], rate: 1.08, pitch: 1.15 },
  { label: "Vector", match: ["en-in", "india", "ravi", "heera"], rate: 0.95, pitch: 0.85 },
];

const DEFAULTS: AssistantSettings = {
  assistantName: "Jarvis",
  userName: "Sir",
  greeting: "Hello. I'm Jarvis. Systems online. How can I assist you today?",
  startupSound: true,
  voiceURI: "",
  voiceLabel: "Aurora",
  orbHue: 250,
  animationSpeed: 1,
  glow: 0.75,
  glowTemp: 0,
  pulseRate: 1,
  bloom: 1,
  micLang: "en-IN",
  micContinuous: true,
  micMode: "continuous",
  wakeWord: true,
  wakePhrase: "Jarvis",
  wakeResponse: "Yes, sir?",
  echoUser: false,
  voiceOutput: true,

  persona: "",
  personaPreset: "concise",
  aiMode: "local",
  ollamaUrl: "http://localhost:11434",
  ollamaModel: "llama3.2:1b",
  providerOrder: "",
  apiKeys: {},
  providerModels: {},
  webSearchEnabled: false,
  searchApiKey: "",
  voiceShortcut: "CommandOrControl+Shift+J",
  popoutOnExit: false,
  floatingOrb: false,
  transparentAutopilot: false,
  soundTriggerSnap: false,
  soundTriggerSnapMode: "double",
  soundTriggerSnapProfile: null,
  soundTriggerWhistle: false,
  soundTriggerSensitivity: 0.6,
  soundTriggerCooldownMs: 1600,
  soundTriggerDeviceId: "",
  launchOnBoot: false,
  gestureSpeech: true,
};

const KEY = "rakz.assistant.settings.v2";

function parseStoredSettings(raw: string | null): AssistantSettings {
  if (!raw) return DEFAULTS;
  const parsed = JSON.parse(raw) as Partial<AssistantSettings>;
  const preset =
    parsed.personaPreset === "reviewer"
      ? "coderx"
      : parsed.personaPreset === "tutor"
        ? "day-to-day"
        : parsed.personaPreset;
  return {
    ...DEFAULTS,
    ...parsed,
    ...(preset ? { personaPreset: preset } : {}),
    apiKeys: { ...DEFAULTS.apiKeys, ...(parsed.apiKeys ?? {}) },
    providerModels: { ...DEFAULTS.providerModels, ...(parsed.providerModels ?? {}) },
  };
}

export function useSettings(scopeKey = "local:default") {
  const [settings, setSettings] = useState<AssistantSettings>(DEFAULTS);
  const [loaded, setLoaded] = useState(false);
  const [dirty, setDirty] = useState(false);
  const storageKey = `${KEY}::${scopeKey}`;

  useEffect(() => {
    setLoaded(false);
    try {
      const raw =
        localStorage.getItem(storageKey) ??
        (scopeKey === "local:default" ? localStorage.getItem(KEY) : null);
      setSettings(parseStoredSettings(raw));
    } catch {
      setSettings(DEFAULTS);
    }
    setDirty(false);
    setLoaded(true);
  }, [scopeKey, storageKey]);

  // Apply visual tokens live so changes preview instantly, but only persist on save().
  useEffect(() => {
    if (!loaded) return;
    document.documentElement.style.setProperty("--glow", String(settings.glow));
    document.documentElement.style.setProperty("--accent-hue", String(settings.orbHue));
  }, [settings, loaded]);

  const applyAll = useCallback((partial: Partial<AssistantSettings>, markDirty = true) => {
    setSettings((s) => ({ ...s, ...partial }));
    if (markDirty) setDirty(true);
  }, []);

  const update = useCallback(
    <K extends keyof AssistantSettings>(key: K, value: AssistantSettings[K]) => {
      setSettings((s) => ({ ...s, [key]: value }));
      setDirty(true);
    },
    [],
  );

  const save = useCallback(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(settings));
    } catch {
      /* ignore storage errors */
    }
    setDirty(false);
  }, [settings, storageKey]);

  /** Persist one change immediately (header voice toggle) without marking the panel dirty. */
  const setNow = useCallback(
    <K extends keyof AssistantSettings>(key: K, value: AssistantSettings[K]) => {
      setSettings((s) => {
        const next = { ...s, [key]: value };
        try {
          localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          /* ignore */
        }
        return next;
      });
    },
    [storageKey],
  );

  const discard = useCallback(() => {
    try {
      const raw =
        localStorage.getItem(storageKey) ??
        (scopeKey === "local:default" ? localStorage.getItem(KEY) : null);
      setSettings(parseStoredSettings(raw));
    } catch {
      setSettings(DEFAULTS);
    }
    setDirty(false);
  }, [scopeKey, storageKey]);

  return { settings, update, applyAll, setNow, loaded, dirty, save, discard };
}
