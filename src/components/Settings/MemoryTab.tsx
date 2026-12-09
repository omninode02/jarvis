import { useState } from "react";
import { Plus, Trash2, BrainCircuit } from "lucide-react";
import type { Fact } from "@/hooks/useMemory";

type Props = {
  facts: Fact[];
  addFact: (text: string, source?: Fact["source"]) => boolean;
  removeFact: (id: string) => void;
  clearFacts: () => void;
};

/** Long-term memory editor — facts here are sent with every request. */
export function MemoryTab({ facts, addFact, removeFact, clearFacts }: Props) {
  const [draft, setDraft] = useState("");

  const submit = () => {
    if (addFact(draft)) setDraft("");
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border p-3">
        <p className="flex items-center gap-1.5 text-sm">
          <BrainCircuit className="size-3.5 text-[color:var(--neon)]" /> Long-term memory
        </p>
        <p className="mt-1 text-[0.65rem] text-muted-foreground">
          Stored on this device and included in every reply. Saying “remember that…”, “my name is…” or “I prefer…”
          adds a fact automatically.
        </p>
      </div>

      <div className="flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submit();
            }
          }}
          placeholder="e.g. I prefer short, direct answers and dark mode"
          className="h-10 min-w-0 flex-1 rounded-xl border border-input bg-[color:var(--secondary)]/40 px-3 text-sm outline-none focus:border-[color:var(--neon)]/60"
        />
        <button
          onClick={submit}
          disabled={!draft.trim()}
          className="flex shrink-0 items-center gap-1.5 rounded-xl border border-[color:var(--neon)]/50 px-3 text-xs text-[color:var(--neon)] disabled:opacity-40"
        >
          <Plus className="size-3" /> Add
        </button>
      </div>

      <div className="space-y-2">
        {facts.length === 0 && (
          <p className="py-4 text-center text-[0.68rem] text-muted-foreground">No stored facts yet.</p>
        )}
        {[...facts].reverse().map((f) => (
          <div key={f.id} className="flex items-start gap-2 rounded-xl border border-border p-2.5">
            <span className="min-w-0 flex-1 text-[0.72rem]">{f.text}</span>
            <span className="shrink-0 text-[0.55rem] tracking-widest text-muted-foreground uppercase">
              {f.source}
            </span>
            <button onClick={() => removeFact(f.id)} aria-label="Delete fact">
              <Trash2 className="size-3 text-muted-foreground hover:text-destructive" />
            </button>
          </div>
        ))}
      </div>

      {facts.length > 0 && (
        <button
          onClick={clearFacts}
          className="w-full rounded-xl border border-destructive/50 py-2 text-xs text-destructive"
        >
          Forget everything
        </button>
      )}
    </div>
  );
}
