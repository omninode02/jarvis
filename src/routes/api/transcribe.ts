import { createFileRoute } from "@tanstack/react-router";

const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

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
        const openaiKey =
          String(form.get("openaiKey") || "").trim() || process.env["OPENAI_API_KEY"];

        const target = groqKey
          ? {
              url: "https://api.groq.com/openai/v1/audio/transcriptions",
              model: "whisper-large-v3-turbo",
              key: groqKey,
              provider: "Groq",
            }
          : openaiKey
            ? {
                url: "https://api.openai.com/openai/v1/audio/transcriptions",
                model: "gpt-4o-mini-transcribe",
                key: openaiKey,
                provider: "OpenAI",
              }
            : null;

        if (!target) {
          return Response.json(
            {
              error:
                "Desktop mic transcription requires a Groq or OpenAI API key in Settings -> AI & Keys.",
            },
            { status: 503 },
          );
        }

        const upstreamForm = new FormData();
        const mime = audio.type.toLowerCase();
        const ext = mime.includes("mp4")
          ? "m4a"
          : mime.includes("wav")
            ? "wav"
            : mime.includes("ogg")
              ? "ogg"
              : mime.includes("mpeg") || mime.includes("mp3")
                ? "mp3"
                : "webm";
        upstreamForm.append("file", audio, `voice.${ext}`);
        upstreamForm.append("model", target.model);
        if (language) upstreamForm.append("language", language);

        let upstream: Response;
        try {
          upstream = await fetch(target.url, {
            method: "POST",
            headers: { Authorization: `Bearer ${target.key}` },
            body: upstreamForm,
            signal: AbortSignal.timeout(25_000),
          });
        } catch {
          return Response.json(
            { error: `Could not reach ${target.provider} transcription service.` },
            { status: 502 },
          );
        }

        if (!upstream.ok) {
          const detail = await upstream.text().catch(() => "");
          return Response.json(
            {
              error: `${target.provider} transcription failed [${upstream.status}]${
                detail ? `: ${detail.slice(0, 180)}` : ""
              }`,
            },
            { status: upstream.status },
          );
        }

        const data = (await upstream.json()) as { text?: string };
        return Response.json({ text: (data.text ?? "").trim(), provider: target.provider });
      },
    },
  },
});
