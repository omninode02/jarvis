import { useCallback, useEffect, useRef, useState } from "react";
import { acquireMic, releaseMic } from "@/lib/mic-arbiter";

export type OrbState = "idle" | "listening" | "thinking" | "speaking";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionAlternativeLike | undefined;
}

interface SpeechRecognitionResultEventLike {
  readonly resultIndex: number;
  readonly results: {
    readonly length: number;
    [index: number]: SpeechRecognitionResultLike | undefined;
  };
}

interface SpeechRecognitionErrorEventLike {
  readonly error?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SpeechRecognitionResultEventLike) => void) | null;
  onerror: ((e: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  webkitAudioContext?: typeof AudioContext;
  jarvisDesktop?: {
    isDesktop?: boolean;
    transcribeLocal?: (payload: {
      audioBase64: string;
      lang?: string;
    }) => Promise<{ ok: boolean; text?: string; error?: string }>;
  };
};

type VoiceOptions = {
  voiceURI: string;
  lang?: string;
  continuous?: boolean;
  apiKeys?: Record<string, string> | undefined;
  onError?: (message: string) => void;
  onInterim?: (text: string) => void;
};

const ECHO_COOLDOWN_MS = 450;
const ECHO_HISTORY_TTL_MS = 20_000;

function normalizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function isEchoMatch(
  heard: string,
  recent: Array<{ text: string; words: string[]; at: number }>,
): boolean {
  const now = Date.now();
  const heardWords = normalizeWords(heard);
  if (heardWords.length < 2) return false;
  const heardJoined = heardWords.join(" ");

  for (const item of recent) {
    if (now - item.at > ECHO_HISTORY_TTL_MS) continue;
    if (item.text.includes(heardJoined)) return true;
    const itemSet = new Set(item.words);
    let overlap = 0;
    for (const w of heardWords) {
      if (itemSet.has(w)) overlap += 1;
    }
    if (overlap / heardWords.length >= 0.72) return true;
  }
  return false;
}

function ttsBusy(): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  return window.speechSynthesis.speaking || window.speechSynthesis.pending;
}

function detectLiveMicSupport(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as SpeechWindow;
  const hasWebSpeech = Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
  const hasMediaRecorder =
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== "undefined";
  return hasWebSpeech || hasMediaRecorder;
}

