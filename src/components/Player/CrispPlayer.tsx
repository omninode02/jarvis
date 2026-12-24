import { useEffect, useRef, useState } from "react";
import { Pause, Play, SkipForward, Volume2, VolumeX, Waves } from "lucide-react";

type Track = {
  id: string;
  title: string;
  subtitle: string;
  baseHz: number;
  harmonyHz: number;
  pulseSec: number;
};

const FOCUS_TRACKS: Track[] = [
  {
    id: "neural-pulse",
    title: "Neural Pulse",
    subtitle: "Ambient Focus · 432Hz",
    baseHz: 108,
    harmonyHz: 162,
    pulseSec: 3.6,
  },
  {
    id: "deep-orbit",
    title: "Deep Orbit",
    subtitle: "Low Synth · Coding",
    baseHz: 96,
    harmonyHz: 144,
    pulseSec: 4.5,
  },
  {
    id: "calm-drift",
    title: "Calm Drift",
    subtitle: "Soft Pad · Reading",
    baseHz: 128,
    harmonyHz: 192,
    pulseSec: 5.2,
  },
];

type Props = {
  speaking?: boolean;
  lastReply?: string | undefined;
  onReplayVoice?: () => void;
  onStopVoice?: () => void;
  compact?: boolean;
};

/**
 * Crisp unified Voice & Focus Audio mini-player powered by WebAudio (0 external assets, works offline).
 */
export function CrispPlayer({
  speaking = false,
  lastReply,
  onReplayVoice,
  onStopVoice,
  compact = false,
}: Props) {
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.28);
  const [trackIdx, setTrackIdx] = useState(0);

  const ctxRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const lfoRef = useRef<OscillatorNode | null>(null);
  const oscARef = useRef<OscillatorNode | null>(null);
  const oscBRef = useRef<OscillatorNode | null>(null);

  const track = FOCUS_TRACKS[trackIdx] ?? FOCUS_TRACKS[0]!;

  const stopEngine = () => {
    try {
      oscARef.current?.stop();
      oscBRef.current?.stop();
      lfoRef.current?.stop();
    } catch {
      /* ignore */
    }
    oscARef.current = null;
    oscBRef.current = null;
    lfoRef.current = null;
    if (ctxRef.current) {
      void ctxRef.current.close().catch(() => {});
      ctxRef.current = null;
    }
    masterGainRef.current = null;
  };

  useEffect(() => {
    if (!playing) {
      stopEngine();
      return;
    }

    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;

    const ctx = new Ctx();
    ctxRef.current = ctx;

    const master = ctx.createGain();
    master.gain.setValueAtTime(muted ? 0.0001 : volume * 0.18, ctx.currentTime);
    master.connect(ctx.destination);
    masterGainRef.current = master;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(420, ctx.currentTime);
    filter.connect(master);

    const oscA = ctx.createOscillator();
    oscA.type = "sine";
    oscA.frequency.setValueAtTime(track.baseHz, ctx.currentTime);

    const oscB = ctx.createOscillator();
    oscB.type = "triangle";
    oscB.frequency.setValueAtTime(track.harmonyHz, ctx.currentTime);

    const oscBGain = ctx.createGain();
    oscBGain.gain.setValueAtTime(0.35, ctx.currentTime);

    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.setValueAtTime(1 / track.pulseSec, ctx.currentTime);

    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(140, ctx.currentTime);

    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    oscA.connect(filter);
    oscB.connect(oscBGain);
    oscBGain.connect(filter);

    oscA.start();
    oscB.start();
    lfo.start();

    oscARef.current = oscA;
    oscBRef.current = oscB;
    lfoRef.current = lfo;

    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }

    return () => {
      stopEngine();
    };
  }, [playing, track.baseHz, track.harmonyHz, track.pulseSec, muted, volume]);

  useEffect(() => {
    if (!masterGainRef.current || !ctxRef.current) return;
    const target = muted ? 0.0001 : volume * 0.18;
    masterGainRef.current.gain.setTargetAtTime(target, ctxRef.current.currentTime, 0.08);
  }, [muted, volume]);

  const activeVisual = playing || speaking;

  return (
    <div
      className={`flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] backdrop-blur-md ${
        compact ? "px-2.5 py-1.5" : "px-3 py-2"
      }`}
    >
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          aria-label={playing ? "Pause ambient focus player" : "Play ambient focus player"}
          className="grid size-7 shrink-0 place-items-center rounded-lg border border-[color:var(--neon)]/45 bg-[color:var(--neon)]/15 text-[color:var(--neon)] transition hover:bg-[color:var(--neon)]/25"
        >
          {playing ? (
            <Pause className="size-3.5" />
          ) : (
            <Play className="size-3.5 translate-x-[0.5px]" />
          )}
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate font-mono text-[0.68rem] font-semibold text-foreground">
              {speaking ? "J.A.R.V.I.S. Voice" : track.title}
            </span>
            <div className="flex items-end gap-[2px] h-3" aria-hidden="true">
              {[0.5, 0.9, 0.65, 1].map((h, i) => (
                <span
                  key={i}
                  className={`w-[2px] rounded-full transition-all ${
                    activeVisual ? "bg-[color:var(--neon)] animate-pulse" : "bg-white/25"
                  }`}
                  style={{
                    height: activeVisual ? `${Math.round(h * 11)}px` : "3px",
                    animationDelay: `${i * 120}ms`,
                  }}
                />
              ))}
            </div>
          </div>
          {!compact && (
            <p className="truncate font-mono text-[0.58rem] text-muted-foreground">
              {speaking ? "Speaking response…" : track.subtitle}
            </p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {lastReply && (onReplayVoice || onStopVoice) && (
          <button
            type="button"
            onClick={() => (speaking ? onStopVoice?.() : onReplayVoice?.())}
            title={speaking ? "Stop voice" : "Replay last Jarvis reply"}
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2 font-mono text-[0.6rem] text-muted-foreground transition hover:border-white/25 hover:text-foreground"
          >
            <Waves className="size-3 text-[color:var(--neon)]" />
            <span className="hidden sm:inline">{speaking ? "Stop" : "Replay"}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setTrackIdx((i) => (i + 1) % FOCUS_TRACKS.length)}
          title="Next focus tone"
          aria-label="Next focus tone"
          className="grid size-7 place-items-center rounded-lg border border-white/10 bg-white/[0.03] text-muted-foreground transition hover:border-white/25 hover:text-foreground"
        >
          <SkipForward className="size-3.5" />
        </button>

        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          title={muted ? "Unmute player" : "Mute player"}
          aria-label={muted ? "Unmute player" : "Mute player"}
          className="grid size-7 place-items-center rounded-lg border border-white/10 bg-white/[0.03] text-muted-foreground transition hover:border-white/25 hover:text-foreground"
        >
          {muted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
        </button>

        {!compact && (
          <input
            type="range"
            min={0.05}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => {
              setMuted(false);
              setVolume(Number(e.target.value));
            }}
            aria-label="Player volume"
            className="hidden w-14 accent-[var(--neon)] sm:block"
          />
        )}
      </div>
    </div>
  );
}
