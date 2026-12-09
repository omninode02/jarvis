// Multi-provider model chain. Every provider emits the same Responses-style SSE
// events the UI already parses, so no client changes are needed.
//
// Priority order is configurable with AI_PROVIDER_ORDER, e.g.
//   AI_PROVIDER_ORDER="lovable,openai,gemini,groq,xai,openrouter"
// Providers without a configured key are skipped automatically.

/** `image` is a data URL (`data:image/png;base64,...`) attached to that turn. */
type Turn = { role: string; content: string; image?: string };

/** Responses API content blocks (Lovable Gateway / OpenAI). */
function responsesInput(input: Turn[]) {
  return input.map((m) =>
    m.image
      ? {
          role: m.role,
          content: [
            { type: "input_text", text: m.content },
            { type: "input_image", image_url: m.image },
          ],
        }
      : { role: m.role, content: m.content },
  );
}

/** OpenAI-compatible /chat/completions content blocks. */
function chatMessages(input: Turn[]) {
  return input.map((m) =>
    m.image
      ? {
          role: m.role,
          content: [
            { type: "text", text: m.content },
            { type: "image_url", image_url: { url: m.image } },
          ],
        }
      : { role: m.role, content: m.content },
  );
}

/** Splits a data URL into the parts Gemini's inlineData expects. */
function inlineData(dataUrl: string) {
  const match = /^data:([^;,]+);base64,(.+)$/s.exec(dataUrl);
  if (!match) return null;
  return { mimeType: match[1]!, data: match[2]! };
}


export type ProviderId = "lovable" | "openai" | "gemini" | "groq" | "xai" | "openrouter";

const DEFAULT_ORDER: ProviderId[] = ["lovable", "openai", "gemini", "groq", "xai", "openrouter"];

function sse(event: unknown) {
  return `data: ${JSON.stringify(event)}\n\n`;
}

function env(name: string) {
  return process.env[name]?.trim() || undefined;
}

export const PROVIDER_IDS = DEFAULT_ORDER;

/**
 * Reads the priority order, ignoring unknown ids. An in-app override (from the
 * Settings page) wins over the AI_PROVIDER_ORDER env var.
 */
export function providerOrder(override?: string): ProviderId[] {
  const raw = override?.trim() || env("AI_PROVIDER_ORDER");
  if (!raw) return DEFAULT_ORDER;
  const parsed = raw
    .split(/[,\s]+/)
    .map((p) => p.toLowerCase() as ProviderId)
    .filter((p) => DEFAULT_ORDER.includes(p));
  // Anything the operator omitted still runs last, so a typo never kills chat.
  return [...parsed, ...DEFAULT_ORDER.filter((p) => !parsed.includes(p))];
}

function cleanKey(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/** A Google key pasted into OPENAI_API_KEY is still usable — route it to Gemini. */
function keys(overrides?: Partial<Record<ProviderId, string>>) {
  const openaiRaw = cleanKey(overrides?.openai) || env("OPENAI_API_KEY");
  const openai = openaiRaw?.startsWith("sk-") ? openaiRaw : undefined;
  const gemini =
    cleanKey(overrides?.gemini) ||
    env("GEMINI_API_KEY") ||
    env("GOOGLE_AI_API_KEY") ||
    (openaiRaw && !openai ? openaiRaw : undefined);
  return {
    lovable: cleanKey(overrides?.lovable) || env("LOVABLE_API_KEY"),
    openai,
    gemini,
    groq: cleanKey(overrides?.groq) || env("GROQ_API_KEY"),
    xai: cleanKey(overrides?.xai) || env("XAI_API_KEY") || env("GROK_API_KEY"),
    openrouter: cleanKey(overrides?.openrouter) || env("OPENROUTER_API_KEY"),
  } satisfies Record<ProviderId, string | undefined>;
}

const DEFAULT_MODELS: Record<ProviderId, string> = {
  lovable: "openai/gpt-5.6-terra",
  openai: "gpt-4.1-mini",
  gemini: "gemini-3.5-flash-lite",
  groq: "llama-3.3-70b-versatile",
  xai: "grok-4-fast",
  openrouter: "google/gemini-2.5-flash",
};

/** Combines caller abort with an upstream header timeout so stalled providers fail fast. */
function upstreamSignal(parent?: AbortSignal, timeoutMs = 10_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("Upstream provider timed out")), timeoutMs);
  const onParentAbort = () => controller.abort(parent?.reason);
  if (parent) {
    if (parent.aborted) controller.abort(parent.reason);
    else parent.addEventListener("abort", onParentAbort, { once: true });
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      parent?.removeEventListener("abort", onParentAbort);
    },
  };
}

