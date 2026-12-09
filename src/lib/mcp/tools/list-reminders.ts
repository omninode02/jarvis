import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { failure, ok, supabaseForUser, unauthenticated } from "../supabase";

export default defineTool({
  name: "list_reminders",
  title: "List reminders",
  description: "List the operator's J.A.R.V.I.S. reminders, soonest due first.",
  inputSchema: {
    limit: z.number().int().min(1).max(100).default(25).describe("How many reminders to return."),
    include_fired: z.boolean().default(false).describe("Include reminders that already fired."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ limit, include_fired }, ctx) => {
    if (!ctx.isAuthenticated()) return unauthenticated();
    let query = supabaseForUser(ctx)
      .from("reminders")
      .select("id, text, due_at, fired, created_at")
      .order("due_at", { ascending: true })
      .limit(limit);
    if (!include_fired) query = query.eq("fired", false);
    const { data, error } = await query;
    if (error) return failure(error.message);
    return ok({ reminders: data ?? [] });
  },
});
