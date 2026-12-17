import { useCallback, useEffect, useRef, useState } from "react";

export type Fact = { id: string; text: string; at: number; source: "auto" | "manual" };

const KEY = "rakz.assistant.memory.v1";
const MAX_FACTS = 80;

/** Patterns that turn ordinary speech into durable long-term memory. */
const LEARN_PATTERNS: RegExp[] = [
  /^(?:please\s+)?(?:remember|note|keep in mind)(?:\s+that)?\s+(.{4,160})$/i,
  /^my name is\s+(.{2,60})$/i,
  /^call me\s+(.{2,60})$/i,
  /^i(?:'m| am)\s+(?:a|an)?\s*(.{3,120})$/i,
  /^i (?:like|love|prefer|always|never|usually)\s+(.{3,140})$/i,
  /^my\s+(?:\w+\s+){0,2}\w+\s+is\s+(.{2,140})$/i,
];

function normalize(s: string) {
  return s
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[.!]+$/, "");
}

export function useMemory() {
  const [facts, setFacts] = useState<Fact[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setFacts(JSON.parse(raw) as Fact[]);
    } catch {
      /* ignore */
    }
    setLoaded(true);
  }, []);

  const factsRef = useRef(facts);
  factsRef.current = facts;

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(facts.slice(-MAX_FACTS)));
    } catch {
      /* ignore storage errors */
    }
  }, [facts, loaded]);

  const addFact = useCallback((text: string, source: Fact["source"] = "manual") => {
    const clean = normalize(text);
    if (clean.length < 3) return false;
    if (factsRef.current.some((f) => f.text.toLowerCase() === clean.toLowerCase())) return false;
    const nextItem: Fact = { id: crypto.randomUUID(), text: clean, at: Date.now(), source };
    factsRef.current = [...factsRef.current, nextItem].slice(-MAX_FACTS);
    setFacts(factsRef.current);
    return true;
  }, []);

  const removeFact = useCallback((id: string) => setFacts((l) => l.filter((f) => f.id !== id)), []);
  const clearFacts = useCallback(() => setFacts([]), []);

  /** Extracts durable facts from a user utterance. Returns the captured fact, if any. */
  const learnFrom = useCallback(
    (utterance: string) => {
      const line = normalize(utterance);
      for (const pattern of LEARN_PATTERNS) {
        const match = pattern.exec(line);
        const captured = match?.[1] && normalize(match[1]);
        if (!captured) continue;
        const isName = /^(?:my name is|call me)/i.test(line);
        const fact = isName
          ? `The operator's name is ${captured}`
          : /^my/i.test(line)
            ? line
            : captured;
        if (addFact(fact, "auto")) return fact;
        return null;
      }
      return null;
    },
    [addFact],
  );

  return { facts, loaded, addFact, removeFact, clearFacts, learnFrom };
}
