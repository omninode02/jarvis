import { createFileRoute } from "@tanstack/react-router";

const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

type AttemptResult =
  { ok: true; text: string; provider: string } | { ok: false; status: number; message: string };

function audioExtension(mimeRaw: string): string {
  const mime = mimeRaw.toLowerCase();
  if (mime.includes("mp4")) return "m4a";
  if (mime.includes("wav")) return "wav";
  if (mime.includes("ogg")) return "ogg";
  if (mime.includes("mpeg") || mime.includes("mp3")) return "mp3";
  return "webm";
}

function blobToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

async function transcribeWithWhisper(
  provider: string,
  url: string,
  model: string,
  key: string,
  audio: Blob,
  language: string,
): Promise<AttemptResult> {
  const form = new FormData();
  form.append("file", audio, `voice.${audioExtension(audio.type)}`);
  form.append("model", model);
  if (language) form.append("language", language);

  let upstream: Response;
  try {
    upstream = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body: form,
      signal: AbortSignal.timeout(25_000),
    });
  } catch {
    return {
      ok: false,
      status: 502,
      message: `Could not reach ${provider} transcription service.`,
    };
  }

  if (!upstream.ok) {
    const detail = await upstream.text().catch(() => "");
    if (
      provider === "OpenAI" &&
      (upstream.status === 429 || /no credits|insufficient_quota/i.test(detail))
    ) {
      return {
        ok: false,
        status: 429,
        message:
          "OpenAI has no remaining credits. Add a free Groq, Gemini, or OpenRouter key in Settings -> AI & Keys.",
      };
    }
    return {
      ok: false,
      status: upstream.status,
      message: `${provider} transcription failed [${upstream.status}]${
        detail ? `: ${detail.slice(0, 180)}` : ""
      }`,
    };
  }

  const data = (await upstream.json()) as { text?: string };
  return { ok: true, text: (data.text ?? "").trim(), provider };
}

async function transcribeWithGemini(
  key: string,
  audio: Blob,
  language: string,
): Promise<AttemptResult> {
  const base64 = blobToBase64(new Uint8Array(await audio.arrayBuffer()));
  const cleanMime = (audio.type || "audio/webm").split(";")[0]?.trim() || "audio/webm";
  const models = ["gemini-3.5-flash-lite", "gemini-2.5-flash", "gemini-2.0-flash"];
  let lastStatus = 502;
  let lastDetail = "";

  for (const model of models) {
    let gemRes: Response;
    try {
      gemRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `Transcribe the spoken audio verbatim (language hint: ${language}). Output only the spoken words with no extra commentary.`,
                  },
                  { inlineData: { mimeType: cleanMime, data: base64 } },
                ],
              },
            ],
          }),
          signal: AbortSignal.timeout(25_000),
        },
      );
    } catch {
      lastStatus = 502;
      lastDetail = "Could not reach Gemini transcription service.";
      continue;
    }

    if (!gemRes.ok) {
      lastStatus = gemRes.status;
      lastDetail = await gemRes.text().catch(() => "");
      if (gemRes.status === 404) continue;
      break;
    }

    const gemData = (await gemRes.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = (gemData.candidates?.[0]?.content?.parts?.[0]?.text ?? "").trim();
    return { ok: true, text, provider: "Gemini" };
  }

  return {
    ok: false,
    status: lastStatus,
    message: `Gemini transcription failed [${lastStatus}]${
      lastDetail ? `: ${lastDetail.slice(0, 180)}` : ""
    }`,
  };
}

async function transcribeWithOpenRouter(
  key: string,
  audio: Blob,
  language: string,
): Promise<AttemptResult> {
  const base64 = blobToBase64(new Uint8Array(await audio.arrayBuffer()));
  const format = audioExtension(audio.type);

  let res: Response;
  try {
    res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: `Transcribe the spoken audio verbatim (language hint: ${language}). Output only the spoken words with no extra commentary.`,
              },
              {
                type: "input_audio",
                input_audio: { data: base64, format },
              },
            ],
          },
        ],
      }),
      signal: AbortSignal.timeout(25_000),
    });
  } catch {
    return { ok: false, status: 502, message: "Could not reach OpenRouter transcription service." };
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    return {
      ok: false,
      status: res.status,
      message: `OpenRouter transcription failed [${res.status}]${
        detail ? `: ${detail.slice(0, 180)}` : ""
      }`,
    };
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = (data.choices?.[0]?.message?.content ?? "").trim();
  return { ok: true, text, provider: "OpenRouter" };
}

export const Route = createFileRoute("/api/transcribe")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { guardApiRequest } = await import("@/lib/api-guard.server");
        const blocked = await guardApiRequest(request, { scope: "transcribe" });
        if (blocked) return blocked;

        let form: FormData;
        try {
          form = await request.formData();
        } catch {
          return Response.json({ error: "Invalid multipart audio upload" }, { status: 400 });
        }

        const audio = form.get("audio");
        if (!(audio instanceof Blob) || audio.size === 0) {
          return Response.json({ error: "Missing audio recording" }, { status: 400 });
        }
        if (audio.size > MAX_AUDIO_BYTES) {
          return Response.json({ error: "Audio recording exceeds 10 MB limit" }, { status: 413 });
        }

        const langRaw = String(form.get("lang") || "en").trim();
        const language = langRaw.split(/[-_]/)[0]?.toLowerCase() || "en";

        const groqKey = String(form.get("groqKey") || "").trim() || process.env["GROQ_API_KEY"];
        const geminiKey =
          String(form.get("geminiKey") || "").trim() || process.env["GEMINI_API_KEY"];
        const openrouterKey =
          String(form.get("openrouterKey") || "").trim() || process.env["OPENROUTER_API_KEY"];
        const openaiKey =
          String(form.get("openaiKey") || "").trim() || process.env["OPENAI_API_KEY"];

        const attempts: Array<() => Promise<AttemptResult>> = [];
        if (groqKey) {
          attempts.push(() =>
            transcribeWithWhisper(
              "Groq",
              "https://api.groq.com/openai/v1/audio/transcriptions",
              "whisper-large-v3-turbo",
              groqKey,
              audio,
              language,
            ),
          );
        }
        if (geminiKey) {
          attempts.push(() => transcribeWithGemini(geminiKey, audio, language));
        }
        if (openrouterKey) {
          attempts.push(() => transcribeWithOpenRouter(openrouterKey, audio, language));
        }
        if (openaiKey) {
          attempts.push(() =>
            transcribeWithWhisper(
              "OpenAI",
              "https://api.openai.com/v1/audio/transcriptions",
              "gpt-4o-mini-transcribe",
              openaiKey,
              audio,
              language,
            ),
          );
        }

        if (attempts.length === 0) {
          return Response.json(
            {
              error:
                "Mic transcription needs any one API key (Gemini, Groq, OpenRouter, or OpenAI) in Settings -> AI & Keys.",
            },
            { status: 503 },
          );
        }

        let lastFailure: Extract<AttemptResult, { ok: false }> | null = null;
        for (const run of attempts) {
          const result = await run();
          if (result.ok) {
            return Response.json({ text: result.text, provider: result.provider });
          }
          lastFailure = result;
        }

        return Response.json(
          { error: lastFailure?.message ?? "Voice transcription failed." },
          { status: lastFailure?.status ?? 502 },
        );
      },
    },
  },
});
