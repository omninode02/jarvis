import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { failure, ok, supabaseForUser, unauthenticated } from "../supabase";

export default defineTool({
  name: "get_conversation",
  title: "Get conversation messages",
  description: "Read the messages of one of the operator's J.A.R.V.I.S. conversations, oldest first.",
  inputSchema: {
    conversation_id: z.string().uuid().describe("The conversation id from list_conversations."),
    limit: z.number().int().min(1).max(200).default(50).describe("Maximum messages to return."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ conversation_id, limit }, ctx) => {
    if (!ctx.isAuthenticated()) return unauthenticated();
    const { data, error } = await supabaseForUser(ctx)
      .from("messages")
      .select("id, role, content, created_at")
      .eq("conversation_id", conversation_id)
      .order("created_at", { ascending: true })
      .limit(limit);
    if (error) return failure(error.message);
    return ok({ conversation_id, messages: data ?? [] });
  },
});
