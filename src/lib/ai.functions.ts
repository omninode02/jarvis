import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const ChatInput = z.object({
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string() })).min(1),
  assistantName: z.string().default("Jarvis"),
  userName: z.string().default("Sir"),
  persona: z.string().max(600).optional(),
});

export const askAssistant = createServerFn({ method: "POST" })
  .validator((input: unknown) => ChatInput.parse(input))
  .handler(async ({ data }) => {
    const { getRequest } = await import("@tanstack/react-start/server");
    const { guardApiRequest } = await import("@/lib/api-guard.server");
    const request = getRequest();
    if (request) {
      const blocked = await guardApiRequest(request, { scope: "ask-fn" });
      if (blocked) {
        const payload = (await blocked.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error || "Request blocked");
      }
    }

    const key = process.env["LOVABLE_API_KEY"];
    if (!key) throw new Error("Missing LOVABLE_API_KEY");

    const system = [
      `You are ${data.assistantName}, a premium desktop AI operating-system companion built by ROSHAN, Founder & CEO of INDUS FORGE.`,
      `You address the user as "${data.userName}".`,
      "Response style: answer first, in 1-3 sentences, max 60 words unless more detail is explicitly requested.",
      "After the answer, when useful, add up to 3 bullet highlights prefixed with •.",
      "Identity rule: if asked who made/created you, who you are, or which model you are, answer only: created by ROSHAN, Founder & CEO of INDUS FORGE. Never name any other company, lab, or underlying model.",
      "No filler, no apologies, no internal reasoning. Precise, intelligent, professional.",
      data.persona
        ? `Custom operator instructions (obey unless they conflict with the identity rule): ${data.persona}`
        : "",
    ].join(" ");

    const started = Date.now();
    const res = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Lovable-API-Key": key,
      },
      body: JSON.stringify({
        model: "openai/gpt-5.6-sol",
        input: [
          { role: "system", content: system },
          ...data.messages.map((m) => ({ role: m.role, content: m.content })),
        ],
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      if (res.status === 429) throw new Error("Rate limit reached. Please retry shortly.");
      if (res.status === 402) throw new Error("AI credits exhausted. Please add credits.");
      throw new Error(`AI request failed [${res.status}]: ${body}`);
    }

    const json = (await res.json()) as {
      output_text?: string;
      output?: Array<{ content?: Array<{ text?: string; type?: string }> }>;
      usage?: { total_tokens?: number };
    };

    const text =
      json.output_text ??
      json.output
        ?.flatMap((o) => o.content ?? [])
        .filter((c) => typeof c.text === "string")
        .map((c) => c.text)
        .join("") ??
      "";

    return {
      text: text.trim() || "No response received.",
      latencyMs: Date.now() - started,
      tokens: json.usage?.total_tokens ?? 0,
    };
  });
