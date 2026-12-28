import { useEffect, useRef, useState } from "react";
import { acquireMic, releaseMic } from "@/lib/mic-arbiter";
import {
  SoundTriggerEngine,
  computeTimeStats,
  type SnapFingerprint,
  type SnapMode,
  type SoundTriggerKind,
  type TriggerDetection,
} from "@/services/sound-triggers";

export type SoundTriggerStatus = "idle" | "listening" | "paused" | "denied" | "error";

type Options = {
  snapEnabled: boolean;
  snapMode?: SnapMode;
  snapProfile?: SnapFingerprint | null;
  whistleEnabled: boolean;
  sensitivity: number;
  cooldownMs: number;
  deviceId?: string;
  /** Pause while main dictation or TTS owns the microphone. */
  paused?: boolean;
  onTrigger: (detection: TriggerDetection) => void;
};

/**
 * Lightweight local microphone monitor for Finger Snap OR Mouth Whistle activation.
 * Operates ONLY when at least one trigger is enabled, never uploads or stores audio,
 * and stops immediately when both triggers are disabled or the app exits.
 */
export function useSoundTriggers({
  snapEnabled,
  snapMode = "double",
  snapProfile = null,
  whistleEnabled,
  sensitivity,
  cooldownMs,
  deviceId,
  paused = false,
  onTrigger,
}: Options) {
  const [status, setStatus] = useState<SoundTriggerStatus>("idle");
  const [permission, setPermission] = useState<"unknown" | "granted" | "denied">("unknown");
  const [level, setLevel] = useState(0);
  const [lastTrigger, setLastTrigger] = useState<SoundTriggerKind | null>(null);
  const [lastConfidence, setLastConfidence] = useState<number>(0);

  const cbRef = useRef(onTrigger);
  cbRef.current = onTrigger;
  const cfgRef = useRef({ snapEnabled, snapMode, snapProfile, whistleEnabled, sensitivity, cooldownMs });
  cfgRef.current = { snapEnabled, snapMode, snapProfile, whistleEnabled, sensitivity, cooldownMs };

  const anyEnabled = snapEnabled || whistleEnabled;

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!anyEnabled) {
      setStatus("idle");
      setLevel(0);
      return;
    }
    if (paused) {
      setStatus("paused");
      setLevel(0);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus("error");
      return;
    }

    let alive = true;
    let stream: MediaStream | null = null;
    let ctx: AudioContext | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    const engine = new SoundTriggerEngine();

    const cleanup = () => {
      alive = false;
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      stream?.getTracks().forEach((t) => t.stop());
      stream = null;
      void ctx?.close().catch(() => {});
      ctx = null;
      releaseMic("sound-triggers");
      setLevel(0);
    };

    void (async () => {
      await acquireMic("sound-triggers", cleanup);
      if (!alive) {
        releaseMic("sound-triggers");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            ...(deviceId ? { deviceId: { ideal: deviceId } } : {}),
            echoCancellation: false,
            noiseSuppression: false,
            // Keep AGC off so quiet room sounds aren't amplified into false snap triggers
            autoGainControl: false,
          },
        });
        if (!alive) {
          cleanup();
          return;
        }
        setPermission("granted");

        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) {
          setStatus("error");
          cleanup();
          return;
        }
        ctx = new Ctx();
        if (ctx.state === "suspended") {
          void ctx.resume().catch(() => {});
        }
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.25;
        source.connect(analyser);

        const timeBuf = new Float32Array(analyser.fftSize);
        const freqBuf = new Uint8Array(analyser.frequencyBinCount);
        setStatus("listening");

        timer = setInterval(() => {
          if (!alive || !ctx) return;
          analyser.getFloatTimeDomainData(timeBuf);
          analyser.getByteFrequencyData(freqBuf);
          const { rms } = computeTimeStats(timeBuf);
          setLevel(Math.min(1, rms * 6));

          const hit = engine.evaluateFrame(
            timeBuf,
            freqBuf,
            ctx.sampleRate,
            analyser.fftSize,
            cfgRef.current,
          );
          if (hit) {
            setLastTrigger(hit.kind);
            setLastConfidence(hit.confidence);
            cbRef.current(hit);
          }
        }, 20);
      } catch (err) {
        const name = err instanceof Error ? err.name : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setPermission("denied");
          setStatus("denied");
        } else {
          setStatus("error");
        }
        cleanup();
      }
    })();

    return cleanup;
  }, [anyEnabled, paused, deviceId]);

  return { status, permission, level, lastTrigger, lastConfidence };
}