/** Browser speech synthesis + robust recognition with echo prevention and real mic metering. */
export function useVoice({
  voiceURI,
  lang = "en-IN",
  continuous = true,
  apiKeys,
  onError,
  onInterim,
}: VoiceOptions) {
  const [supported, setSupported] = useState(false);
  const [micSupported, setMicSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [level, setLevel] = useState(0);

  const recogRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaChunksRef = useRef<BlobPart[]>([]);
  const forceRecorderRef = useRef(false);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const maxRecordTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heardSpeechRef = useRef(false);
  const wantListeningRef = useRef(false);
  const pausedForSpeechRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const echoCooldownUntilRef = useRef(0);
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const endCheckTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recentSpokenRef = useRef<Array<{ text: string; words: string[]; at: number }>>([]);

  const rafRef = useRef<number | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const resultRef = useRef<((t: string) => void) | null>(null);
  const apiKeysRef = useRef(apiKeys);
  apiKeysRef.current = apiKeys;
  const cbRef = useRef({ onError, onInterim });
  cbRef.current = { onError, onInterim };
  const startRecogRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (typeof window === "undefined") return;
    setSupported("speechSynthesis" in window);
    const w = window as SpeechWindow;
    const hasWebSpeech = Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
    const hasMediaRecorder =
      typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== "undefined";
    // Stock Electron builds expose webkitSpeechRecognition without Google's cloud key,
    // so prefer MediaRecorder + /api/transcribe on desktop.
    if (w.jarvisDesktop?.isDesktop) {
      forceRecorderRef.current = true;
    }
    setMicSupported(hasWebSpeech || hasMediaRecorder);
  }, []);

  const stopMeter = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (maxRecordTimerRef.current) {
      clearTimeout(maxRecordTimerRef.current);
      maxRecordTimerRef.current = null;
    }
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
    setLevel(0);
  }, []);

  /** Real mic amplitude via WebAudio so the orb reacts to the actual voice and drives desktop VAD. */
  const startMeter = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      streamRef.current = stream;
      const Ctx = window.AudioContext ?? (window as SpeechWindow).webkitAudioContext;
      if (!Ctx) throw new Error("AudioContext unavailable");
      const ctx: AudioContext = new Ctx();
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }
      ctxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      let ambientFloor = 0.004;
      let lastMeterAt = 0;
      let lastLevelEmitAt = 0;
      const tick = (now = performance.now()) => {
        if (now - lastMeterAt < 45) {
          rafRef.current = requestAnimationFrame(tick);
          return;
        }
        lastMeterAt = now;
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i]! - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / data.length);
        if (now - lastLevelEmitAt >= 85) {
          lastLevelEmitAt = now;
          setLevel((prev) => {
            const next = prev * 0.6 + Math.min(1, rms * 6) * 0.4;
            return Math.abs(next - prev) < 0.03 ? prev : next;
          });
        }

        const rec = mediaRecorderRef.current;
        if (rec && rec.state === "recording") {
          const speechThreshold = Math.max(0.0045, ambientFloor * 1.8);
          if (rms > speechThreshold) {
            heardSpeechRef.current = true;
            if (silenceTimerRef.current) {
              clearTimeout(silenceTimerRef.current);
              silenceTimerRef.current = null;
            }
          } else {
            ambientFloor = Math.min(0.02, Math.max(0.0025, ambientFloor * 0.96 + rms * 0.04));
            if (heardSpeechRef.current && !silenceTimerRef.current) {
              silenceTimerRef.current = setTimeout(() => {
                silenceTimerRef.current = null;
                if (mediaRecorderRef.current?.state === "recording") {
                  mediaRecorderRef.current.stop();
                }
              }, 900);
            }
          }
        }

        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
      return true;
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      const msg =
        name === "NotFoundError" || name === "DevicesNotFoundError"
          ? "No microphone hardware detected. Check your Windows audio input."
          : "Microphone access denied. Allow mic permission in Windows and app settings.";
      cbRef.current.onError?.(msg);
      return false;
    }
  }, []);

  const scheduleResumeAfterSpeech = useCallback((delayMs = ECHO_COOLDOWN_MS) => {
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = setTimeout(() => {
      resumeTimerRef.current = null;
      if (isSpeakingRef.current || ttsBusy()) {
        scheduleResumeAfterSpeech(300);
        return;
      }
      if (pausedForSpeechRef.current && wantListeningRef.current) {
        pausedForSpeechRef.current = false;
        startRecogRef.current();
      }
    }, delayMs);
  }, []);

  const pauseRecognitionForSpeech = useCallback(() => {
    if (resumeTimerRef.current) {
      clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
    if (endCheckTimerRef.current) {
      clearTimeout(endCheckTimerRef.current);
      endCheckTimerRef.current = null;
    }
    isSpeakingRef.current = true;
    setSpeaking(true);

    if (wantListeningRef.current && recogRef.current) {
      pausedForSpeechRef.current = true;
      try {
        recogRef.current.abort?.();
      } catch {
        try {
          recogRef.current.stop?.();
        } catch {
          /* ignore */
        }
      }
      recogRef.current = null;
      setListening(false);
      stopMeter();
    }
  }, [stopMeter]);

  const finishSpeechIfIdle = useCallback(() => {
    if (endCheckTimerRef.current) clearTimeout(endCheckTimerRef.current);
    endCheckTimerRef.current = setTimeout(() => {
      endCheckTimerRef.current = null;
      if (ttsBusy()) {
        finishSpeechIfIdle();
        return;
      }
      isSpeakingRef.current = false;
      echoCooldownUntilRef.current = Date.now() + ECHO_COOLDOWN_MS;
      setSpeaking(false);
      if (pausedForSpeechRef.current && wantListeningRef.current) {
        scheduleResumeAfterSpeech(ECHO_COOLDOWN_MS);
      }
    }, 120);
  }, [scheduleResumeAfterSpeech]);

  const stopSpeaking = useCallback(() => {
    if (resumeTimerRef.current) {
      clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
    if (endCheckTimerRef.current) {
      clearTimeout(endCheckTimerRef.current);
      endCheckTimerRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    isSpeakingRef.current = false;
    echoCooldownUntilRef.current = Date.now() + 300;
    setSpeaking(false);
    if (pausedForSpeechRef.current && wantListeningRef.current) {
      scheduleResumeAfterSpeech(350);
    }
  }, [scheduleResumeAfterSpeech]);

  const rememberSpoken = useCallback((text: string) => {
    const words = normalizeWords(text);
    if (words.length === 0) return;
    const now = Date.now();
    recentSpokenRef.current = [
      ...recentSpokenRef.current.filter((item) => now - item.at < ECHO_HISTORY_TTL_MS).slice(-9),
      { text: words.join(" "), words, at: now },
    ];
  }, []);

  const utterFor = useCallback(
    (text: string, overrideVoiceURI?: string) => {
      const clean = text.replace(/[•*_#`]/g, " ").slice(0, 600);
      rememberSpoken(clean);
      const utter = new SpeechSynthesisUtterance(clean);
      const voices = window.speechSynthesis.getVoices();
      const targetURI = overrideVoiceURI ?? voiceURI;
      const chosen = voices.find((v) => v.voiceURI === targetURI);
      if (chosen) utter.voice = chosen;
      utter.lang = chosen?.lang ?? lang;
      utter.rate = 1.02;
      utter.pitch = 1;
      utter.onstart = () => {
        isSpeakingRef.current = true;
        setSpeaking(true);
      };
      utter.onend = () => finishSpeechIfIdle();
      utter.onerror = () => finishSpeechIfIdle();
      return utter;
    },
    [voiceURI, lang, rememberSpoken, finishSpeechIfIdle],
  );

  const speak = useCallback(
    (text: string, overrideVoiceURI?: string) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      if (!text.trim()) return;
      const synth = window.speechSynthesis;
      isSpeakingRef.current = true;
      setSpeaking(true);
      pauseRecognitionForSpeech();
      if (synth.paused) {
        try {
          synth.resume();
        } catch {
          /* ignore */
        }
      }
      const utter = utterFor(text, overrideVoiceURI);
      if (synth.speaking || synth.pending) {
        synth.cancel();
        setTimeout(() => {
          if (isSpeakingRef.current) synth.speak(utter);
        }, 30);
      } else {
        synth.speak(utter);
      }
    },
    [pauseRecognitionForSpeech, utterFor],
  );

  /** Appends to the speech queue without cutting off what is already playing —
   *  lets the assistant start talking while the reply is still streaming in. */
  const speakQueued = useCallback(
    (text: string) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      if (!text.trim()) return;
      isSpeakingRef.current = true;
      setSpeaking(true);
      pauseRecognitionForSpeech();
      window.speechSynthesis.speak(utterFor(text));
    },
    [pauseRecognitionForSpeech, utterFor],
  );

  const stopListening = useCallback(() => {
    wantListeningRef.current = false;
    pausedForSpeechRef.current = false;
    if (resumeTimerRef.current) {
      clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (maxRecordTimerRef.current) {
      clearTimeout(maxRecordTimerRef.current);
      maxRecordTimerRef.current = null;
    }
    if (mediaRecorderRef.current?.state === "recording") {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        /* ignore */
      }
      // onstop handler will release the stream after encoding/transcribing.
      setListening(false);
      return;
    }
    try {
      recogRef.current?.stop();
    } catch {
      /* ignore */
    }
    recogRef.current = null;
    setListening(false);
    stopMeter();
    releaseMic("dictation");
  }, [stopMeter]);

  const createRecognizer = useCallback(() => {
    const w = window as SpeechWindow;
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) return null;
    const recog = new SR();
    recog.lang = lang;
    recog.continuous = continuous;
    recog.interimResults = true;
    recog.maxAlternatives = 3;

    recog.onresult = (e: SpeechRecognitionResultEventLike) => {
      // Ignore any audio captured while Jarvis is speaking or within acoustic echo cooldown.
      if (isSpeakingRef.current || ttsBusy() || Date.now() < echoCooldownUntilRef.current) {
        return;
      }

      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const result = e.results[i];
        const text = (result?.[0]?.transcript ?? "").trim();
        if (!text) continue;
        if (isEchoMatch(text, recentSpokenRef.current)) continue;
        if (result?.isFinal) {
          resultRef.current?.(text);
        } else {
          interim += ` ${text}`;
        }
      }
      if (interim.trim()) cbRef.current.onInterim?.(interim.trim());
    };

    recog.onerror = (e: SpeechRecognitionErrorEventLike) => {
      const err = e?.error;
      if (err === "no-speech" || err === "aborted") return; // benign, onend restarts
      if (err === "not-allowed" || err === "service-not-allowed" || err === "network") {
        // In Electron or restricted browsers, Web Speech API fails with network/service-not-allowed.
        // Fall back seamlessly to MediaRecorder -> /api/transcribe.
        forceRecorderRef.current = true;
        try {
          recog.abort?.();
        } catch {
          /* ignore */
        }
        recogRef.current = null;
        if (wantListeningRef.current) {
          void startRecogRef.current();
          return;
        }
        if (err === "not-allowed") {
          wantListeningRef.current = false;
          pausedForSpeechRef.current = false;
          cbRef.current.onError?.(
            "Microphone permission denied. Enable it in your system settings.",
          );
        }
      } else if (err === "audio-capture") {
        wantListeningRef.current = false;
        pausedForSpeechRef.current = false;
        cbRef.current.onError?.("No microphone detected.");
      }
    };

    recog.onend = () => {
      // Do not restart while Jarvis is speaking or paused for TTS echo protection.
      if (pausedForSpeechRef.current || isSpeakingRef.current || ttsBusy()) {
        setListening(false);
        stopMeter();
        return;
      }
      // Chrome ends the session on silence — restart while the user wants to listen.
      if (wantListeningRef.current) {
        setTimeout(() => {
          if (
            !wantListeningRef.current ||
            pausedForSpeechRef.current ||
            isSpeakingRef.current ||
            ttsBusy()
          ) {
            return;
          }
          try {
            recog.start();
          } catch {
            /* already started */
          }
        }, 250);
        return;
      }
      setListening(false);
      stopMeter();
    };

    return recog;
  }, [continuous, lang, stopMeter]);

  const startMediaRecorderSession = useCallback(async () => {
    if (typeof MediaRecorder === "undefined" || !streamRef.current) return false;
    const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
      ? "audio/webm;codecs=opus"
      : MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "";

    let recorder: MediaRecorder;
    try {
      recorder = mimeType
        ? new MediaRecorder(streamRef.current, { mimeType, audioBitsPerSecond: 32000 })
        : new MediaRecorder(streamRef.current);
    } catch {
      cbRef.current.onError?.("Audio recording is unsupported on this device.");
      stopMeter();
      releaseMic("dictation");
      return false;
    }

    mediaChunksRef.current = [];
    heardSpeechRef.current = false;
    mediaRecorderRef.current = recorder;

    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) mediaChunksRef.current.push(ev.data);
    };

    recorder.onstop = () => {
      const chunks = mediaChunksRef.current;
      mediaChunksRef.current = [];
      mediaRecorderRef.current = null;
      wantListeningRef.current = false;
      setListening(false);
      stopMeter();
      releaseMic("dictation");

      const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
      if (blob.size < 400 || (!heardSpeechRef.current && blob.size < 1500)) {
        cbRef.current.onInterim?.("");
        return;
      }

      cbRef.current.onInterim?.("Transcribing…");
      const w = window as SpeechWindow;
      if (w.jarvisDesktop?.transcribeLocal) {
        void blob
          .arrayBuffer()
          .then(async (buf) => {
            const bytes = new Uint8Array(buf);
            let binary = "";
            for (let i = 0; i < bytes.length; i += 0x8000) {
              binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
            }
            const res = await w.jarvisDesktop!.transcribeLocal!({
              audioBase64: btoa(binary),
              lang,
            });
            if (res.ok) {
              const transcript = (res.text ?? "").trim();
              if (transcript) {
                if (!isEchoMatch(transcript, recentSpokenRef.current)) {
                  resultRef.current?.(transcript);
                }
                cbRef.current.onInterim?.("");
              } else {
                cbRef.current.onInterim?.("Didn't catch that — try speaking closer");
                setTimeout(() => cbRef.current.onInterim?.(""), 1800);
              }
              return;
            }
            cbRef.current.onError?.(res.error || "Local Whisper transcription failed.");
            cbRef.current.onInterim?.("");
          })
          .catch(() => {
            cbRef.current.onError?.("Local Whisper transcription failed.");
            cbRef.current.onInterim?.("");
          });
        return;
      }

      const form = new FormData();
      form.append("audio", blob, "voice.webm");
      form.append("lang", lang);
      if (apiKeysRef.current?.["groq"]) form.append("groqKey", apiKeysRef.current["groq"]);
      if (apiKeysRef.current?.["openai"]) form.append("openaiKey", apiKeysRef.current["openai"]);
      if (apiKeysRef.current?.["gemini"]) form.append("geminiKey", apiKeysRef.current["gemini"]);
      if (apiKeysRef.current?.["openrouter"]) {
        form.append("openrouterKey", apiKeysRef.current["openrouter"]);
      }

      void fetch("/api/transcribe", { method: "POST", body: form })
        .then(async (res) => {
          const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
          if (!res.ok) {
            cbRef.current.onError?.(
              data.error ||
                "Voice transcription failed. Add any supported API key (Gemini, Groq, OpenRouter, or OpenAI) in Settings -> AI & Keys.",
            );
            cbRef.current.onInterim?.("");
            return;
          }
          const text = (data.text ?? "").trim();
          cbRef.current.onInterim?.("");
          if (text && !isEchoMatch(text, recentSpokenRef.current)) {
            resultRef.current?.(text);
          }
        })
        .catch(() => {
          cbRef.current.onInterim?.("");
          cbRef.current.onError?.("Could not reach transcription service.");
        });
    };

    cbRef.current.onInterim?.("Listening…");
    recorder.start();
    if (maxRecordTimerRef.current) clearTimeout(maxRecordTimerRef.current);
    maxRecordTimerRef.current = setTimeout(() => {
      maxRecordTimerRef.current = null;
      if (mediaRecorderRef.current?.state === "recording") {
        mediaRecorderRef.current.stop();
      }
    }, 30000);
    setListening(true);
    return true;
  }, [lang, stopMeter]);

  const startRecognizerSession = useCallback(async () => {
    if (!wantListeningRef.current || isSpeakingRef.current || ttsBusy()) return false;
    const meterOk = await startMeter();
    if (!meterOk || !wantListeningRef.current) return false;

    const w = window as SpeechWindow;
    const hasWebSpeech = Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
    if (forceRecorderRef.current || !hasWebSpeech) {
      return startMediaRecorderSession();
    }

    const recog = createRecognizer();
    if (!recog) {
      return startMediaRecorderSession();
    }
    recogRef.current = recog;
    try {
      recog.start();
    } catch {
      await new Promise((r) => setTimeout(r, 300));
      if (!wantListeningRef.current || isSpeakingRef.current || ttsBusy()) return false;
      try {
        recog.start();
      } catch {
        return startMediaRecorderSession();
      }
    }
    setListening(true);
    return true;
  }, [createRecognizer, startMediaRecorderSession, startMeter]);

  startRecogRef.current = () => {
    void startRecognizerSession();
  };

  const startListening = useCallback(
    async (onResult: (text: string) => void) => {
      const w = window as SpeechWindow;
      const hasWebSpeech = Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
      const hasMediaRecorder =
        typeof navigator !== "undefined" &&
        Boolean(navigator.mediaDevices?.getUserMedia) &&
        typeof MediaRecorder !== "undefined";
      if (!hasWebSpeech && !hasMediaRecorder) return false;
      resultRef.current = onResult;
      pausedForSpeechRef.current = false;
      if (resumeTimerRef.current) {
        clearTimeout(resumeTimerRef.current);
        resumeTimerRef.current = null;
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      isSpeakingRef.current = false;
      setSpeaking(false);

      // Take exclusive ownership of the mic (stops the wake-word listener first).
      await acquireMic("dictation", () => {
        wantListeningRef.current = false;
        pausedForSpeechRef.current = false;
        try {
          const r = recogRef.current;
          if (r?.abort) r.abort();
          else r?.stop?.();
        } catch {
          /* ignore */
        }
        recogRef.current = null;
        setListening(false);
        stopMeter();
      });

      wantListeningRef.current = true;
      return startRecognizerSession();
    },
    [startRecognizerSession, stopMeter],
  );

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
      if (endCheckTimerRef.current) clearTimeout(endCheckTimerRef.current);
      stopListening();
    };
  }, [stopListening]);

  const isMicSupported = useCallback(
    () => micSupported || detectLiveMicSupport(),
    [micSupported],
  );

  return {
    supported,
    micSupported,
    isMicSupported,
    listening,
    speaking,
    level,
    speak,
    speakQueued,
    stopSpeaking,
    startListening,
    stopListening,
  };
}
