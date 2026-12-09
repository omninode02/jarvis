import { auth, defineMcp } from "@lovable.dev/mcp-js";
import listConversations from "./tools/list-conversations";
import getConversation from "./tools/get-conversation";
import listReminders from "./tools/list-reminders";
import createReminder from "./tools/create-reminder";
import completeReminder from "./tools/complete-reminder";
import getAssistantProfile from "./tools/get-assistant-profile";

// The OAuth issuer must be the direct Supabase host; the project ref is the only
// value that survives publish unchanged.
const projectRef = import.meta.env["VITE_SUPABASE_PROJECT_ID"] ?? "project-ref-unset";

export default defineMcp({
  name: "jarvis01",
  title: "jarvis01",
  version: "0.1.0",
  instructions:
    "Tools for the J.A.R.V.I.S. AI OS. Read the signed-in operator's conversations and messages, manage their reminders, and read their assistant profile and settings. All data is scoped to the authenticated user.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [
    listConversations,
    getConversation,
    listReminders,
    createReminder,
    completeReminder,
    getAssistantProfile,
  ] as unknown as Parameters<typeof defineMcp>[0]["tools"],
});
