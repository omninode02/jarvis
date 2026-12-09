import { defineTool } from "@lovable.dev/mcp-js";
import { failure, ok, supabaseForUser, unauthenticated } from "../supabase";

export default defineTool({
  name: "get_assistant_profile",
  title: "Get assistant profile",
  description: "Read the operator's J.A.R.V.I.S. profile and assistant settings (name, wake word, voice, toggles).",
  inputSchema: {},
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async (_input, ctx) => {
    if (!ctx.isAuthenticated()) return unauthenticated();
    const supabase = supabaseForUser(ctx);
    const [settings, profile] = await Promise.all([
      supabase
        .from("user_settings")
        .select(
          "assistant_name, wake_word, voice_name, voice_enabled, speech_rate, proactive_enabled, automation_enabled, accent_color",
        )
        .maybeSingle(),
      supabase.from("profiles").select("display_name, avatar_url").maybeSingle(),
    ]);
    if (settings.error) return failure(settings.error.message);
    if (profile.error) return failure(profile.error.message);
    return ok({ profile: profile.data, settings: settings.data });
  },
});
