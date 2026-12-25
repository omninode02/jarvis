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
  webkitAudioContext?: typeof AudioContext;
  jarvisDesktop?: {
    isDesktop?: boolean;
    transcribeLocal?: (payload: {
      audioBase64: string;
      lang?: string;
    }) => Promise<{ ok: boolean; text?: string; error?: string }>;
  };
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
    let alive = true;
    let restart: ReturnType<typeof setTimeout> | null = null;

    const matchWakePhrase = (raw: string): { matched: true; command: string } | { matched: false } => {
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
        return { matched: true, command };
      }
      return { matched: false };
    };

    // Desktop Electron: use lightweight local VAD + offline Whisper STT (0 API keys).
    if (w.jarvisDesktop?.isDesktop) {
      if (
        !w.jarvisDesktop.transcribeLocal ||
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === "undefined"
      ) {
        setArmed(false);
        return;
      }

      let stream: MediaStream | null = null;
      let ctx: AudioContext | null = null;
      let rafId: number | null = null;
      let recorder: MediaRecorder | null = null;
      let silenceTimer: ReturnType<typeof setTimeout> | null = null;
      let maxCapTimer: ReturnType<typeof setTimeout> | null = null;
      let transcribing = false;

      const cleanup = () => {
        alive = false;
        if (rafId !== null) cancelAnimationFrame(rafId);
        if (silenceTimer) clearTimeout(silenceTimer);
        if (maxCapTimer) clearTimeout(maxCapTimer);
        try {
          if (recorder && recorder.state === "recording") recorder.stop();
        } catch {
          /* ignore */
        }
        stream?.getTracks().forEach((t) => t.stop());
        void ctx?.close().catch(() => {});
        releaseMic("wake");
        setArmed(false);
      };

      void (async () => {
        await acquireMic("wake", cleanup);
        if (!alive) {
          releaseMic("wake");
          return;
        }
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
          if (!alive) {
            cleanup();
            return;
          }
          const AudioCtx = window.AudioContext || w.webkitAudioContext;
          if (!AudioCtx) {
            cleanup();
            return;
          }
          ctx = new AudioCtx();
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 512;
          src.connect(analyser);
          const buf = new Uint8Array(analyser.fftSize);
          setArmed(true);

          const startClip = () => {
            if (!alive || !stream || recorder || transcribing) return;
            const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
              ? "audio/webm;codecs=opus"
              : MediaRecorder.isTypeSupported("audio/webm")
                ? "audio/webm"
                : "";
            const rec = mimeType
              ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 })
              : new MediaRecorder(stream);
            const chunks: BlobPart[] = [];
            recorder = rec;

            rec.ondataavailable = (ev) => {
              if (ev.data.size > 0) chunks.push(ev.data);
            };
            rec.onstop = () => {
              recorder = null;
              if (silenceTimer) {
                clearTimeout(silenceTimer);
                silenceTimer = null;
              }
              if (maxCapTimer) {
                clearTimeout(maxCapTimer);
                maxCapTimer = null;
              }
              if (!alive) return;
              const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
              if (blob.size < 450) return;

              transcribing = true;
              void blob
                .arrayBuffer()
                .then(async (ab) => {
                  const bytes = new Uint8Array(ab);
                  let binary = "";
                  for (let i = 0; i < bytes.length; i += 0x8000) {
                    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
                  }
                  const res = await w.jarvisDesktop?.transcribeLocal?.({
                    audioBase64: btoa(binary),
                    lang,
                  });
                  if (alive && res?.ok && res.text) {
                    const hit = matchWakePhrase(res.text);
                    if (hit.matched) {
                      setHeard(true);
                      setTimeout(() => setHeard(false), 1200);
                      cleanup();
                      cbRef.current.onWake(hit.command);
                    }
                  }
                })
                .catch(() => {})
                .finally(() => {
                  transcribing = false;
                });
            };

            rec.start();
            maxCapTimer = setTimeout(() => {
              if (recorder?.state === "recording") recorder.stop();
            }, 4200);
          };

          const tick = () => {
            if (!alive) return;
            analyser.getByteTimeDomainData(buf);
            let sum = 0;
            for (let i = 0; i < buf.length; i++) {
              const v = ((buf[i] ?? 128) - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / buf.length);
            if (rms > 0.014) {
              if (!recorder && !transcribing) startClip();
              if (silenceTimer) {
                clearTimeout(silenceTimer);
                silenceTimer = null;
              }
            } else if (recorder && recorder.state === "recording" && !silenceTimer) {
              silenceTimer = setTimeout(() => {
                silenceTimer = null;
                if (recorder?.state === "recording") recorder.stop();
              }, 550);
            }
            rafId = requestAnimationFrame(tick);
          };
          tick();
        } catch {
          cleanup();
        }
      })();

      return cleanup;
    }

    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      setArmed(false);
      return;
    }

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
      const hit = matchWakePhrase(raw);
      if (!hit.matched) return false;
      alive = false;
      setHeard(true);
      setTimeout(() => setHeard(false), 1200);
      try {
        recog.stop();
      } catch {
        /* ignore */
      }
      releaseMic("wake");
      cbRef.current.onWake(hit.command);
      return true;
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
