import { useCallback, useEffect, useMemo, useState } from "react";

export type OperatorProfile = {
  id: string;
  name: string;
  createdAt: number;
  passwordSalt?: string;
  passwordHash?: string;
};

export type AccountAuthResult =
  | { ok: true; profile: OperatorProfile }
  | { ok: false; error: string };

async function hashPassword(password: string, salt: string): Promise<string> {
  const input = `${salt}:${password}`;
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const bytes = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  // Fallback deterministic hash if SubtleCrypto is unavailable
  let h1 = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h1 ^= input.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return (h1 >>> 0).toString(16).padStart(8, "0");
}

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

  const createAccount = useCallback(
    async (rawName: string, password: string): Promise<AccountAuthResult> => {
      const clean = rawName.trim().replace(/\s+/g, " ").slice(0, 32);
      if (clean.length < 2) {
        return { ok: false, error: "Username must be at least 2 characters." };
      }
      if (password.length < 4) {
        return { ok: false, error: "Password must be at least 4 characters." };
      }
      const exists = profiles.some((p) => p.name.toLowerCase() === clean.toLowerCase());
      if (exists) {
        return {
          ok: false,
          error: `Username "${clean}" already exists. Choose another name or sign in.`,
        };
      }
      const salt = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
      const passwordHash = await hashPassword(password, salt);
      const next: OperatorProfile = {
        id: crypto.randomUUID().slice(0, 8),
        name: clean,
        createdAt: Date.now(),
        passwordSalt: salt,
        passwordHash,
      };
      setProfiles((prev) => [...prev, next]);
      setActiveId(next.id);
      return { ok: true, profile: next };
    },
    [profiles],
  );

  const signInAccount = useCallback(
    async (rawName: string, password: string): Promise<AccountAuthResult> => {
      const clean = rawName.trim().replace(/\s+/g, " ");
      if (!clean) {
        return { ok: false, error: "Enter your username." };
      }
      const match = profiles.find((p) => p.name.toLowerCase() === clean.toLowerCase());
      if (!match) {
        return {
          ok: false,
          error: `No account found for "${clean}". Switch to Create Account to register.`,
        };
      }
      if (match.passwordHash && match.passwordSalt) {
        if (!password) {
          return { ok: false, error: "Enter your password." };
        }
        const candidateHash = await hashPassword(password, match.passwordSalt);
        if (candidateHash !== match.passwordHash) {
          return { ok: false, error: "Incorrect password for this account." };
        }
      }
      setActiveId(match.id);
      return { ok: true, profile: match };
    },
    [profiles],
  );

  const createProfile = useCallback((rawName: string): OperatorProfile | null => {
    const clean = rawName.trim().slice(0, 32);
    if (!clean) return null;
    const existing = profiles.find((p) => p.name.toLowerCase() === clean.toLowerCase());
    if (existing) {
      setActiveId(existing.id);
      return existing;
    }
    const next: OperatorProfile = {
      id: crypto.randomUUID().slice(0, 8),
      name: clean,
      createdAt: Date.now(),
    };
    setProfiles((prev) => [...prev, next]);
    setActiveId(next.id);
    return next;
  }, [profiles]);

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
    createAccount,
    signInAccount,
    deleteProfile,
  };
}
