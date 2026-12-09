import { useCallback, useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

function readAuthCallbackFromUrl(): { error: string | null; code: string | null } {
  if (typeof window === "undefined") return { error: null, code: null };
  const search = new URLSearchParams(window.location.search);
  const hashRaw = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : "";
  const hash = new URLSearchParams(hashRaw);

  const errDesc =
    search.get("error_description") ||
    hash.get("error_description") ||
    search.get("error") ||
    hash.get("error");
  const code = search.get("code");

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

  return {
    error: errDesc ? errDesc.replace(/\+/g, " ") : null,
    code,
  };
}

/** Live Supabase session state & callback handler for the console shell. */
export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  useEffect(() => {
    const { error: urlErr, code } = readAuthCallbackFromUrl();
    if (urlErr) setAuthError(urlErr);

    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setUser(next?.user ?? null);
      if (next?.user) setAuthError(null);
    });

    void (async () => {
      try {
        if (code) {
          const { data: cur } = await supabase.auth.getSession();
          if (!cur.session) {
            const { error: exErr } = await supabase.auth.exchangeCodeForSession(code);
            if (exErr) setAuthError(exErr.message);
          }
          const cleaned = new URL(window.location.href);
          cleaned.searchParams.delete("code");
          window.history.replaceState({}, "", cleaned.pathname + cleaned.search + cleaned.hash);
        }
        const { data, error } = await supabase.auth.getSession();
        if (error) setAuthError(error.message);
        setSession(data.session);
        setUser(data.session?.user ?? null);
      } catch (e) {
        setAuthError(e instanceof Error ? e.message : "Could not restore auth session.");
      } finally {
        setReady(true);
      }
    })();

    return () => sub.subscription.unsubscribe();
  }, []);

  return { session, user, ready, signedIn: !!user, authError, clearAuthError };
}
