import { useEffect } from "react";
import {
  Activity,
  BrainCircuit,
  ClipboardPaste,
  Code2,
  Eye,
  Hand,
  Mic,
  Moon,
  Plus,
  ServerCog,
  Sparkles,
  Sun,
  Timer,
  Zap,
} from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { STARK_PROTOCOLS, type ProtocolId } from "@/services/protocols";
import type { Fact } from "@/hooks/useMemory";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isDesktop: boolean;
  gestureActive: boolean;
  facts: Fact[];
  onRunProtocol: (id: ProtocolId) => void;
  onOpenSettingsTab: (tab: string) => void;
  onNewThread: () => void;
  onToggleLive: () => void;
  onToggleGesture: () => void;
  onToggleMic: () => void;
  onAnalyzeClipboard: (mode: "explain" | "summarize" | "remember") => void;
};

const PROTOCOL_ICONS: Record<ProtocolId, typeof Sun> = {
  morning_briefing: Sun,
  deep_focus: Timer,
  coderx_workspace: Code2,
  night_ops: Moon,
  system_diagnostics: Activity,
};

export function CommandPalette({
  open,
  onOpenChange,
  isDesktop,
  gestureActive,
  facts,
  onRunProtocol,
  onOpenSettingsTab,
  onNewThread,
  onToggleLive,
  onToggleGesture,
  onToggleMic,
  onAnalyzeClipboard,
}: Props) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  const runAndClose = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Type a protocol, action, or setting…" />
      <CommandList>
        <CommandEmpty>No matching J.A.R.V.I.S. command found.</CommandEmpty>

        <CommandGroup heading="Stark Protocols">
          {STARK_PROTOCOLS.map((p) => {
            const Icon = PROTOCOL_ICONS[p.id];
            return (
              <CommandItem
                key={p.id}
                value={`${p.name} ${p.subtitle}`}
                onSelect={() => runAndClose(() => onRunProtocol(p.id))}
              >
                <Icon className="text-[color:var(--neon)]" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{p.name}</p>
                  <p className="truncate text-[0.68rem] text-muted-foreground">{p.subtitle}</p>
                </div>
                <Zap className="size-3 text-amber-300" />
              </CommandItem>
            );
          })}
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="Clipboard Neural Guard">
          <CommandItem
            value="clipboard explain code text"
            onSelect={() => runAndClose(() => onAnalyzeClipboard("explain"))}
          >
            <ClipboardPaste className="text-cyan-300" />
            <span>Explain Clipboard Contents</span>
          </CommandItem>
          <CommandItem
            value="clipboard summarize"
            onSelect={() => runAndClose(() => onAnalyzeClipboard("summarize"))}
          >
            <Sparkles className="text-cyan-300" />
            <span>Summarize Clipboard Contents</span>
          </CommandItem>
          <CommandItem
            value="clipboard save memory"
            onSelect={() => runAndClose(() => onAnalyzeClipboard("remember"))}
          >
            <BrainCircuit className="text-emerald-300" />
            <span>Save Clipboard to Long-Term Memory</span>
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="Quick Controls">
          <CommandItem value="new chat thread" onSelect={() => runAndClose(onNewThread)}>
            <Plus />
            <span>New Conversation Thread</span>
          </CommandItem>
          <CommandItem value="live mode robotic eyes" onSelect={() => runAndClose(onToggleLive)}>
            <Eye />
            <span>Toggle Live Robotic Eyes Mode</span>
          </CommandItem>
          <CommandItem value="voice microphone toggle" onSelect={() => runAndClose(onToggleMic)}>
            <Mic />
            <span>Toggle Voice Microphone</span>
          </CommandItem>
          {isDesktop && (
            <CommandItem
              value="camera hand gestures toggle"
              onSelect={() => runAndClose(onToggleGesture)}
            >
              <Hand />
              <span>{gestureActive ? "Disable" : "Enable"} Camera Hand Gestures</span>
            </CommandItem>
          )}
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="Settings & Simulators">
          <CommandItem
            value="hand gestures simulator settings"
            onSelect={() => runAndClose(() => onOpenSettingsTab("gestures"))}
          >
            <Hand className="text-[color:var(--neon)]" />
            <span>Hand Gestures &amp; Interactive Simulator</span>
            <CommandShortcut>Settings</CommandShortcut>
          </CommandItem>
          <CommandItem
            value="ai keys ollama providers settings"
            onSelect={() => runAndClose(() => onOpenSettingsTab("providers"))}
          >
            <ServerCog className="text-[color:var(--neon)]" />
            <span>AI Engine (Ollama / Cloud Keys)</span>
          </CommandItem>
          <CommandItem
            value="memory facts settings"
            onSelect={() => runAndClose(() => onOpenSettingsTab("memory"))}
          >
            <BrainCircuit className="text-[color:var(--neon)]" />
            <span>Long-Term Memory ({facts.length} facts)</span>
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
