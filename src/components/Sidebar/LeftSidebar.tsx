import { useEffect, useState } from "react";
import { MapPin, CloudSun, Wifi, Mic, Cpu } from "lucide-react";
import { fetchWeather, STATION, type Weather } from "@/services/weather";

type Props = {
  micActive: boolean;
  aiReady: boolean;
};

function Panel({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="panel scan-line p-4">
      <header className="mb-3 flex items-center justify-between">
        <h2 className="label-hud neon-text">{title}</h2>
        {right}
      </header>
      {children}
    </section>
  );
}

function Chip({ children, tone = "neon" }: { children: React.ReactNode; tone?: "neon" | "muted" | "good" }) {
  const cls =
    tone === "good"
      ? "text-[color:var(--signal)] border-[color:var(--signal)]/40"
      : tone === "muted"
        ? "text-muted-foreground border-border"
        : "text-[color:var(--neon)] border-[color:var(--neon)]/40";
  return (
    <span className={`rounded-md border px-2 py-0.5 text-[0.68rem] tracking-wider ${cls}`}>{children}</span>
  );
}

export function LeftSidebar({ micActive, aiReady }: Props) {
  const [now, setNow] = useState<Date | null>(null);
  const [weather, setWeather] = useState<Weather | null>(null);
  const [online, setOnline] = useState(true);
  const [ping, setPing] = useState(18);

  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    fetchWeather().then(setWeather).catch(() => setWeather(null));
    const t = setInterval(() => fetchWeather().then(setWeather).catch(() => {}), 600000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    const t = setInterval(() => setPing(12 + Math.round(Math.random() * 22)), 4000);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
      clearInterval(t);
    };
  }, []);

  return (
    <aside className="flex h-full w-full flex-col justify-center gap-5 overflow-y-auto pr-1">
      <Panel title="Location" right={<Chip>Active Node</Chip>}>
        <div className="flex items-center gap-2 text-sm">
          <MapPin className="size-4 text-[color:var(--neon)]" />
          <span className="font-display tracking-wide">{STATION.name}</span>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {now ? now.toLocaleDateString(undefined, { weekday: "long", day: "2-digit", month: "short", year: "numeric" }) : "—"}
        </p>
        <p className="mt-1 font-display text-2xl neon-text">
          {now ? now.toLocaleTimeString(undefined, { hour12: true }) : "--:--:--"}
        </p>
      </Panel>

      <Panel
        title="Atmosphere"
        right={<span className="font-display text-sm neon-text">{weather ? `${weather.temp}°C` : "--"}</span>}
      >
        <div className="flex items-center gap-2">
          <CloudSun className="size-5 text-[color:var(--neon)]" />
          <p className="text-lg">{weather?.summary ?? "Syncing feed…"}</p>
        </div>
        <div className="mt-3 flex gap-5 text-xs text-muted-foreground">
          <span>Humidity: <b className="text-[color:var(--neon)]">{weather ? `${weather.humidity}%` : "--"}</b></span>
          <span>Wind: <b className="text-[color:var(--neon)]">{weather ? `${weather.wind}km/h` : "--"}</b></span>
        </div>
      </Panel>

      <Panel title="System Telemetry">
        <ul className="space-y-3 text-sm">
          <li className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-muted-foreground"><Wifi className="size-4" /> Internet Status</span>
            <Chip tone={online ? "good" : "muted"}>{online ? `ONLINE (${ping}ms)` : "OFFLINE"}</Chip>
          </li>
          <li className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-muted-foreground"><Mic className="size-4" /> Microphone</span>
            <Chip tone={micActive ? "good" : "muted"}>{micActive ? "CAPTURING" : "STANDBY"}</Chip>
          </li>
          <li className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-muted-foreground"><Cpu className="size-4" /> AI Core Status</span>
            <Chip tone={aiReady ? "good" : "muted"}>{aiReady ? "READY" : "BUSY"}</Chip>
          </li>
        </ul>
      </Panel>

    </aside>
  );
}
