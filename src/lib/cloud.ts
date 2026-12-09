import { supabase } from "@/integrations/supabase/client";
import type { Message } from "@/components/Chat/ChatPanel";
import type { AssistantSettings } from "@/hooks/useSettings";
import type { Reminder } from "@/services/proactive";

const CONVERSATION_TITLE = "Main session";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Returns the user's single rolling conversation, creating it on first use. */
export async function ensureConversation(userId: string): Promise<string | null> {
  try {
    const { data: existing, error: selErr } = await supabase
      .from("conversations")
      .select("id")
      .eq("user_id", userId)
      .eq("archived", false)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (selErr) return null;
    if (existing?.id) return existing.id;

    const { data, error } = await supabase
      .from("conversations")
      .insert({ user_id: userId, title: CONVERSATION_TITLE })
      .select("id")
      .single();
    if (error) return null;
    return data.id;
  } catch {
    return null;
  }
}

export async function loadSettings(userId: string): Promise<Partial<AssistantSettings> | null> {
  try {
    const { data } = await supabase
      .from("user_settings")
      .select("extra")
      .eq("user_id", userId)
      .maybeSingle();
    const extra = data?.extra;
    if (extra && typeof extra === "object" && !Array.isArray(extra) && Object.keys(extra).length > 0) {
      return extra as Partial<AssistantSettings>;
    }
    return null;
  } catch {
    return null;
  }
}

export async function saveSettings(userId: string, settings: AssistantSettings) {
  try {
    await supabase.from("user_settings").upsert(
      {
        user_id: userId,
        assistant_name: settings.assistantName,
        voice_name: settings.voiceLabel,
        extra: settings as unknown as never,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );
  } catch {
    /* keep local copy */
  }
}

export async function loadMessages(conversationId: string): Promise<Message[]> {
  try {
    const { data } = await supabase
      .from("messages")
      .select("id, role, content, created_at")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true });
    return (data ?? []).map((row) => ({
      id: row.id,
      role: row.role === "user" ? "user" : "assistant",
      content: row.content,
      at: new Date(row.created_at).getTime(),
    }));
  } catch {
    return [];
  }
}

/** Mirrors the recent transcript into the cloud safely (UUID-filtered, bounded query size). */
export async function syncMessages(userId: string, conversationId: string, messages: Message[]) {
  try {
    const syncable = messages.filter((m) => UUID_RE.test(m.id)).slice(-80);
    if (syncable.length > 0) {
      await supabase.from("messages").upsert(
        syncable.map((m) => ({
          id: m.id,
          conversation_id: conversationId,
          user_id: userId,
          role: m.role,
          content: m.content,
          created_at: new Date(m.at ?? Date.now()).toISOString(),
        })),
        { onConflict: "id" },
      );
    }

    const keep = syncable.map((m) => m.id);
    const query = supabase.from("messages").delete().eq("conversation_id", conversationId);
    await (keep.length > 0 ? query.not("id", "in", `(${keep.join(",")})`) : query);
    await supabase
      .from("conversations")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", conversationId);
  } catch {
    /* keep local copy */
  }
}

export async function loadReminders(userId: string): Promise<Reminder[]> {
  try {
    const { data } = await supabase
      .from("reminders")
      .select("id, text, due_at, fired")
      .eq("user_id", userId)
      .eq("fired", false)
      .order("due_at", { ascending: true });
    return (data ?? []).map((row) => ({
      id: row.id,
      text: row.text,
      dueAt: new Date(row.due_at).getTime(),
      fired: row.fired,
    }));
  } catch {
    return [];
  }
}

export async function syncReminders(userId: string, reminders: Reminder[]) {
  try {
    const syncable = reminders.filter((r) => UUID_RE.test(r.id)).slice(0, 50);
    if (syncable.length > 0) {
      await supabase.from("reminders").upsert(
        syncable.map((r) => ({
          id: r.id,
          user_id: userId,
          text: r.text,
          due_at: new Date(r.dueAt).toISOString(),
          fired: r.fired,
        })),
        { onConflict: "id" },
      );
    }

    const keep = syncable.map((r) => r.id);
    const query = supabase.from("reminders").delete().eq("user_id", userId);
    await (keep.length > 0 ? query.not("id", "in", `(${keep.join(",")})`) : query);
  } catch {
    /* keep local copy */
  }
}
