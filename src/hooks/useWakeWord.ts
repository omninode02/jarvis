import { useEffect, useRef, useState } from "react";
import { acquireMic, micOwner, releaseMic } from "@/lib/mic-arbiter";

interface WakeSpeechAlternative {
  transcript: string;
}

interface WakeSpeechResult {
  readonly length: number;
  [index: number]: WakeSpeechAlternative | undefined;
}

interface WakeSpeechResultEvent {
  readonly resultIndex: number;
  readonly results: {
    readonly length: number;
    [index: number]: WakeSpeechResult | undefined;
  };
}

interface WakeSpeechErrorEvent {
  readonly error?: string;
}

interface WakeSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: WakeSpeechResultEvent) => void) | null;
  onerror: ((e: WakeSpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type WakeSpeechWindow = Window & {
  SpeechRecognition?: new () => WakeSpeechRecognition;
  webkitSpeechRecognition?: new () => WakeSpeechRecognition;
  jarvisDesktop?: { isDesktop?: boolean };
};

type WakeOptions = {
  /** Master switch from settings. */
  enabled: boolean;
  /** Wake phrase, e.g. "jarvis" or "hey jarvis". */
  phrase: string;
  lang?: string;
  /** Suspend while the main recogniser / speech synthesis owns the mic. */
  paused?: boolean;
  /** Fires on detection; `command` holds anything spoken after the wake phrase. */
  onWake: (command: string) => void;
  onError?: (message: string) => void;
};

function normalise(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Speech engines frequently mis-transcribe "Jarvis". Map common mishearings
 * onto the real wake word so detection doesn't silently miss.
 */
const MISHEARD: Record<string, string[]> = {
  jarvis: [
    "jarvice",
    "jarves",
    "jarvus",
    "jarvis",
    "travis",
    "service",
    "jervis",
    "javis",
    "charvis",
  ],
};

function fuzzyVariants(phrase: string): string[] {
  const words = normalise(phrase).split(" ").filter(Boolean);
  const last = words[words.length - 1] ?? "";
  const swaps = MISHEARD[last] ?? [];
  const out = new Set<string>();
  for (const swap of swaps) {
    out.add([...words.slice(0, -1), swap].join(" "));
  }
  return [...out].filter(Boolean);
}

/**
 * Always-on wake word listener ("Hey Jarvis"). Runs its own lightweight
 * recogniser so the main dictation session stays untouched, and steps aside
 * whenever the assistant is speaking or actively listening.
 */
export function useWakeWord({
  enabled,
  phrase,
  lang = "en-IN",
  paused = false,
  onWake,
  onError,
}: WakeOptions) {
  const [armed, setArmed] = useState(false);
  const [heard, setHeard] = useState(false);
  const cbRef = useRef({ onWake, onError });
  cbRef.current = { onWake, onError };
  const phraseRef = useRef(phrase);
  phraseRef.current = phrase;

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!enabled || paused) {
      setArmed(false);
      return;
    }
    const w = window as WakeSpeechWindow;
    // Electron builds lack Google Chrome's proprietary Web Speech key; disable wake word
    // silently so desktop users aren't spammed with speech-service errors.
    if (w.jarvisDesktop?.isDesktop) {
      setArmed(false);
      return;
    }
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      setArmed(false);
      return;
    }

    let alive = true;
    let restart: ReturnType<typeof setTimeout> | null = null;
    let failures = 0;
    const recog = new SR();
    recog.lang = lang;
    recog.continuous = true;
    recog.interimResults = true;
    recog.maxAlternatives = 3;

    const hardStop = () => {
      alive = false;
      if (restart) clearTimeout(restart);
      try {
        recog.abort();
      } catch {
        /* ignore */
      }
      setArmed(false);
    };

    const check = (raw: string) => {
      const text = normalise(raw);
      const base = normalise(phraseRef.current);
      const variants = [
        normalise(`hey ${base}`),
        normalise(`ok ${base}`),
        base,
        // Fuzzy mishearings of the wake word itself.
        ...fuzzyVariants(`hey ${base}`),
        ...fuzzyVariants(base),
      ];
      for (const variant of variants) {
        if (!variant) continue;
        const at = text.indexOf(variant);
        if (at === -1) continue;
        // Command = whatever follows the matched wake phrase.
        const command = text
          .slice(at + variant.length)
          .replace(/^[\s,.!?:;-]+/, "")
          .trim();
        alive = false;
        setHeard(true);
        setTimeout(() => setHeard(false), 1200);
        try {
          recog.stop();
        } catch {
          /* ignore */
        }
        releaseMic("wake");
        cbRef.current.onWake(command);
        return true;
      }
      return false;
    };

    recog.onresult = (e: WakeSpeechResultEvent) => {
      if (
        typeof window !== "undefined" &&
        "speechSynthesis" in window &&
        (window.speechSynthesis.speaking || window.speechSynthesis.pending)
      ) {
        return;
      }
      failures = 0;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const result = e.results[i];
        if (!result) continue;
        // Check EVERY alternative, not just the top guess — the wake word is
        // often the 2nd or 3rd hypothesis behind a mishearing.
        for (let a = 0; a < result.length; a++) {
          const text = result[a]?.transcript ?? "";
          if (!text.trim()) continue;
          // Interim results let the wake word land without waiting for silence.
          if (check(text)) return;
        }
      }
    };

    recog.onerror = (e: WakeSpeechErrorEvent) => {
      const err = e?.error;
      if (err === "not-allowed" || err === "service-not-allowed") {
        alive = false;
        setArmed(false);
        releaseMic("wake");
        cbRef.current.onError?.("Microphone permission denied — wake word disabled.");
        return;
      }
      // no-speech / aborted / audio-capture / network: back off and retry.
      if (err !== "no-speech") failures += 1;
    };

    recog.onend = () => {
      setArmed(false);
      if (!alive) {
        releaseMic("wake");
        return;
      }
      // Exponential-ish backoff avoids the tight restart loop that made Chrome
      // drop the mic entirely after a few cycles.
      const wait = Math.min(400 + failures * 600, 5000);
      restart = setTimeout(() => {
        if (!alive) return;
        void start();
      }, wait);
    };

    const start = async () => {
      if (!alive) return;
      if (
        typeof window !== "undefined" &&
        "speechSynthesis" in window &&
        (window.speechSynthesis.speaking || window.speechSynthesis.pending)
      ) {
        restart = setTimeout(() => void start(), 600);
        return;
      }
      // Never steal the mic from an active dictation session.
      const owner = micOwner();
      if (owner && owner !== "wake") {
        restart = setTimeout(() => void start(), 800);
        return;
      }
      await acquireMic("wake", hardStop);
      if (!alive) {
        releaseMic("wake");
        return;
      }
      try {
        recog.start();
        setArmed(true);
      } catch {
        // Already starting/running — let onend drive the next attempt.
      }
    };

    void start();

    return () => {
      alive = false;
      if (restart) clearTimeout(restart);
      try {
        recog.abort();
      } catch {
        /* ignore */
      }
      releaseMic("wake");
      setArmed(false);
    };
  }, [enabled, paused, lang]);

  return { armed, heard };
}
