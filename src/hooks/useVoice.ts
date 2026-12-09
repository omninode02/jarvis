import { useCallback, useEffect, useRef, useState } from "react";
import { acquireMic, releaseMic } from "@/lib/mic-arbiter";

export type OrbState = "idle" | "listening" | "thinking" | "speaking";

type VoiceOptions = {
  voiceURI: string;
  lang?: string;
  continuous?: boolean;
  onError?: (message: string) => void;
  onInterim?: (text: string) => void;
};

const ECHO_COOLDOWN_MS = 750;
const ECHO_HISTORY_TTL_MS = 20_000;

function normalizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function isEchoMatch(heard: string, recent: Array<{ text: string; words: string[]; at: number }>): boolean {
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

/** Browser speech synthesis + robust recognition with echo prevention and real mic metering. */
export function useVoice({
  voiceURI,
  lang = "en-IN",
  continuous = true,
  onError,
  onInterim,
}: VoiceOptions) {
  const [supported, setSupported] = useState(false);
  const [micSupported, setMicSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [level, setLevel] = useState(0);

  const recogRef = useRef<any>(null);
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
  const cbRef = useRef({ onError, onInterim });
  cbRef.current = { onError, onInterim };
  const startRecogRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (typeof window === "undefined") return;
    setSupported("speechSynthesis" in window);
    const w = window as any;
    setMicSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
  }, []);

  const stopMeter = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
    setLevel(0);
  }, []);

  /** Real mic amplitude via WebAudio so the orb reacts to the actual voice. */
  const startMeter = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;
      const Ctx = window.AudioContext ?? (window as any).webkitAudioContext;
      const ctx: AudioContext = new Ctx();
      ctxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i]! - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / data.length);
        setLevel((prev) => prev * 0.6 + Math.min(1, rms * 6) * 0.4);
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
      return true;
    } catch {
      cbRef.current.onError?.("Microphone access blocked. Allow mic permission in your browser.");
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
    (text: string) => {
      const clean = text.replace(/[•*_#`]/g, " ").slice(0, 600);
      rememberSpoken(clean);
      const utter = new SpeechSynthesisUtterance(clean);
      const voices = window.speechSynthesis.getVoices();
      const chosen = voices.find((v) => v.voiceURI === voiceURI);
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
    (text: string) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      if (!text.trim()) return;
      pauseRecognitionForSpeech();
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterFor(text));
    },
    [pauseRecognitionForSpeech, utterFor],
  );

  /** Appends to the speech queue without cutting off what is already playing —
   *  lets the assistant start talking while the reply is still streaming in. */
  const speakQueued = useCallback(
    (text: string) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      if (!text.trim()) return;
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
    const w = window as any;
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) return null;
    const recog = new SR();
    recog.lang = lang;
    recog.continuous = continuous;
    recog.interimResults = true;
    recog.maxAlternatives = 3;

    recog.onresult = (e: any) => {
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
        if (result.isFinal) {
          resultRef.current?.(text);
        } else {
          interim += ` ${text}`;
        }
      }
      if (interim.trim()) cbRef.current.onInterim?.(interim.trim());
    };

    recog.onerror = (e: any) => {
      const err = e?.error;
      if (err === "no-speech" || err === "aborted") return; // benign, onend restarts
      if (err === "not-allowed" || err === "service-not-allowed") {
        wantListeningRef.current = false;
        pausedForSpeechRef.current = false;
        cbRef.current.onError?.("Microphone permission denied. Enable it in your browser settings.");
      } else if (err === "network") {
        cbRef.current.onError?.("Speech service unreachable. Check your connection.");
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
          if (!wantListeningRef.current || pausedForSpeechRef.current || isSpeakingRef.current || ttsBusy()) {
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

  const startRecognizerSession = useCallback(async () => {
    if (!wantListeningRef.current || isSpeakingRef.current || ttsBusy()) return false;
    void startMeter();
    const recog = createRecognizer();
    if (!recog) {
      releaseMic("dictation");
      return false;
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
        /* ignore */
      }
    }
    setListening(true);
    return true;
  }, [createRecognizer, startMeter]);

  startRecogRef.current = () => {
    void startRecognizerSession();
  };

  const startListening = useCallback(
    async (onResult: (text: string) => void) => {
      const w = window as any;
      if (!(w.SpeechRecognition || w.webkitSpeechRecognition)) return false;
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

  return {
    supported,
    micSupported,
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
