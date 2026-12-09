import { Zap, Play, Youtube, Search, Github, Mail, Sparkles, Bot, Brain, Compass } from "lucide-react";
import { QUICK_LAUNCH, siteLabel, siteUrl } from "@/services/automation";

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  gemini: Sparkles,
  chatgpt: Bot,
  claude: Brain,
  perplexity: Compass,
  youtube: Youtube,
  google: Search,
  github: Github,
  spotify: Play,
  gmail: Mail,
};

/**
 * Orbiting one-tap automation launchers arranged around the neural orb.
 * Falls back to a compact chip row on small screens.
 */
export function OrbLaunchRing({
  children,
  onLaunch,
}: {
  children: React.ReactNode;
  onLaunch: (key: string, label: string, url: string) => void;
}) {
  const items = QUICK_LAUNCH as readonly string[];
  const radius = 204;

  return (
    <div className="flex flex-col items-center">
      {/* Ring layout (md+) */}
      <div className="relative hidden place-items-center md:grid" style={{ width: 456, height: 444 }}>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute rounded-full border border-dashed border-white/[0.08]"
          style={{ width: radius * 2, height: radius * 2 }}
        />
        {children}
        {items.map((key, i) => {
          const angle = -90 + (360 / items.length) * i;
          const rad = (angle * Math.PI) / 180;
          const Icon = ICONS[key] ?? Zap;
          return (
            <button
              type="button"
              key={key}
              onClick={() => onLaunch(key, siteLabel(key), siteUrl(key))}
              title={`Launch ${siteLabel(key)}`}
              aria-label={`Launch ${siteLabel(key)}`}
              className="group absolute grid size-10 place-items-center rounded-full border border-white/12 bg-white/[0.04] text-muted-foreground backdrop-blur-md transition duration-200 hover:scale-110 hover:border-white/30 hover:bg-white/[0.1] hover:text-foreground"
              style={{
                left: `calc(50% + ${Math.cos(rad) * radius}px)`,
                top: `calc(50% + ${Math.sin(rad) * radius}px)`,
                transform: "translate(-50%, -50%)",
                boxShadow: "inset 0 1px 0 oklch(1 0 0 / 0.1), 0 8px 24px -8px oklch(0 0 0 / 0.7)",
              }}
            >
              <Icon className="size-4 transition-colors group-hover:text-[color:var(--neon)]" />
              <span className="pointer-events-none absolute -bottom-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-border bg-popover px-2 py-0.5 text-[0.6rem] font-medium text-foreground opacity-0 shadow-lg transition group-hover:opacity-100">
                {siteLabel(key)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Compact fallback */}
      <div className="flex flex-col items-center md:hidden">
        {children}
        <div className="mt-2 flex flex-wrap justify-center gap-1.5">
          {items.map((key) => {
            const Icon = ICONS[key] ?? Zap;
            return (
              <button
                type="button"
                key={key}
                onClick={() => onLaunch(key, siteLabel(key), siteUrl(key))}
                className="flex items-center gap-1.5 rounded-full border border-border bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:border-white/25 hover:text-foreground"
              >
                <Icon className="size-3.5 text-[color:var(--neon)]" /> {siteLabel(key)}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
