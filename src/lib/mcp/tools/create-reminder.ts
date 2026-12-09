import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { failure, ok, supabaseForUser, unauthenticated } from "../supabase";

export default defineTool({
  name: "create_reminder",
  title: "Create reminder",
  description: "Create a reminder for the operator that J.A.R.V.I.S. will surface when it is due.",
  inputSchema: {
    text: z.string().trim().min(1).max(500).describe("What the reminder is about."),
    due_at: z.string().datetime({ offset: true }).describe("When it is due, as an ISO 8601 timestamp."),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  handler: async ({ text, due_at }, ctx) => {
    if (!ctx.isAuthenticated()) return unauthenticated();
    const userId = ctx.getUserId();
    if (!userId) return unauthenticated();
    const { data, error } = await supabaseForUser(ctx)
      .from("reminders")
      .insert({ user_id: userId, text, due_at })
      .select("id, text, due_at, fired")
      .single();
    if (error) return failure(error.message);
    return ok({ reminder: data });
  },
});
