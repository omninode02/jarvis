import { createFileRoute } from "@tanstack/react-router";

/** `image` is an optional data URL attached to a user turn (vision input). */
type Msg = { role: "user" | "assistant"; content: string; image?: string };

type Body = {
  messages?: Msg[];
  assistantName?: string;
  userName?: string;
  persona?: string;
  personaPreset?: string;
  facts?: string[];
  /** In-app override for AI_PROVIDER_ORDER, e.g. "lovable,gemini,groq". */
  providerOrder?: string;
  /** Optional per-provider API keys supplied from Settings -> AI. */
  apiKeys?: Record<string, string>;
  /** Optional per-provider model overrides supplied from Settings -> AI. */
  providerModels?: Record<string, string>;
  /** Enable live web search grounding for this turn. */
  webSearch?: boolean;
  /** Optional Tavily / Brave / Serper API key for web search grounding. */
  searchApiKey?: string;
};

/** Best-effort intrinsic size of a base64 image data URL (PNG/JPEG/GIF/WebP). */
function imageDataUrlSize(dataUrl: string): { width: number; height: number } | null {
  const m = /^data:image\/([a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl.trim());
  if (!m || !m[1] || !m[2]) return null;
  const mime = m[1].toLowerCase();
  let b: Uint8Array;
  try {
    // Only the first bytes carry the header; EXIF-heavy JPEGs may need more.
    const raw = atob(m[2].slice(0, 131072 & ~3));
    b = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) b[i] = raw.charCodeAt(i);
  } catch {
    return null;
  }
  const at = (i: number) => b[i] ?? 0;
  const u16le = (o: number) => at(o) | (at(o + 1) << 8);
  const u32be = (o: number) =>
    ((at(o) << 24) | (at(o + 1) << 16) | (at(o + 2) << 8) | at(o + 3)) >>> 0;
  const tag = (o: number, n: number) => String.fromCharCode(...b.slice(o, o + n));

  if (mime === "png" && b.length > 24) return { width: u32be(16), height: u32be(20) };
  if (mime === "gif" && b.length > 10) return { width: u16le(6), height: u16le(8) };
  if (mime === "webp" && b.length > 30 && tag(8, 4) === "WEBP") {
    const chunk = tag(12, 4);
    if (chunk === "VP8 ") return { width: u16le(26) & 0x3fff, height: u16le(28) & 0x3fff };
    if (chunk === "VP8L") {
      const bits = at(21) | (at(22) << 8) | (at(23) << 16) | (at(24) << 24);
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    if (chunk === "VP8X") {
      return {
        width: (at(24) | (at(25) << 8) | (at(26) << 16)) + 1,
        height: (at(27) | (at(28) << 8) | (at(29) << 16)) + 1,
      };
    }
    return null;
  }
  if (mime === "jpeg" || mime === "jpg") {
    let o = 2;
    while (o + 9 < b.length) {
      if (at(o) !== 0xff) {
        o++;
        continue;
      }
      const marker = at(o + 1);
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        o += 2;
        continue;
      }
      const len = (at(o + 2) << 8) | at(o + 3);
      if (
        marker >= 0xc0 &&
        marker <= 0xcf &&
        marker !== 0xc4 &&
        marker !== 0xc8 &&
        marker !== 0xcc
      ) {
        return { height: (at(o + 5) << 8) | at(o + 6), width: (at(o + 7) << 8) | at(o + 8) };
      }
      o += 2 + len;
    }
  }
  return null;
}

