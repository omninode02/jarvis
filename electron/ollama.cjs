const { execFile, spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const DEFAULT_OLLAMA_URL = "http://localhost:11434";
const DEFAULT_OLLAMA_MODEL = "llama3.2:1b";

/** @type {Map<string, AbortController>} */
const activeChats = new Map();

function sanitizeBaseUrl(raw) {
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  if (!trimmed) return DEFAULT_OLLAMA_URL;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return DEFAULT_OLLAMA_URL;
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, "");
  } catch {
    return DEFAULT_OLLAMA_URL;
  }
}

function sanitizeModel(raw) {
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  return trimmed || DEFAULT_OLLAMA_MODEL;
}

function checkOllamaInstalled() {
  return new Promise((resolve) => {
    const candidates = ["ollama"];
    if (process.platform === "win32" && process.env.LOCALAPPDATA) {
      candidates.push(path.join(process.env.LOCALAPPDATA, "Programs", "Ollama", "ollama.exe"));
    }

    let idx = 0;
    const tryNext = () => {
      if (idx >= candidates.length) {
        resolve(false);
        return;
      }
      const bin = candidates[idx++];
      if (bin.includes(path.sep) && !fs.existsSync(bin)) {
        tryNext();
        return;
      }
      execFile(bin, ["--version"], { timeout: 2500 }, (err) => {
        if (!err) resolve(true);
        else tryNext();
      });
    };
    tryNext();
  });
}

function matchesModel(installedName, targetModel) {
  const a = String(installedName || "").trim().toLowerCase();
  const b = String(targetModel || "").trim().toLowerCase();
  if (!a || !b) return false;
  if (a === b) return true;
  if (!b.includes(":") && a === `${b}:latest`) return true;
  return false;
}

/**
 * Checks if Ollama is running on localhost:11434 (or configured URL),
 * whether the `ollama` binary is installed, and if the configured model is pulled.
 */
async function checkOllamaStatus(opts = {}) {
  const baseUrl = sanitizeBaseUrl(opts.baseUrl);
  const model = sanitizeModel(opts.model);

  try {
    const res = await fetch(`${baseUrl}/api/tags`, {
      method: "GET",
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) {
      const installed = await checkOllamaInstalled();
      return {
        running: false,
        installed,
        baseUrl,
        model,
        modelAvailable: false,
        models: [],
        error: `Ollama returned HTTP ${res.status}`,
      };
    }
    const json = await res.json();
    const models = Array.isArray(json?.models)
      ? json.models.map((m) => ({
          name: String(m?.name || ""),
          size: typeof m?.size === "number" ? m.size : 0,
        }))
      : [];
    const modelAvailable = models.some((m) => matchesModel(m.name, model));
    let runningModels = [];
    try {
      const psRes = await fetch(`${baseUrl}/api/ps`, {
        method: "GET",
        signal: AbortSignal.timeout(1500),
      });
      if (psRes.ok) {
        const psJson = await psRes.json();
        if (Array.isArray(psJson?.models)) {
          runningModels = psJson.models.map((rm) => ({
            name: String(rm?.name || ""),
            sizeMb: typeof rm?.size === "number" ? Math.round(rm.size / (1024 * 1024)) : 0,
            vramMb: typeof rm?.size_vram === "number" ? Math.round(rm.size_vram / (1024 * 1024)) : 0,
            contextLength: typeof rm?.context_length === "number" ? rm.context_length : 2048,
            expiresAt: rm?.expires_at ? String(rm.expires_at) : "",
          }));
        }
      }
    } catch {
      /* ignore /api/ps errors */
    }
    return {
      running: true,
      installed: true,
      baseUrl,
      model,
      modelAvailable,
      models,
      runningModels,
    };
  } catch (err) {
    const installed = await checkOllamaInstalled();
    const reason = err instanceof Error ? err.message : String(err);
    return {
      running: false,
      installed,
      baseUrl,
      model,
      modelAvailable: false,
      models: [],
      error: installed
        ? "Ollama is installed, but the local service is not running."
        : `Ollama is not reachable at ${baseUrl} (${reason}).`,
    };
  }
}

/**
 * Pulls the requested Ollama model via POST /api/pull and streams progress events.
 */
async function pullOllamaModel(opts = {}, onProgress) {
  const baseUrl = sanitizeBaseUrl(opts.baseUrl);
  const model = sanitizeModel(opts.model);

  try {
    const res = await fetch(`${baseUrl}/api/pull`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: model, stream: true }),
    });
    if (!res.ok || !res.body) {
      const text = await res.text().catch(() => "");
      return {
        ok: false,
        model,
        error: text.trim() || `Ollama pull failed (HTTP ${res.status})`,
      };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nl = buffer.indexOf("\n");
      while (nl !== -1) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (line) {
          try {
            const evt = JSON.parse(line);
            if (evt.error) {
              return { ok: false, model, error: String(evt.error) };
            }
            const total = typeof evt.total === "number" ? evt.total : 0;
            const completed = typeof evt.completed === "number" ? evt.completed : 0;
            const percent = total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : undefined;
            if (typeof onProgress === "function") {
              onProgress({
                model,
                status: String(evt.status || "downloading"),
                completed,
                total,
                percent,
              });
            }
          } catch {
            /* ignore malformed ndjson line */
          }
        }
        nl = buffer.indexOf("\n");
      }
    }
    return { ok: true, model };
  } catch (err) {
    return {
      ok: false,
      model,
      error: err instanceof Error ? err.message : "Failed to reach Ollama service.",
    };
  }
}

