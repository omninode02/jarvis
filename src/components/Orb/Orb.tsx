import { useEffect, useMemo, useRef, useState } from "react";
import type { OrbState } from "@/hooks/useVoice";

type Props = {
  state: OrbState;
  hue: number;
  level: number;
  speed: number;
  temp?: number;
  pulse?: number;
  bloom?: number;
  size?: number;
};

type Particle = {
  x: number;
  y: number;
  z: number;
  phase: number;
  colorIndex: number;
  id: number;
};

type AnimationConfig = {
  hue: number;
  level: number;
  speed: number;
  state: OrbState;
  temp: number;
  pulse: number;
  bloom: number;
};

const PARTICLE_COUNT = 96;
const STATUS: Record<OrbState, string> = {
  idle: "Standby",
  listening: "Listening",
  thinking: "Processing",
  speaking: "Speaking",
};

function makeParticleCloud(): Particle[] {
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  return Array.from({ length: PARTICLE_COUNT }, (_, id) => {
    const y = 1 - (id / (PARTICLE_COUNT - 1)) * 2;
    const horizontalRadius = Math.sqrt(Math.max(0, 1 - y * y));
    let hash = (id + 1) >>> 0;
    hash ^= hash >>> 16;
    hash = Math.imul(hash, 0x7feb352d);
    hash ^= hash >>> 15;
    hash = Math.imul(hash, 0x846ca68b);
    hash ^= hash >>> 16;

    return {
      x: Math.cos(goldenAngle * id) * horizontalRadius,
      y,
      z: Math.sin(goldenAngle * id) * horizontalRadius,
      phase: (hash >>> 0) / 0xffffffff * 10,
      colorIndex: id % 2,
      id,
    };
  });
}