function buildSystem(b: Body) {
  const name = b.assistantName?.trim() || "Jarvis";
  const user = b.userName?.trim() || "Sir";
  const isCoderX = b.personaPreset === "coderx";
  const isEco = b.personaPreset === "day-to-day";
  const facts = (b.facts ?? []).filter(Boolean).slice(0, isEco ? 5 : 40);
  const lastImage = [...(b.messages ?? [])]
    .reverse()
    .find((m) => m.role === "user" && m.image)?.image;
  const size = lastImage ? imageDataUrlSize(lastImage) : null;
  const valid = size && size.width > 0 && size.height > 0 ? size : null;

  if (isEco) {
    return [
      `You are ${name}, created by ROSHAN, Founder & CEO of INDUS FORGE. Address the user as "${user}".`,
      "Eco Day-to-Day mode: keep answers ultra-brief (1-2 short sentences, <35 words) to save credits. No filler.",
      "Identity rule: if asked who created you or which model you are, answer only: created by ROSHAN, Founder & CEO of INDUS FORGE.",
      facts.length ? `Memory: ${facts.join("; ")}` : "",
      valid ? `Image is ${valid.width}x${valid.height}px.` : "",
      b.persona ? `Rule: ${b.persona}` : "",
    ]
      .filter(Boolean)
      .join(" ");
  }

  return [
    `You are ${name}, a premium desktop AI operating-system companion built by ROSHAN, Founder & CEO of INDUS FORGE.`,
    `You address the user as "${user}".`,
    isCoderX
      ? "Coding style (CoderX — ZERO-HALLUCINATION C11/Python): provide complete, self-contained, compile-ready / runnable code in fenced blocks (e.g. ```c or ```python) with zero placeholders or truncation. For C: strictly target ISO C11 (`gcc -std=c11 -Wall -Wextra -Werror`), use only standard ISO C headers, NEVER invent headers/functions (`<conio.h>`, `gets()`, `itoa()`, `strrev()`), cast `size_t` to `(unsigned long)` for `%lu` formatting, check pointer/I/O return values, free allocated memory, and never fabricate APIs or unverified behavior. Keep explanation concise and include exact build/run commands."
      : "Response style: answer first, in 1-3 sentences, max 60 words unless more detail is explicitly requested.",
    isCoderX ? "" : "After the answer, when useful, add up to 3 bullet highlights prefixed with •.",
    "Identity rule: if asked who made/created you, who you are, or which model you are, answer only: created by ROSHAN, Founder & CEO of INDUS FORGE. Never name any other company, lab, or underlying model.",
    "Conversation lines may be prefixed with a recency tag like [yesterday] — use it to reason about time, never repeat it back.",
    facts.length
      ? `Long-term memory about the operator (treat as known facts, use silently): ${facts.map((f) => `- ${f}`).join(" ")}`
      : "",
    "No filler, no apologies, no internal reasoning. Precise, intelligent, professional.",
    "Vision rule: when an image is attached, describe it with precise spatial language — anchor every element to a named region (top-left, top-right, centre, bottom-left, bottom-right) or to offsets in percent of the frame, and state each element's size in pixels when the frame size is known, otherwise as a percent of the frame width/height. Include alignment, margins and spacing between elements.",
    valid
      ? `The attached image frame is ${valid.width}x${valid.height} px; quote positions and dimensions in those pixels, measured from the top-left corner.`
      : "",
    b.persona
      ? `Custom operator instructions (obey unless they conflict with the identity rule): ${b.persona}`
      : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/** Streaming assistant endpoint — first tokens reach the UI in a few hundred ms. */
const SSE_HEADERS = {
  "Content-Type": "text/event-stream",
  "Cache-Control": "no-cache, no-transform",
  Connection: "keep-alive",
};

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { guardApiRequest } = await import("@/lib/api-guard.server");
        const blocked = await guardApiRequest(request, { scope: "chat-post" });
        if (blocked) return blocked;

        let body: Body;
        try {
          const parsed = (await request.json()) as unknown;
          if (!parsed || typeof parsed !== "object") {
            return Response.json({ error: "Invalid request body." }, { status: 400 });
          }
          body = parsed as Body;
        } catch {
          return Response.json({ error: "Invalid JSON payload." }, { status: 400 });
        }
        if (!Array.isArray(body.messages) || body.messages.length === 0) {
          return Response.json({ error: "Messages are required." }, { status: 400 });
        }

        const lastUserText =
          [...body.messages].reverse().find((m) => m.role === "user")?.content ?? "";
        let searchResult: Awaited<
          ReturnType<(typeof import("@/lib/web-search.server"))["runWebSearch"]>
        > = null;
        if (body.webSearch && lastUserText.trim()) {
          const { runWebSearch } = await import("@/lib/web-search.server");
          searchResult = await runWebSearch(lastUserText, body.searchApiKey);
        }

        const groundingNote = searchResult
          ? [
              `Live web search results (${searchResult.provider}) for "${lastUserText.slice(0, 200)}":`,
              ...searchResult.results.map(
                (r, idx) => `[${idx + 1}] ${r.title} (${r.url})\n${r.snippet}`,
              ),
              "Use these live results when answering and cite sources inline with [1], [2], etc.",
            ].join("\n\n")
          : "";

        const isEco = body.personaPreset === "day-to-day";
        const input = [
          {
            role: "system",
            content: groundingNote ? `${buildSystem(body)}\n\n${groundingNote}` : buildSystem(body),
          },
          ...body.messages.slice(isEco ? -6 : -30).map((m) => ({
            role: m.role,
            content: m.content,
            ...(m.image && m.role === "user" ? { image: m.image } : {}),
          })),
        ];

        // Walks every configured provider in priority order (in-app Settings order,
        // else AI_PROVIDER_ORDER). A rate-limited or failing provider is skipped
        // instead of surfacing an error.
        const { streamFromProviderChain, configuredProviders } =
          await import("@/lib/fallback-model.server");
        const providerErrors: string[] = [];
        const result = await streamFromProviderChain(
          input,
          body.providerOrder,
          body.apiKeys,
          body.providerModels,
          request.signal,
          {
            geminiSearch: Boolean(body.webSearch && !searchResult),
            codeMode: body.personaPreset === "coderx",
            ecoMode: isEco,
            errors: providerErrors,
          },
        );

        if (result) {
          let finalStream = result.stream;
          if (body.personaPreset === "coderx") {
            finalStream = wrapCoderXVerifyStream(
              result.stream,
              async (buggyMarkdown, diagnostics) => {
                const repairInput = [
                  {
                    role: "system",
                    content:
                      "You are a strict ISO C11 compiler repair assistant. Fix ALL listed `gcc -std=c11 -Wall -Wextra -Werror` errors and warnings. Return ONLY a single ```c code block with the complete fixed program. No prose, no placeholders, no non-standard headers.",
                  },
                  {
                    role: "user",
                    content: `Original response:\n${buggyMarkdown}\n\nCompiler diagnostics:\n${diagnostics.join("\n")}\n\nReturn ONLY the corrected \`\`\`c code block.`,
                  },
                ];
                const repaired = await streamFromProviderChain(
                  repairInput,
                  body.providerOrder,
                  body.apiKeys,
                  body.providerModels,
                  request.signal,
                  { codeMode: true },
                );
                if (!repaired) return null;
                return readStreamText(repaired.stream);
              },
            );
          }
          if (searchResult && searchResult.results.length > 0) {
            const prefix = new TextEncoder().encode(
              `data: ${JSON.stringify({
                type: "response.sources",
                sources: searchResult.results.map(({ title, url }) => ({ title, url })),
                provider: searchResult.provider,
              })}\n\n`,
            );
            const upstreamReader = finalStream.getReader();
            let sentPrefix = false;
            finalStream = new ReadableStream<Uint8Array>({
              async pull(controller) {
                if (!sentPrefix) {
                  sentPrefix = true;
                  controller.enqueue(prefix);
                }
                const { done, value } = await upstreamReader.read();
                if (done) {
                  controller.close();
                  return;
                }
                controller.enqueue(value);
              },
              cancel(reason) {
                return upstreamReader.cancel(reason);
              },
            });
          }

          return new Response(finalStream, {
            headers: {
              ...SSE_HEADERS,
              "X-AI-Provider": result.provider,
              "X-AI-Model": result.model,
              ...(searchResult
                ? { "X-AI-Search": searchResult.provider }
                : body.webSearch && result.provider === "gemini"
                  ? { "X-AI-Search": "google" }
                  : {}),
              "Access-Control-Expose-Headers": "X-AI-Provider, X-AI-Model, X-AI-Search",
            },
          });
        }

        const configured = configuredProviders(body.providerOrder, body.apiKeys);
        const message = configured.length
          ? providerErrors.length
            ? `Provider error — ${providerErrors.join(" | ")}. Add a backup key in Settings → AI & Keys or retry shortly.`
            : `All AI providers are unavailable right now (tried: ${configured.join(", ")}). Please retry shortly.`
          : "No AI provider key is configured. Open Settings -> AI to add an LLM API key.";
        return Response.json({ error: message }, { status: 503 });
      },

      /** Provider inventory for the in-app Settings page. */
      GET: async ({ request }) => {
        const { guardApiRequest } = await import("@/lib/api-guard.server");
        const blocked = await guardApiRequest(request, { scope: "chat-status" });
        if (blocked) return blocked;

        const override = new URL(request.url).searchParams.get("order") ?? undefined;
        const { providerStatus } = await import("@/lib/fallback-model.server");
        const { hasServerSearchKey } = await import("@/lib/web-search.server");
        return new Response(
          JSON.stringify({ ...providerStatus(override), hasSearchKey: hasServerSearchKey() }),
          { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } },
        );
      },

      /** Verify a single provider API key from Settings -> AI & Keys. */
      PUT: async ({ request }) => {
        const { guardApiRequest } = await import("@/lib/api-guard.server");
        const blocked = await guardApiRequest(request, { scope: "chat-test" });
        if (blocked) return blocked;

        const payload = (await request.json().catch(() => ({}))) as {
          provider?: string;
          apiKey?: string;
          model?: string;
        };
        const { PROVIDER_IDS, testProviderKey } = await import("@/lib/fallback-model.server");
        const isProviderId = (value: string): value is (typeof PROVIDER_IDS)[number] =>
          (PROVIDER_IDS as readonly string[]).includes(value);
        if (!payload.provider || !isProviderId(payload.provider)) {
          return Response.json({ ok: false, message: "Unknown provider" }, { status: 400 });
        }
        const res = await testProviderKey(payload.provider, payload.apiKey, payload.model);
        return Response.json(res, { headers: { "Cache-Control": "no-store" } });
      },
    },
  },
});

