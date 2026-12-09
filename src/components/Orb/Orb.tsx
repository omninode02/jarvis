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

const PARTICLE_COUNT = 200;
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

    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * pixelRatio);
    canvas.height = Math.round(size * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

    const radius = size * 0.39;
    const dotSize = Math.min(14, Math.max(3, size * 0.012));
    const focalLength = 400;
    let frame: number | null = null;
    const startedAt = performance.now();
    let lastFrameAt = 0;
    let activeMix = 0;

    const draw = (now: number) => {
      const config = animationConfig.current;
      const warmHue = (((config.hue + config.temp * 0.35) % 360) + 360) % 360;
      const accentHue = (((200 + config.temp) % 360) + 360) % 360;
      const primaryColor = `oklch(0.78 0.19 ${warmHue})`;
      const secondaryColor = `oklch(0.78 0.15 ${accentHue})`;
      const cycleSpeed = Math.max(0.15, config.speed * config.pulse);
      const isActive = config.state === "listening" || config.state === "speaking";
      const activeTarget = isActive ? 1 : 0;
      const delta = lastFrameAt === 0 ? 0 : Math.min(0.05, Math.max(0, (now - lastFrameAt) / 1000));
      lastFrameAt = now;
      activeMix = reducedMotion
        ? activeTarget
        : activeMix + (activeTarget - activeMix) * (1 - Math.exp(-delta * 4));
      const restingRotation = config.state === "thinking" ? 0.2 : 0.08;
      const rotationSpeed = Math.max(0, config.speed) * (restingRotation + activeMix * 0.17);
      const elapsed = reducedMotion ? 0 : Math.max(0, (now - startedAt) / 1000);
      const breath = (Math.sin(elapsed * cycleSpeed) + 1) / 2;
      const restingBreath = config.state === "thinking" ? 0.92 + breath * 0.08 : 0.95 + breath * 0.05;
      const activeBreath = 0.57 + breath * 0.43;
      const currentRadius = radius * (restingBreath + (activeBreath - restingBreath) * activeMix);
      const restingDrift = config.state === "thinking" ? 0.018 : 0.006;
      const activeDrift = 0.13 + Math.min(config.level, 1) * 0.05;
      const turbulence = radius * (restingDrift + (activeDrift - restingDrift) * activeMix) * (0.35 + breath * 0.65);
      const expansionBonus = dotSize * (0.12 + activeMix * 0.78 * breath)
        + Math.min(config.level, 1) * dotSize * 0.5 * activeMix;
      const center = size / 2;

      context.clearRect(0, 0, size, size);
      const glow = context.createRadialGradient(center, center, radius * 0.08, center, center, radius * 1.15);
      glow.addColorStop(0, `oklch(0.55 0.2 ${warmHue} / ${Math.min(0.28, config.bloom * 0.11)})`);
      glow.addColorStop(0.62, `oklch(0.48 0.17 ${accentHue} / ${Math.min(0.12, config.bloom * 0.05)})`);
      glow.addColorStop(1, "transparent");
      context.fillStyle = glow;
      context.beginPath();
      context.arc(center, center, radius * 1.15, 0, Math.PI * 2);
      context.fill();

      const rendered = particles.map((particle) => {
        let x = particle.x * currentRadius + Math.sin(elapsed * 3 + particle.phase) * turbulence;
        let y = particle.y * currentRadius + Math.cos(elapsed * 4 + particle.phase) * turbulence;
        let z = particle.z * currentRadius + Math.sin(elapsed * 5 + particle.phase) * turbulence;
        const angle = elapsed * rotationSpeed;
        const rotatedX = x * Math.cos(angle) + z * Math.sin(angle);
        z = -x * Math.sin(angle) + z * Math.cos(angle);
        x = rotatedX;
        const tilt = elapsed * 0.2;
        const rotatedY = y * Math.cos(tilt) - z * Math.sin(tilt);
        z = y * Math.sin(tilt) + z * Math.cos(tilt);
        y = rotatedY;
        const depthScale = focalLength / Math.max(focalLength + z, 1);
        const rearOpacity = 0.5 + 0.5 * ((z + radius) / (radius * 2));
        return {
          id: particle.id,
          x: center + x * depthScale,
          y: center + y * depthScale,
          z,
          size: (dotSize + expansionBonus) * depthScale,
          opacity: z < 0 ? Math.min(1, Math.max(0, rearOpacity)) : 1,
          color: particle.colorIndex === 0 ? primaryColor : secondaryColor,
        };
      }).sort((first, second) => first.z === second.z ? first.id - second.id : first.z - second.z);

      for (const particle of rendered) {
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