/**
 * Streams a chat completion from Ollama POST /api/chat and forwards incremental deltas via IPC.
 */
async function streamOllamaChat(payload, sendEvent) {
  const requestId = String(payload?.requestId || "");
  if (!requestId) {
    throw new Error("Missing requestId");
  }
  const baseUrl = sanitizeBaseUrl(payload?.baseUrl);
  const model = sanitizeModel(payload?.model);
  const history = Array.isArray(payload?.messages) ? payload.messages : [];
  const system = typeof payload?.system === "string" ? payload.system.trim() : "";

  const messages = [];
  if (system) {
    messages.push({ role: "system", content: system });
  }
  const recentHistory = history.slice(-8);
  for (const turn of recentHistory) {
    if (!turn || typeof turn.content !== "string") continue;
    const role = turn.role === "assistant" ? "assistant" : "user";
    messages.push({ role, content: turn.content });
  }
  const totalChars = messages.reduce((acc, m) => acc + m.content.length, 0);
  const dynamicCtx = messages.length <= 3 && totalChars < 1200 ? 1024 : 2048;

  // Abort any prior in-flight chat so two CPU inferences never contend on laptop cores.
  for (const [prevId, prevCtrl] of activeChats.entries()) {
    if (prevId !== requestId) {
      try {
        prevCtrl.abort();
      } catch {
        /* ignore */
      }
      activeChats.delete(prevId);
    }
  }

  const controller = new AbortController();
  activeChats.set(requestId, controller);
  const started = Date.now();

  try {
    const res = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages,
        stream: true,
        keep_alive: typeof payload?.keepAlive === "string" ? payload.keepAlive : "10m",
        options: {
          temperature: typeof payload?.temperature === "number" ? payload.temperature : 0.6,
          repeat_penalty: 1.2,
          repeat_last_n: 128,
          top_p: 0.9,
          top_k: 40,
          num_ctx: typeof payload?.numCtx === "number" ? payload.numCtx : dynamicCtx,
          num_batch: 512,
          num_predict: typeof payload?.maxTokens === "number" ? payload.maxTokens : 200,
        },
      }),
      signal: controller.signal,
    });

    if (!res.ok || !res.body) {
      const bodyText = await res.text().catch(() => "");
      let msg = `Ollama error [${res.status}]`;
      try {
        const parsed = JSON.parse(bodyText);
        if (parsed?.error) msg = String(parsed.error);
      } catch {
        if (bodyText.trim()) msg = bodyText.trim().slice(0, 200);
      }
      if (res.status === 404 || /not found/i.test(msg)) {
        msg = `Local model "${model}" is missing in Ollama. Open Settings -> AI & Keys to download it, or run: ollama pull ${model}`;
      }
      sendEvent({ requestId, type: "error", error: msg });
      return { ok: false, error: msg };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let sentDone = false;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nl = buffer.indexOf("\n");
      while (nl !== -1) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (line) {
          try {
            const evt = JSON.parse(line);
            if (evt?.error) {
              sendEvent({ requestId, type: "error", error: String(evt.error) });
              return { ok: false, error: String(evt.error) };
            }
            const delta = evt?.message?.content;
            if (typeof delta === "string" && delta.length > 0) {
              sendEvent({ requestId, type: "delta", delta });
            }
            if (evt?.done === true) {
              sentDone = true;
              sendEvent({
                requestId,
                type: "done",
                model: String(evt.model || model),
                durationMs: Date.now() - started,
                evalCount: typeof evt.eval_count === "number" ? evt.eval_count : 0,
              });
            }
          } catch {
            /* ignore partial/non-JSON line */
          }
        }
        nl = buffer.indexOf("\n");
      }
    }

    if (!sentDone) {
      sendEvent({
        requestId,
        type: "done",
        model,
        durationMs: Date.now() - started,
      });
    }
    return { ok: true };
  } catch (err) {
    if (controller.signal.aborted) {
      sendEvent({ requestId, type: "done", model, aborted: true });
      return { ok: true, aborted: true };
    }
    const status = await checkOllamaStatus({ baseUrl, model }).catch(() => null);
    const msg =
      status && !status.running
        ? status.installed
          ? `Local Ollama service is not running at ${baseUrl}. Start Ollama (e.g. "ollama serve") or switch to Cloud AI in Settings -> AI & Keys.`
          : `Ollama is not installed or not running at ${baseUrl}. Install Ollama from ollama.com/download and run "ollama pull ${model}", or switch to Cloud AI in Settings -> AI & Keys.`
        : err instanceof Error
          ? err.message
          : `Could not connect to Ollama at ${baseUrl}.`;
    sendEvent({ requestId, type: "error", error: msg });
    return { ok: false, error: msg };
  } finally {
    activeChats.delete(requestId);
  }
}

