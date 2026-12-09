import { useEffect, useState } from "react";
import {
  MapPin,
  Clock,
  Cpu,
  Gauge,
  MemoryStick,
  BatteryCharging,
  Wifi,
  Radio,
  Activity,
} from "lucide-react";
import { useTelemetry } from "@/hooks/useTelemetry";
import { fetchWeather, STATION, type Weather } from "@/services/weather";

function Vox({
  icon,
  label,
  value,
  sub,
  bar,
  tone = "neon",
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
  bar?: number;
  tone?: "neon" | "signal";
}) {
  const color = tone === "signal" ? "var(--signal)" : "var(--neon)";
  return (
    <div
      className="group relative overflow-hidden rounded-xl border p-2.5 backdrop-blur-md transition-colors"
      style={{
        borderColor: `color-mix(in oklab, ${color} 28%, transparent)`,
        background: `linear-gradient(160deg, color-mix(in oklab, ${color} 8%, transparent), transparent 70%)`,
        boxShadow: `inset 0 0 22px color-mix(in oklab, ${color} 8%, transparent)`,
      }}
    >
      <span
        className="pointer-events-none absolute inset-x-0 top-0 h-px opacity-70"
        style={{ background: `linear-gradient(90deg, transparent, ${color}, transparent)` }}
      />
      <div className="flex items-center gap-1.5 text-[0.55rem] tracking-[0.2em] uppercase text-muted-foreground">
        <span style={{ color }}>{icon}</span>
        {label}
      </div>
      <div className="mt-1 truncate font-display text-sm tracking-wider" style={{ color }}>
        {value}
      </div>
      {sub && <div className="truncate text-[0.58rem] text-muted-foreground">{sub}</div>}
      {typeof bar === "number" && (
        <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-[color:var(--secondary)]">
          <div
            className="h-full rounded-full transition-[width] duration-700"
            style={{
              width: `${Math.max(2, Math.min(100, bar))}%`,
              background: `linear-gradient(90deg, var(--neon-soft), ${color})`,
              boxShadow: `0 0 10px ${color}`,
            }}
          />
        </div>
      )}
    </div>
  );
}

/** Full-width HUD strip of live telemetry "voxes". */
export function HudStrip({ dense = false }: { dense?: boolean }) {
  const t = useTelemetry();
  const [now, setNow] = useState<Date | null>(null);
  const [weather, setWeather] = useState<Weather | null>(null);

  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    fetchWeather().then(setWeather).catch(() => {});
    const id = setInterval(() => fetchWeather().then(setWeather).catch(() => {}), 600000);
    return () => clearInterval(id);
  }, []);

  const uptime = `${String(Math.floor(t.uptime / 60)).padStart(2, "0")}m ${String(t.uptime % 60).padStart(2, "0")}s`;

  return (
    <div className={dense ? "grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" : "grid grid-cols-2 gap-2 pb-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9"}>
      <Vox
        icon={<MapPin className="size-3" />}
        label="Location"
        value={STATION.name}
        sub={weather ? `${weather.temp}°C · ${weather.summary}` : "Syncing feed…"}
      />
      <Vox
        icon={<Clock className="size-3" />}
        label="Local Time"
        value={now ? now.toLocaleTimeString(undefined, { hour12: true }) : "--:--:--"}
        sub={now ? now.toLocaleDateString(undefined, { weekday: "short", day: "2-digit", month: "short" }) : "—"}
      />
      <Vox icon={<Cpu className="size-3" />} label="CPU Load" value={`${t.cpu.toFixed(1)}%`} sub={t.cores ? `${t.cores} cores · ${t.platform}` : "Main-thread lag"} bar={t.cpu} />
      <Vox icon={<Gauge className="size-3" />} label="Render Load" value={`${t.gpu.toFixed(1)}%`} sub="Frame budget" bar={t.gpu} />
      <Vox
        icon={<MemoryStick className="size-3" />}
        label="Memory"
        value={t.ramSupported ? `${t.ram.toFixed(1)}%` : "N/A"}
        sub={
          t.ramSupported
            ? `${t.heapMB} MB heap${t.deviceMemoryGB > 0 ? ` · ${t.deviceMemoryGB} GB RAM` : ""}`
            : t.deviceMemoryGB > 0
              ? `${t.deviceMemoryGB} GB device RAM`
              : "Not exposed"
        }
        {...(t.ramSupported ? { bar: t.ram } : {})}
      />
      <Vox
        icon={<BatteryCharging className="size-3" />}
        label="Battery"
        tone="signal"
        value={t.batterySupported ? `${t.battery}%` : "N/A"}
        sub={t.batterySupported ? (t.charging ? "Charging" : "Discharging") : "Not exposed"}
        {...(t.batterySupported ? { bar: t.battery } : {})}
      />
      <Vox
        icon={<Wifi className="size-3" />}
        label="Network"
        tone={t.online ? "signal" : "neon"}
        value={t.online ? (t.downlink > 0 ? `${t.downlink} Mb/s` : "ONLINE") : "OFFLINE"}
        sub={t.netSupported ? `Effective ${t.netType}` : "Link active"}
      />
      <Vox icon={<Radio className="size-3" />} label="Latency" value={`${t.ping} ms`} sub="Measured round-trip" />
      <Vox icon={<Activity className="size-3" />} label="Render" value={`${t.fps} FPS`} sub={`Uptime ${uptime}`} bar={(t.fps / 60) * 100} />
    </div>
  );
}