export function Orb({
  state,
  hue,
  level,
  speed,
  temp = 0,
  pulse = 1,
  bloom = 1,
  size = 360,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particles = useMemo(makeParticleCloud, []);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [visible, setVisible] = useState(true);
  const animationConfig = useRef<AnimationConfig>({ hue, level, speed, state, temp, pulse, bloom });
  const drawRef = useRef<((now: number) => void) | null>(null);
  animationConfig.current = { hue, level, speed, state, temp, pulse, bloom };

  useEffect(() => {
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotion = () => setReducedMotion(motionPreference.matches);
    const updateVisibility = () => setVisible(document.visibilityState === "visible");
    updateMotion();
    updateVisibility();
    motionPreference.addEventListener("change", updateMotion);
    document.addEventListener("visibilitychange", updateVisibility);
    return () => {
      motionPreference.removeEventListener("change", updateMotion);
      document.removeEventListener("visibilitychange", updateVisibility);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.25);
    canvas.width = Math.round(size * pixelRatio);
    canvas.height = Math.round(size * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

    const radius = size * 0.39;
    const dotSize = Math.min(14, Math.max(3, size * 0.014));
    const focalLength = 400;
    let frame: number | null = null;
    const startedAt = performance.now();
    let lastFrameAt = 0;
    let lastDrawAt = 0;
    let listenMix = 0;
    let thinkMix = 0;
    let speakMix = 0;
    let smoothedLevel = 0;
    const projected = particles.map((p) => ({
      id: p.id,
      x: 0,
      y: 0,
      z: 0,
      size: 0,
      opacity: 1,
      color: "",
    }));

    const draw = (now: number) => {
      const config = animationConfig.current;
      const minIntervalMs = config.state === "idle" ? 42 : 33;
      if (!reducedMotion && lastDrawAt !== 0 && now - lastDrawAt < minIntervalMs) {
        if (visible) frame = requestAnimationFrame(draw);
        return;
      }
      lastDrawAt = now;
      const warmHue = (((config.hue + config.temp * 0.35) % 360) + 360) % 360;
      const accentHue = (((200 + config.temp) % 360) + 360) % 360;
      const listenHue = (((168 + config.temp * 0.25) % 360) + 360) % 360;
      const primaryColor = `oklch(0.78 0.19 ${warmHue})`;
      const secondaryColor =
        config.state === "listening"
          ? `oklch(0.82 0.17 ${listenHue})`
          : `oklch(0.78 0.15 ${accentHue})`;
      const cycleSpeed = Math.max(0.15, config.speed * config.pulse);
      const delta = lastFrameAt === 0 ? 0 : Math.min(0.05, Math.max(0, (now - lastFrameAt) / 1000));
      lastFrameAt = now;

      const blend = reducedMotion ? 1 : 1 - Math.exp(-delta * 6);
      listenMix += ((config.state === "listening" ? 1 : 0) - listenMix) * blend;
      thinkMix += ((config.state === "thinking" ? 1 : 0) - thinkMix) * blend;
      speakMix += ((config.state === "speaking" ? 1 : 0) - speakMix) * blend;
      const idleMix = Math.max(0, 1 - Math.min(1, listenMix + thinkMix + speakMix));

      const targetLevel = Math.min(1, Math.max(0, config.level));
      smoothedLevel += (targetLevel - smoothedLevel) * (reducedMotion ? 1 : 1 - Math.exp(-delta * 14));

      const elapsed = reducedMotion ? 0 : Math.max(0, (now - startedAt) / 1000);
      const breath = (Math.sin(elapsed * cycleSpeed * 1.1) + 1) / 2;

      // Distinct rotation speeds per state: calm idle, steady listening, fast thinking vortex, lively speaking.
      const rotationSpeed =
        Math.max(0, config.speed) *
        (idleMix * 0.07 + listenMix * 0.14 + thinkMix * 0.42 + speakMix * 0.22);

      // Base sphere radius per state.
      const idleRadius = radius * (0.95 + breath * 0.04);
      const listenRadius = radius * (0.86 + smoothedLevel * 0.18 + Math.sin(elapsed * 4.5) * 0.02);
      const thinkRadius = radius * (0.76 + breath * 0.09);
      const speakWave = 0.5 + 0.5 * Math.sin(elapsed * 6.5);
      const speakRadius = radius * (0.84 + smoothedLevel * 0.24 + speakWave * 0.06);
      const currentRadius =
        idleRadius * idleMix +
        listenRadius * listenMix +
        thinkRadius * thinkMix +
        speakRadius * speakMix;

      const center = size / 2;
      context.clearRect(0, 0, size, size);

      const glowHue = listenMix > 0.5 ? listenHue : warmHue;
      const glowAlpha = Math.min(
        0.38,
        config.bloom * (0.09 + listenMix * 0.07 + thinkMix * 0.06 + speakMix * 0.11 + smoothedLevel * 0.1),
      );
      const glow = context.createRadialGradient(center, center, radius * 0.08, center, center, radius * 1.18);
      glow.addColorStop(0, `oklch(0.58 0.2 ${glowHue} / ${glowAlpha})`);
      glow.addColorStop(0.62, `oklch(0.48 0.17 ${accentHue} / ${glowAlpha * 0.45})`);
      glow.addColorStop(1, "transparent");
      context.fillStyle = glow;
      context.beginPath();
      context.arc(center, center, radius * 1.18, 0, Math.PI * 2);
      context.fill();

      // Subtle outer acoustic ring when listening or speaking.
      const ringStrength = Math.max(listenMix, speakMix);
      if (ringStrength > 0.05) {
        const ringRadius =
          radius * (0.96 + listenMix * (0.06 + smoothedLevel * 0.18) + speakMix * (0.1 + smoothedLevel * 0.22));
        context.save();
        context.strokeStyle =
          listenMix >= speakMix
            ? `oklch(0.82 0.17 ${listenHue} / ${0.22 * ringStrength + smoothedLevel * 0.3})`
            : `oklch(0.78 0.19 ${warmHue} / ${0.22 * ringStrength + smoothedLevel * 0.32})`;
        context.lineWidth = 1.2 + smoothedLevel * 1.8;
        context.beginPath();
        context.arc(center, center, ringRadius, 0, Math.PI * 2);
        context.stroke();
        context.restore();
      }

      for (let i = 0; i < particles.length; i++) {
        const particle = particles[i]!;
        const out = projected[i]!;
        // 1) Idle: gentle sphere with tiny organic drift.
        const idleDrift = radius * 0.006;
        let px = particle.x * currentRadius + Math.sin(elapsed * 1.6 + particle.phase) * idleDrift;
        let py = particle.y * currentRadius + Math.cos(elapsed * 1.8 + particle.phase) * idleDrift;
        let pz = particle.z * currentRadius + Math.sin(elapsed * 1.4 + particle.phase) * idleDrift;

        // 2) Listening: flatten slightly into an attentive acoustic disc + inward ripple with mic level.
        if (listenMix > 0.01) {
          const ripple = Math.sin(elapsed * 5.2 - Math.abs(particle.y) * 4 + particle.phase * 0.3);
          const radialScale = 1 + listenMix * (0.08 + smoothedLevel * 0.16 + ripple * (0.02 + smoothedLevel * 0.07));
          px *= radialScale;
          pz *= radialScale;
          py *= 1 - listenMix * 0.22;
        }

        // 3) Thinking: helical orbital twist.
        const twistAngle = thinkMix * particle.y * 1.8;
        const angle = elapsed * rotationSpeed + twistAngle;
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        let x = px * cosA + pz * sinA;
        let z = -px * sinA + pz * cosA;
        let y = py;

        // 4) Speaking: outward 3D harmonic voice waves driven by speech level.
        if (speakMix > 0.01) {
          const harmonic =
            Math.sin(particle.y * 5.5 + elapsed * 8.5) *
            Math.cos(particle.x * 4.5 - elapsed * 6.5);
          const burst = 1 + speakMix * harmonic * (0.07 + smoothedLevel * 0.22);
          x *= burst;
          y *= burst;
          z *= burst;
        }

        const tilt = elapsed * (0.14 + thinkMix * 0.22);
        const cosT = Math.cos(tilt);
        const sinT = Math.sin(tilt);
        const rotatedY = y * cosT - z * sinT;
        z = y * sinT + z * cosT;
        y = rotatedY;

        const depthScale = focalLength / Math.max(focalLength + z, 1);
        const rearOpacity = 0.5 + 0.5 * ((z + radius) / (radius * 2));
        const stateDotBoost =
          dotSize *
          (idleMix * 0.08 +
            listenMix * (0.2 + smoothedLevel * 0.45) +
            thinkMix * 0.25 +
            speakMix * (0.35 + smoothedLevel * 0.65));

        out.x = center + x * depthScale;
        out.y = center + y * depthScale;
        out.z = z;
        out.size = (dotSize + stateDotBoost) * depthScale;
        out.opacity = z < 0 ? Math.min(1, Math.max(0, rearOpacity)) : 1;
        out.color = particle.colorIndex === 0 ? primaryColor : secondaryColor;
      }

      projected.sort((first, second) => (first.z === second.z ? first.id - second.id : first.z - second.z));

      for (let i = 0; i < projected.length; i++) {
        const particle = projected[i]!;
        context.globalAlpha = particle.opacity;
        context.fillStyle = particle.color;
        context.beginPath();
        context.arc(particle.x, particle.y, particle.size / 2, 0, Math.PI * 2);
        context.fill();
      }
      context.globalAlpha = 1;

      if (!reducedMotion && visible) frame = requestAnimationFrame(draw);
    };

    drawRef.current = draw;
    draw(performance.now());
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      drawRef.current = null;
    };
  }, [particles, reducedMotion, size, visible]);

  useEffect(() => {
    if (reducedMotion) drawRef.current?.(performance.now());
  }, [bloom, hue, level, pulse, reducedMotion, speed, state, temp]);

  return (
    <div
      className="relative grid shrink-0 place-items-center select-none"
      style={{ width: size, height: size }}
    >
      {/* Subtle Apple/Linear obsidian glass lens & concentric hairlines */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[9%] rounded-full border border-white/[0.08]"
        style={{
          background:
            "radial-gradient(circle at 32% 28%, oklch(1 0 0 / 0.08), oklch(0.14 0.005 260 / 0.52) 56%, oklch(0.08 0.004 260 / 0.8) 100%)",
          boxShadow:
            "inset 0 1px 0 oklch(1 0 0 / 0.14), 0 24px 60px -24px oklch(0 0 0 / 0.9)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[2%] rounded-full border border-white/[0.04]"
      />
      <canvas
        ref={canvasRef}
        aria-label={`Jarvis neural core ${STATUS[state]}`}
        role="img"
        className="relative block"
        style={{ width: size, height: size }}
      />
      <span className="pointer-events-none absolute bottom-3 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/55 px-2.5 py-0.5 font-mono text-[0.6rem] tracking-wider text-muted-foreground uppercase backdrop-blur-md">
        <span
          className={`size-1.5 rounded-full ${
            state === "idle"
              ? "bg-muted-foreground/60"
              : "animate-pulse bg-[color:var(--neon)]"
          }`}
        />
        {STATUS[state]}
      </span>
    </div>
  );
}