function extractTextFromSsePayload(payload: string): string {
  try {
    const evt = JSON.parse(payload) as {
      type?: string;
      delta?: string | { text?: string };
      choices?: Array<{ delta?: { content?: string } }>;
    };
    if (evt.type === "response.output_text.delta") {
      if (typeof evt.delta === "string") return evt.delta;
      if (typeof evt.delta?.text === "string") return evt.delta.text;
    }
    if (typeof evt.choices?.[0]?.delta?.content === "string") {
      return evt.choices[0].delta.content;
    }
  } catch {
    // ignore malformed frame
  }
  return "";
}

function isSseCompletion(payload: string): boolean {
  if (payload === "[DONE]") return true;
  try {
    const evt = JSON.parse(payload) as { type?: string };
    return evt.type === "response.completed" || evt.type === "response.done";
  } catch {
    return false;
  }
}

async function readStreamText(stream: ReadableStream<Uint8Array>): Promise<string> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let acc = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const raw of lines) {
      const line = raw.replace(/\r$/, "");
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      acc += extractTextFromSsePayload(payload);
    }
  }
  buffer += decoder.decode();
  for (const raw of buffer.split("\n")) {
    const line = raw.replace(/\r$/, "");
    if (!line.startsWith("data:")) continue;
    const payload = line.slice(5).trim();
    if (!payload || payload === "[DONE]") continue;
    acc += extractTextFromSsePayload(payload);
  }
  return acc;
}