function resolveModel(id: ProviderId, overrides?: Partial<Record<ProviderId, string>>) {
  const envName = `${id.toUpperCase()}_MODEL`;
  return cleanKey(overrides?.[id]) || env(envName) || DEFAULT_MODELS[id];
}

async function fail(provider: string, res: Response, errors?: string[]) {
  const body = await res.text().catch(() => "");
  console.error(`[ai] ${provider} failed [${res.status}]: ${body.slice(0, 300)}`);
  let detail = `HTTP ${res.status}`;
  try {
    const parsed = JSON.parse(body) as { error?: { message?: string }; message?: string };
    const msg = parsed.error?.message || parsed.message;
    if (msg) detail = `${res.status}: ${msg.slice(0, 180)}`;
  } catch {
    if (body.trim()) detail = `${res.status}: ${body.trim().slice(0, 120)}`;
  }
  errors?.push(`${provider} (${detail})`);
  return null;
}

/** Lovable AI Gateway — native Responses SSE. */
async function lovableStream(
  key: string,
  model: string,
  input: Turn[],
  signal?: AbortSignal,
  ecoMode = false,
  errors?: string[],
) {
  const gate = upstreamSignal(signal);
  try {
    const res = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Lovable-API-Key": key,
        "X-Lovable-AIG-SDK": "fetch",
      },
      body: JSON.stringify({
        model,
        stream: true,
        input: responsesInput(input),
        ...(ecoMode ? { max_output_tokens: 180 } : {}),
      }),
      signal: gate.signal,
    });
    if (!res.ok || !res.body) return fail("lovable", res, errors);
    return res.body;
  } finally {
    gate.cleanup();
  }
}

/** OpenAI Responses API — identical event shape, passthrough. */
async function openAiStream(
  key: string,
  model: string,
  input: Turn[],
  signal?: AbortSignal,
  codeMode = false,
  ecoMode = false,
  errors?: string[],
) {
  const gate = upstreamSignal(signal);
  try {
    const isReasoning = /^gpt-5|^o[1-9]/i.test(model);
    const res = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        stream: true,
        input: responsesInput(input),
        ...(ecoMode ? { max_output_tokens: 180 } : {}),
        ...(isReasoning ? { reasoning: { effort: "low" } } : codeMode ? { temperature: 0 } : {}),
      }),
      signal: gate.signal,
    });
    if (!res.ok || !res.body) return fail("openai", res, errors);
    return res.body;
  } finally {
    gate.cleanup();
  }
}

/**
 * Shared reader for OpenAI-compatible /chat/completions SSE (Groq, xAI, OpenRouter)
 * reshaped into Responses-style deltas.
 */
