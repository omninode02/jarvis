import { useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import type { Message } from "@/components/Chat/ChatPanel";
import type { AssistantSettings } from "@/hooks/useSettings";
import type { Reminder } from "@/services/proactive";
import {
  ensureConversation,
  loadMessages,
  loadReminders,
  loadSettings,
  saveSettings,
  syncMessages,
  syncReminders,
} from "@/lib/cloud";

type Args = {
  user: User | null;
  localReady: boolean;
  settings: AssistantSettings;
  applySettings: (partial: Partial<AssistantSettings>, markDirty?: boolean) => void;
  messages: Message[];
  setMessages: (list: Message[]) => void;
  reminders: Reminder[];
  setReminders: (list: Reminder[]) => void;
};

const DEBOUNCE_MS = 1200;

/** Two-way sync of transcript, settings and reminders with the signed-in user's cloud row. */
export function useCloudSync({
  user,
  localReady,
  settings,
  applySettings,
  messages,
  setMessages,
  reminders,
  setReminders,
}: Args) {
  const [hydrated, setHydrated] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const hydratedFor = useRef<string | null>(null);
  const skipSettingsPushRef = useRef(false);

  const remindersRef = useRef(reminders);
  remindersRef.current = reminders;

  // Pull the cloud copy once per sign-in, merging with any local pending reminders.
  useEffect(() => {
    if (!user || !localReady) {
      if (!user) {
        setHydrated(false);
        setConversationId(null);
        hydratedFor.current = null;
      }
      return;
    }
    if (hydratedFor.current === user.id) return;
    hydratedFor.current = user.id;

    let cancelled = false;
    void (async () => {
      const convo = await ensureConversation(user.id);
      const [cloudSettings, cloudReminders, cloudMessages] = await Promise.all([
        loadSettings(user.id),
        loadReminders(user.id),
        convo ? loadMessages(convo) : Promise.resolve([] as Message[]),
      ]);
      if (cancelled) return;
      setConversationId(convo);
      if (cloudSettings) {
        skipSettingsPushRef.current = true;
        applySettings(cloudSettings, false);
      }
      if (cloudMessages.length > 0) setMessages(cloudMessages);
      if (cloudReminders.length > 0) {
        const byId = new Map<string, Reminder>();
        for (const r of cloudReminders) byId.set(r.id, { kind: "reminder", ...r });
        for (const r of remindersRef.current) byId.set(r.id, r);
        setReminders(Array.from(byId.values()));
      }
      setHydrated(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [user, localReady, applySettings, setMessages, setReminders]);

  // Push settings.
  useEffect(() => {
    if (!user || !hydrated) return;
    if (skipSettingsPushRef.current) {
      skipSettingsPushRef.current = false;
      return;
    }
    const id = setTimeout(() => void saveSettings(user.id, settings), DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [user, hydrated, settings]);

  // Push transcript.
  useEffect(() => {
    if (!user || !hydrated || !conversationId) return;
    const id = setTimeout(() => void syncMessages(user.id, conversationId, messages), DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [user, hydrated, conversationId, messages]);

  // Push reminders.
  useEffect(() => {
    if (!user || !hydrated) return;
    const id = setTimeout(() => void syncReminders(user.id, reminders), DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [user, hydrated, reminders]);

  return { hydrated, conversationId };
}