function abortOllamaChat(requestId) {
  const controller = activeChats.get(String(requestId || ""));
  if (controller) {
    controller.abort();
    activeChats.delete(String(requestId || ""));
  }
}

function resolveOllamaBinary() {
  const candidates = ["ollama"];
  if (process.platform === "win32" && process.env.LOCALAPPDATA) {
    candidates.push(path.join(process.env.LOCALAPPDATA, "Programs", "Ollama", "ollama.exe"));
  }
  return candidates;
}

/**
 * Spawns `ollama serve` detached in the background when Ollama is installed but not running.
 */
async function startOllamaService(opts = {}) {
  const current = await checkOllamaStatus(opts);
  if (current.running) return { ok: true, status: current };

  const candidates = resolveOllamaBinary();
  let started = false;
  for (const bin of candidates) {
    if (bin.includes(path.sep) && !fs.existsSync(bin)) continue;
    try {
      const child = spawn(bin, ["serve"], {
        detached: true,
        stdio: "ignore",
        windowsHide: true,
      });
      child.unref();
      started = true;
      break;
    } catch {
      /* try next candidate */
    }
  }

  if (!started) {
    return {
      ok: false,
      error: "Could not locate Ollama executable. Please install Ollama from ollama.com/download.",
    };
  }

  // Give the daemon a moment to bind port 11434, then verify.
  for (let i = 0; i < 6; i++) {
    await new Promise((r) => setTimeout(r, 500));
    const next = await checkOllamaStatus(opts);
    if (next.running) return { ok: true, status: next };
  }
  return { ok: false, error: "Ollama was launched, but is still starting up. Click Re-check in a moment." };
}

/**
 * Pre-loads the configured Ollama model into memory on startup so the first
 * user message responds without a cold-start delay. Fails silently if offline.
 */
async function warmupOllama(opts = {}) {
  const baseUrl = sanitizeBaseUrl(opts.baseUrl);
  const model = sanitizeModel(opts.model);
  try {
    await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [],
        stream: false,
        keep_alive: "10m",
      }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    /* ignore if Ollama is not running */
  }
}

/**
 * Unloads the configured Ollama model from RAM/VRAM immediately.
 */
async function unloadOllamaModel(opts = {}) {
  const baseUrl = sanitizeBaseUrl(opts.baseUrl);
  const model = sanitizeModel(opts.model);
  try {
    const res = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [],
        stream: false,
        keep_alive: 0,
      }),
      signal: AbortSignal.timeout(3000),
    });
    return { ok: res.ok, model };
  } catch (err) {
    return {
      ok: false,
      model,
      error: err instanceof Error ? err.message : "Failed to unload model.",
    };
  }
}

module.exports = {
  DEFAULT_OLLAMA_URL,
  DEFAULT_OLLAMA_MODEL,
  checkOllamaStatus,
  startOllamaService,
  pullOllamaModel,
  streamOllamaChat,
  abortOllamaChat,
  unloadOllamaModel,
  warmupOllama,
};