async function chatCompletionsStream(
  label: string,
  url: string,
  key: string,
  model: string,
  input: Turn[],
  extraHeaders: Record<string, string> = {},
  signal?: AbortSignal,
  codeMode = false,
  ecoMode = false,
  errors?: string[],
) {
  const gate = upstreamSignal(signal);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, ...extraHeaders },
      body: JSON.stringify({
        model,
        stream: true,
        ...(codeMode ? { temperature: 0 } : {}),
        ...(ecoMode ? { max_tokens: 180 } : {}),
        messages: chatMessages(input),
      }),
      signal: gate.signal,
    });
    if (!res.ok || !res.body) return fail(label, res, errors);

    return transform(res.body, (payload, push, pushEvent) => {
      const chunk = JSON.parse(payload) as {
        error?: { message?: string };
        choices?: Array<{
          delta?: { content?: string | null };
          message?: { content?: string | null };
        }>;
      };
      if (chunk.error?.message) {
        pushEvent({ type: "response.error", error: { message: `${label}: ${chunk.error.message}` } });
        return;
      }
      const text = chunk.choices?.[0]?.delta?.content ?? chunk.choices?.[0]?.message?.content ?? "";
      if (text) push(text);
    }, label);
  } finally {
    gate.cleanup();
  }
}

