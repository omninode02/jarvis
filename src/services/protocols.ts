export type ProtocolId =
  | "morning_briefing"
  | "deep_focus"
  | "coderx_workspace"
  | "night_ops"
  | "system_diagnostics";

export type StarkProtocol = {
  id: ProtocolId;
  name: string;
  subtitle: string;
  shortcut?: string;
  triggers: RegExp;
};

export const STARK_PROTOCOLS: StarkProtocol[] = [
  {
    id: "morning_briefing",
    name: "Morning Briefing Protocol",
    subtitle: "Time, pending reminders, weather & system readiness report",
    triggers: /\b(?:morning\s+briefing|daily\s+briefing|status\s+briefing|give\s+me\s+a\s+briefing)\b/i,
  },
  {
    id: "deep_focus",
    name: "Deep Focus Protocol (25m)",
    subtitle: "Starts a 25-minute Pomodoro timer and locks in focus mode",
    triggers: /\b(?:deep\s+focus|focus\s+protocol|pomodoro\s+protocol|start\s+deep\s+work)\b/i,
  },
  {
    id: "coderx_workspace",
    name: "CoderX Workspace Protocol",
    subtitle: "Activates CoderX zero-hallucination engineering mode",
    triggers: /\b(?:coderx\s+protocol|coding\s+protocol|dev\s+workspace\s+protocol)\b/i,
  },
  {
    id: "night_ops",
    name: "Stealth Night Ops Protocol",
    subtitle: "Switches HUD to low-glare Crimson stealth & Eco mode",
    triggers: /\b(?:night\s+ops|stealth\s+protocol|stealth\s+mode|dark\s+ops)\b/i,
  },
  {
    id: "system_diagnostics",
    name: "System Diagnostics Sweep",
    subtitle: "Checks AI engine, mic, gestures, memory & response latency",
    triggers: /\b(?:system\s+diagnostics|diagnostics\s+sweep|run\s+diagnostics|health\s+check)\b/i,
  },
];

export function matchProtocolCommand(input: string): ProtocolId | null {
  const clean = input.trim();
  if (!clean) return null;
  for (const p of STARK_PROTOCOLS) {
    if (p.triggers.test(clean)) return p.id;
  }
  return null;
}
