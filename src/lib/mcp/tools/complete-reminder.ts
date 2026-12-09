import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { failure, ok, supabaseForUser, unauthenticated } from "../supabase";

export default defineTool({
  name: "complete_reminder",
  title: "Complete reminder",
  description: "Mark one of the operator's reminders as fired/done.",
  inputSchema: {
    reminder_id: z.string().uuid().describe("The reminder id from list_reminders."),
  },
  annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ reminder_id }, ctx) => {
    if (!ctx.isAuthenticated()) return unauthenticated();
    const { data, error } = await supabaseForUser(ctx)
      .from("reminders")
      .update({ fired: true })
      .eq("id", reminder_id)
      .select("id, text, due_at, fired")
      .maybeSingle();
    if (error) return failure(error.message);
    if (!data) return failure("No reminder with that id belongs to you.");
    return ok({ reminder: data });
  },
});
