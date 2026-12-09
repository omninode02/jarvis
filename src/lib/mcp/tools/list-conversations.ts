import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { failure, ok, supabaseForUser, unauthenticated } from "../supabase";

export default defineTool({
  name: "list_conversations",
  title: "List conversations",
  description: "List the signed-in operator's J.A.R.V.I.S. conversations, newest first.",
  inputSchema: {
    limit: z.number().int().min(1).max(50).default(20).describe("How many conversations to return."),
    include_archived: z.boolean().default(false).describe("Include archived conversations."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ limit, include_archived }, ctx) => {
    if (!ctx.isAuthenticated()) return unauthenticated();
    let query = supabaseForUser(ctx)
      .from("conversations")
      .select("id, title, archived, created_at, updated_at")
      .order("updated_at", { ascending: false })
      .limit(limit);
    if (!include_archived) query = query.eq("archived", false);
    const { data, error } = await query;
    if (error) return failure(error.message);
    return ok({ conversations: data ?? [] });
  },
});
