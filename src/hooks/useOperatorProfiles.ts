import { useCallback, useEffect, useMemo, useState } from "react";

export type OperatorProfile = {
  id: string;
  name: string;
  createdAt: number;
};

const PROFILES_KEY = "jarvis.operatorProfiles.v1";
const ACTIVE_KEY = "jarvis.activeOperator.v1";

export const DEFAULT_OPERATOR: OperatorProfile = {
  id: "default",
  name: "Operator",
  createdAt: 0,
};

const SCOPED_PREFIXES = [
  "rakz.assistant.threads.v1",
  "rakz.assistant.activeThread.v1",
  "rakz.assistant.settings.v1",
  "rakz.assistant.memory.v1",
  "rakz.assistant.reminders.v1",
];

/** Manages isolated local operator profiles so multiple users on one device never mix history or settings. */
export function useOperatorProfiles() {
  const [profiles, setProfiles] = useState<OperatorProfile[]>([DEFAULT_OPERATOR]);
  const [activeId, setActiveId] = useState<string>(DEFAULT_OPERATOR.id);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const rawProfiles = localStorage.getItem(PROFILES_KEY);
      const rawActive = localStorage.getItem(ACTIVE_KEY);
      let list: OperatorProfile[] = [DEFAULT_OPERATOR];
      if (rawProfiles) {
        const parsed = (JSON.parse(rawProfiles) as OperatorProfile[]).filter(
          (p) => p && typeof p.id === "string" && typeof p.name === "string",
        );
        if (parsed.length > 0) {
          list = parsed.some((p) => p.id === DEFAULT_OPERATOR.id)
            ? parsed
            : [DEFAULT_OPERATOR, ...parsed];
        }
      }
      setProfiles(list);
      if (rawActive && list.some((p) => p.id === rawActive)) {
        setActiveId(rawActive);
      }
    } catch {
      setProfiles([DEFAULT_OPERATOR]);
      setActiveId(DEFAULT_OPERATOR.id);
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
      localStorage.setItem(ACTIVE_KEY, activeId);
    } catch {
      /* ignore storage errors */
    }
  }, [profiles, activeId, loaded]);

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeId) ?? profiles[0] ?? DEFAULT_OPERATOR,
    [profiles, activeId],
  );

  const switchProfile = useCallback(
    (id: string) => {
      if (profiles.some((p) => p.id === id)) {
        setActiveId(id);
      }
    },
    [profiles],
  );

  const createProfile = useCallback((rawName: string): OperatorProfile | null => {
    const clean = rawName.trim().slice(0, 32);
    if (!clean) return null;
    const next: OperatorProfile = {
      id: crypto.randomUUID().slice(0, 8),
      name: clean,
      createdAt: Date.now(),
    };
    setProfiles((prev) => [...prev, next]);
    setActiveId(next.id);
    return next;
  }, []);

  const deleteProfile = useCallback(
    (id: string) => {
      if (id === DEFAULT_OPERATOR.id) return;
      setProfiles((prev) => prev.filter((p) => p.id !== id));
      if (activeId === id) setActiveId(DEFAULT_OPERATOR.id);
      try {
        for (const base of SCOPED_PREFIXES) {
          localStorage.removeItem(`${base}::local:${id}`);
        }
      } catch {
        /* ignore storage errors */
      }
    },
    [activeId],
  );

  return {
    profiles,
    activeProfile,
    loaded,
    switchProfile,
    createProfile,
    deleteProfile,
  };
}
