import { supabase } from "@/integrations/supabase/client";
import type { Message } from "@/components/Chat/ChatPanel";
import type { AssistantSettings } from "@/hooks/useSettings";
import type { Reminder } from "@/services/proactive";

const CONVERSATION_TITLE = "Main session";

/** Returns the user's single rolling conversation, creating it on first use. */
export async function ensureConversation(userId: string): Promise<string | null> {
  const { data: existing } = await supabase
    .from("conversations")
    .select("id")
    .eq("user_id", userId)
    .eq("archived", false)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (existing?.id) return existing.id;

  const { data, error } = await supabase
    .from("conversations")
    .insert({ user_id: userId, title: CONVERSATION_TITLE })
    .select("id")
    .single();
  if (error) return null;
  return data.id;
}

export async function loadSettings(userId: string): Promise<Partial<AssistantSettings> | null> {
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
}

export async function saveSettings(userId: string, settings: AssistantSettings) {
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
}

export async function loadMessages(conversationId: string): Promise<Message[]> {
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
}

/** Mirrors the local transcript into the cloud: upserts current rows, drops deleted ones. */
export async function syncMessages(userId: string, conversationId: string, messages: Message[]) {
  if (messages.length > 0) {
    await supabase.from("messages").upsert(
      messages.map((m) => ({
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

  const keep = messages.map((m) => m.id);
  const query = supabase.from("messages").delete().eq("conversation_id", conversationId);
  await (keep.length > 0 ? query.not("id", "in", `(${keep.join(",")})`) : query);
  await supabase
    .from("conversations")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", conversationId);
}

export async function loadReminders(userId: string): Promise<Reminder[]> {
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
}

export async function syncReminders(userId: string, reminders: Reminder[]) {
  if (reminders.length > 0) {
    await supabase.from("reminders").upsert(
      reminders.map((r) => ({
        id: r.id,
        user_id: userId,
        text: r.text,
        due_at: new Date(r.dueAt).toISOString(),
        fired: r.fired,
      })),
      { onConflict: "id" },
    );
  }

  const keep = reminders.map((r) => r.id);
  const query = supabase.from("reminders").delete().eq("user_id", userId);
  await (keep.length > 0 ? query.not("id", "in", `(${keep.join(",")})`) : query);
}