/** Gemini streamGenerateContent reshaped into Responses-style deltas (plus optional Google Search grounding). */
async function geminiStream(
  key: string,
  model: string,
  input: Turn[],
  signal?: AbortSignal,
  webSearch = false,
  codeMode = false,
  ecoMode = false,
  errors?: string[],
) {
  const system = input.find((m) => m.role === "system")?.content;
  const contents = input
    .filter((m) => m.role !== "system")
    .map((m) => {
      const image = m.image ? inlineData(m.image) : null;
      return {
        role: m.role === "assistant" ? "model" : "user",
        parts: image ? [{ text: m.content }, { inlineData: image }] : [{ text: m.content }],
      };
    });

  // Disable thinking on flash models so first tokens arrive immediately instead of waiting on reasoning.
  const send = async (targetModel: string, withThinkingZero: boolean, withSearchTool: boolean) => {
    const gate = upstreamSignal(signal);
    const generationConfig: Record<string, unknown> = {
      ...(codeMode ? { temperature: 0 } : {}),
      ...(ecoMode ? { maxOutputTokens: 180 } : {}),
      ...(withThinkingZero ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
    };
    try {
      return await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:streamGenerateContent?alt=sse`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({
            contents,
            ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
            ...(Object.keys(generationConfig).length > 0 ? { generationConfig } : {}),
            ...(withSearchTool ? { tools: [{ google_search: {} }] } : {}),
          }),
          signal: gate.signal,
        },
      );
    } finally {
      gate.cleanup();
    }
  };

  const candidates = Array.from(new Set([model, "gemini-3.5-flash-lite", "gemini-flash-latest"]));
  let res: Response | null = null;
  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i]!;
    const disableThinking = /flash/i.test(candidate) && !/2\.0|1\.5/i.test(candidate);
    res = await send(candidate, disableThinking, webSearch);
    if (res.status === 400 && (disableThinking || webSearch)) {
      res = await send(candidate, false, false);
    }
    if (res.ok && res.body) break;
    const status = res.status;
    await fail(`gemini:${candidate}`, res, errors);
    res = null;
    // Only try another Gemini model alias on 404 (deprecated model) or 503 (model overload).
    if ((status !== 404 && status !== 503) || i === candidates.length - 1) break;
  }
  if (!res || !res.ok || !res.body) return null;

  const seenUrls = new Set<string>();
  return transform(res.body, (payload, push, pushEvent) => {
    const chunk = JSON.parse(payload) as {
      error?: { message?: string };
      promptFeedback?: { blockReason?: string };
      candidates?: Array<{
        finishReason?: string;
        content?: { parts?: Array<{ text?: string; thought?: boolean }> };
        groundingMetadata?: {
          groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
        };
      }>;
    };
    if (chunk.error?.message) {
      pushEvent({ type: "response.error", error: { message: `gemini: ${chunk.error.message}` } });
      return;
    }
    if (chunk.promptFeedback?.blockReason) {
      pushEvent({
        type: "response.error",
        error: { message: `gemini blocked prompt (${chunk.promptFeedback.blockReason})` },
      });
      return;
    }
    const cand = chunk.candidates?.[0];
    const text = (cand?.content?.parts ?? [])
      .filter((p) => !p.thought)
      .map((p) => p.text ?? "")
      .join("");
    if (text) push(text);
    else if (
      cand?.finishReason &&
      ["SAFETY", "PROHIBITED_CONTENT", "RECITATION", "BLOCKLIST", "SPII"].includes(cand.finishReason)
    ) {
      pushEvent({
        type: "response.error",
        error: { message: `gemini stopped (${cand.finishReason})` },
      });
    }

    const chunks = cand?.groundingMetadata?.groundingChunks ?? [];
    const newSources: Array<{ title: string; url: string }> = [];
    for (const c of chunks) {
      const url = c.web?.uri?.trim();
      if (!url || seenUrls.has(url)) continue;
      seenUrls.add(url);
      newSources.push({ title: c.web?.title?.trim() || new URL(url).hostname, url });
    }
    if (newSources.length > 0) {
      pushEvent({ type: "response.sources", sources: newSources, provider: "google" });
    }
  }, "gemini");
}

/** Wraps a provider SSE body, emitting Responses-style text deltas, sources, and completion. */
function transform(
  body: ReadableStream<Uint8Array>,
  handle: (
    payload: string,
    push: (text: string) => void,
    pushEvent: (event: unknown) => void,
  ) => void,
  label = "provider",
) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";
  let full = "";

  const processLines = (
    lines: string[],
    controller: ReadableStreamDefaultController<Uint8Array>,
  ) => {
    let emitted = false;
    for (const rawLine of lines) {
      const line = rawLine.replace(/\r$/, "");
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        handle(
          payload,
          (text) => {
            full += text;
            emitted = true;
            controller.enqueue(encoder.encode(sse({ type: "response.output_text.delta", delta: text })));
          },
          (event) => {
            emitted = true;
            controller.enqueue(encoder.encode(sse(event)));
          },
        );
      } catch {
        // Ignore partial/non-JSON keepalive frames.
      }
    }
    return emitted;
  };

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) {
          buffer += decoder.decode();
          if (buffer.trim()) {
            processLines(buffer.split("\n"), controller);
            buffer = "";
          }
          if (!full.trim()) {
            console.warn(`[ai] ${label} stream ended with 0 text characters.`);
          }
          controller.enqueue(
            encoder.encode(sse({ type: "response.completed", response: { output_text: full } })),
          );
          controller.close();
          return;
        }

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        if (processLines(lines, controller)) return;
      }
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });
}

async function callProvider(
  id: ProviderId,
  key: string,
  model: string,
  input: Turn[],
  signal?: AbortSignal,
  options?: { geminiSearch?: boolean; codeMode?: boolean; ecoMode?: boolean; errors?: string[] },
) {
  const codeMode = Boolean(options?.codeMode);
  const ecoMode = Boolean(options?.ecoMode);
  const errors = options?.errors;
  switch (id) {
    case "lovable":
      return lovableStream(key, model, input, signal, ecoMode, errors);
    case "openai":
      return openAiStream(key, model, input, signal, codeMode, ecoMode, errors);
    case "gemini":
      return geminiStream(key, model, input, signal, Boolean(options?.geminiSearch), codeMode, ecoMode, errors);
    case "groq":
      return chatCompletionsStream("groq", "https://api.groq.com/openai/v1/chat/completions", key, model, input, {}, signal, codeMode, ecoMode, errors);
    case "xai":
      return chatCompletionsStream("xai", "https://api.x.ai/v1/chat/completions", key, model, input, {}, signal, codeMode, ecoMode, errors);
    case "openrouter":
      return chatCompletionsStream("openrouter", "https://openrouter.ai/api/v1/chat/completions", key, model, input, {}, signal, codeMode, ecoMode, errors);
  }
}

export type ChainResult = {
  stream: ReadableStream<Uint8Array>;
  provider: ProviderId;
  model: string;
} | null;

/**
 * Walks the configured provider priority order and returns the first provider
 * that streams successfully. Providers without a key, or that rate-limit / fail,
 * are skipped so chat keeps working.
 */
export async function streamFromProviderChain(
  input: Turn[],
  override?: string,
  apiKeys?: Partial<Record<ProviderId, string>>,
  providerModels?: Partial<Record<ProviderId, string>>,
  signal?: AbortSignal,
  options?: { geminiSearch?: boolean; codeMode?: boolean; ecoMode?: boolean; errors?: string[] },
): Promise<ChainResult> {
  const available = keys(apiKeys);
  for (const id of providerOrder(override)) {
    if (signal?.aborted) return null;
    const key = available[id];
    if (!key) continue;
    const model = resolveModel(id, providerModels);
    const stream = await callProvider(id, key, model, input, signal, options).catch((e) => {
      console.error(`[ai] ${id} threw:`, e);
      options?.errors?.push(`${id} (${e instanceof Error ? e.message : "network error"})`);
      return null;
    });
    if (stream) return { stream, provider: id, model };
  }
  return null;
}

/** Names of providers that currently have a usable key, in priority order. */
export function configuredProviders(
  override?: string,
  apiKeys?: Partial<Record<ProviderId, string>>,
): ProviderId[] {
  const available = keys(apiKeys);
  return providerOrder(override).filter((id) => Boolean(available[id]));
}

/** Lightweight key verification for Settings -> AI & Keys. */
export async function testProviderKey(
  id: ProviderId,
  apiKey?: string,
  model?: string,
): Promise<{ ok: boolean; message: string }> {
  const available = keys(apiKey ? { [id]: apiKey } : undefined);
  const key = available[id];
  if (!key) {
    return { ok: false, message: "No key provided or configured on server." };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    let res: Response;
    if (id === "gemini") {
      res = await fetch("https://generativelanguage.googleapis.com/v1beta/models", {
        headers: { "x-goog-api-key": key },
        signal: controller.signal,
      });
    } else if (id === "lovable") {
      res = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Lovable-API-Key": key,
          "X-Lovable-AIG-SDK": "fetch",
        },
        body: JSON.stringify({
          model: resolveModel("lovable", model ? { lovable: model } : undefined),
          max_output_tokens: 16,
          input: [{ role: "user", content: "ping" }],
        }),
        signal: controller.signal,
      });
    } else {
      const endpoints: Record<Exclude<ProviderId, "gemini" | "lovable">, string> = {
        openai: "https://api.openai.com/v1/models",
        groq: "https://api.groq.com/openai/v1/models",
        xai: "https://api.x.ai/v1/models",
        openrouter: "https://openrouter.ai/api/v1/auth/key",
      };
      res = await fetch(endpoints[id], {
        headers: { Authorization: `Bearer ${key}` },
        signal: controller.signal,
      });
    }

    if (res.ok) {
      return { ok: true, message: "Key verified" };
    }
    const text = await res.text().catch(() => "");
    let detail = `HTTP ${res.status}`;
    try {
      const parsed = JSON.parse(text) as { error?: { message?: string }; message?: string };
      if (parsed.error?.message) detail = parsed.error.message;
      else if (parsed.message) detail = parsed.message;
    } catch {
      /* keep HTTP status */
    }
    return { ok: false, message: detail.slice(0, 120) };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "Network error" };
  } finally {
    clearTimeout(timeout);
  }
}

/** Status snapshot for the in-app Settings page. */
export function providerStatus(override?: string) {
  const available = keys();
  return {
    envOrder: env("AI_PROVIDER_ORDER") ?? null,
    order: providerOrder(override).map((id) => ({
      id,
      hasKey: Boolean(available[id]),
      defaultModel: resolveModel(id),
    })),
  };
}
