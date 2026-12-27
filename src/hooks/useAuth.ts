import { useCallback, useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

function readAuthErrorFromUrl(): string | null {
  if (typeof window === "undefined") return null;
  const search = new URLSearchParams(window.location.search);
  const hashRaw = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : "";
  const hash = new URLSearchParams(hashRaw);

  const errDesc =
    search.get("error_description") ||
    hash.get("error_description") ||
    search.get("error") ||
    hash.get("error");

  if (errDesc) {
    // Strip stale error params from address bar so page reload doesn't re-trigger.
    ["error", "error_code", "error_description"].forEach((k) => {
      search.delete(k);
      hash.delete(k);
    });
    const nextSearch = search.toString();
    const nextHash = hash.toString();
    const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${nextHash ? `#${nextHash}` : ""}`;
    try {
      window.history.replaceState({}, "", nextUrl);
    } catch {
      /* ignore */
    }
  }

  return errDesc ? errDesc.replace(/\+/g, " ") : null;
}

function stripAuthCodeFromUrl() {
  if (typeof window === "undefined") return;
  try {
    const cleaned = new URL(window.location.href);
    if (!cleaned.searchParams.has("code")) return;
    cleaned.searchParams.delete("code");
    window.history.replaceState({}, "", cleaned.pathname + cleaned.search + cleaned.hash);
  } catch {
    /* ignore */
  }
}

let initSessionPromise: Promise<{ session: Session | null; error: string | null }> | null = null;

function resolveInitialSession(): Promise<{ session: Session | null; error: string | null }> {
  if (!initSessionPromise) {
    initSessionPromise = (async () => {
      const urlErr = readAuthErrorFromUrl();
      try {
        // Race getSession() against a 2.5s timeout so offline/NavigatorLock issues never hang startup.
        const result = await Promise.race([
          supabase.auth.getSession(),
          new Promise<{ data: { session: null }; error: null }>((resolve) =>
            setTimeout(() => resolve({ data: { session: null }, error: null }), 2500),
          ),
        ]);
        const { data, error } = result;
        stripAuthCodeFromUrl();
        if (data.session) {
          return { session: data.session, error: null };
        }
        return {
          session: null,
          error: error?.message ?? urlErr ?? null,
        };
      } catch (e) {
        stripAuthCodeFromUrl();
        return {
          session: null,
          error: e instanceof Error ? e.message : (urlErr ?? "Could not restore auth session."),
        };
      }
    })();
  }
  return initSessionPromise;
}

/** Live Supabase session state & callback handler for the console shell. */
export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  useEffect(() => {
    let mounted = true;
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      if (!mounted) return;
      setSession(next);
      setUser(next?.user ?? null);
      if (next?.user) setAuthError(null);
    });

    const fallbackTimer = setTimeout(() => {
      if (mounted) setReady(true);
    }, 1500);

    void resolveInitialSession().then(({ session: initialSession, error }) => {
      if (!mounted) return;
      clearTimeout(fallbackTimer);
      setSession(initialSession);
      setUser(initialSession?.user ?? null);
      if (error && !initialSession) setAuthError(error);
      setReady(true);
    });

    return () => {
      mounted = false;
      clearTimeout(fallbackTimer);
      sub.subscription.unsubscribe();
    };
  }, []);

  return { session, user, ready, signedIn: !!user, authError, clearAuthError };
}
