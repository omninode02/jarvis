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
          "OpenAI has no remaining credits. Add a free Groq or Gemini API key in Settings -> AI & Keys.",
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
  const bytes = new Uint8Array(await audio.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  const base64 = btoa(binary);
  const cleanMime = (audio.type || "audio/webm").split(";")[0]?.trim() || "audio/webm";

  let gemRes: Response;
  try {
    gemRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(key)}`,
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
    return { ok: false, status: 502, message: "Could not reach Gemini transcription service." };
  }

  if (!gemRes.ok) {
    const detail = await gemRes.text().catch(() => "");
    return {
      ok: false,
      status: gemRes.status,
      message: `Gemini transcription failed [${gemRes.status}]${
        detail ? `: ${detail.slice(0, 180)}` : ""
      }`,
    };
  }

  const gemData = (await gemRes.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = (gemData.candidates?.[0]?.content?.parts?.[0]?.text ?? "").trim();
  return { ok: true, text, provider: "Gemini" };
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
                "Mic transcription needs a Gemini, Groq, or OpenAI API key in Settings -> AI & Keys.",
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
