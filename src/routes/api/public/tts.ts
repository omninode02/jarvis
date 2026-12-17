import { createFileRoute } from "@tanstack/react-router";

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/audio/speech";
const MAX_CHARS = 2000;

export const Route = createFileRoute("/api/public/tts")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { guardApiRequest } = await import("@/lib/api-guard.server");
        const blocked = await guardApiRequest(request, { scope: "tts" });
        if (blocked) return blocked;

        let text: unknown;
        try {
          text = (await request.json())?.text;
        } catch {
          return Response.json({ error: "Invalid request body" }, { status: 400 });
        }
        if (typeof text !== "string" || !text.trim()) {
          return Response.json({ error: "Missing text" }, { status: 400 });
        }
        const input = text.trim().slice(0, MAX_CHARS);

        const apiKey = process.env["LOVABLE_API_KEY"];
        if (!apiKey) {
          return Response.json({ error: "Voice service is not configured" }, { status: 500 });
        }

        let upstream: Response;
        try {
          upstream = await fetch(GATEWAY_URL, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${apiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: "openai/gpt-4o-mini-tts",
              input,
              voice: "alloy",
              stream_format: "sse",
              response_format: "pcm",
            }),
            signal: AbortSignal.timeout(25_000),
          });
        } catch {
          return Response.json(
            { error: "Voice service is unreachable right now." },
            { status: 502 },
          );
        }

        if (!upstream.ok) {
          const detail = await upstream.text().catch(() => "");
          return Response.json(
            {
              error: `Voice generation failed [${upstream.status}]${detail ? `: ${detail.slice(0, 200)}` : ""}`,
            },
            { status: upstream.status },
          );
        }

        return new Response(upstream.body, {
          headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store" },
        });
      },
    },
  },
});