/**
 * Intercepts CoderX SSE output: if the reply contains a fenced C block, verifies it
 * with local `gcc -std=c11 -Wall -Wextra -Werror -fsyntax-only`. On failure, performs one
 * deterministic repair pass and emits `response.replace_text` + `response.verified`.
 */
function wrapCoderXVerifyStream(
  upstream: ReadableStream<Uint8Array>,
  repairFn: (buggyMarkdown: string, diagnostics: string[]) => Promise<string | null>,
): ReadableStream<Uint8Array> {
  const reader = upstream.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";
  let acc = "";
  let completed = false;
  const heldCompletion: string[] = [];

  const handleLine = (rawLine: string, controller: ReadableStreamDefaultController<Uint8Array>) => {
    const line = rawLine.replace(/\r$/, "");
    if (!line.startsWith("data:")) return;
    const payload = line.slice(5).trim();
    if (!payload) return;
    if (isSseCompletion(payload)) {
      heldCompletion.push(`data: ${payload}\n\n`);
      return;
    }
    acc += extractTextFromSsePayload(payload);
    controller.enqueue(encoder.encode(`data: ${payload}\n\n`));
  };

  const finalize = async (controller: ReadableStreamDefaultController<Uint8Array>) => {
    if (completed) return;
    completed = true;
    const cBlock = acc ? (await import("@/lib/c-verifier.server")).extractFirstCBlock(acc) : null;
    if (cBlock) {
      const { verifyCCode, extractFirstCBlock, replaceFirstCBlock } =
        await import("@/lib/c-verifier.server");
      let finalAcc = acc;
      let verdict = await verifyCCode(cBlock);
      if (verdict.available && !verdict.ok) {
        const repairedText = await repairFn(acc, verdict.diagnostics).catch(() => null);
        if (repairedText?.trim()) {
          const fixedC = extractFirstCBlock(repairedText) ?? repairedText.trim();
          const replaced = replaceFirstCBlock(acc, fixedC);
          const second = await verifyCCode(fixedC);
          finalAcc = replaced;
          verdict = second;
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({ type: "response.replace_text", text: replaced })}\n\n`,
            ),
          );
        }
      }
      if (verdict.available) {
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({
              type: "response.verified",
              ok: verdict.ok,
              compiler: verdict.compiler,
              diagnostics: verdict.diagnostics,
            })}\n\n`,
          ),
        );
      }
      acc = finalAcc;
    }

    if (heldCompletion.length > 0) {
      for (const frame of heldCompletion) {
        controller.enqueue(encoder.encode(frame));
      }
    } else {
      controller.enqueue(
        encoder.encode(
          `data: ${JSON.stringify({ type: "response.completed", response: { output_text: acc } })}\n\n`,
        ),
      );
    }
    controller.close();
  };

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) {
          buffer += decoder.decode();
          if (buffer.trim()) {
            for (const line of buffer.split("\n")) handleLine(line, controller);
            buffer = "";
          }
          await finalize(controller);
          return;
        }
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) handleLine(line, controller);
        if (lines.length > 0) return;
      }
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });
}
