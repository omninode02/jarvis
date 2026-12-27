const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const CDP_PORT = 9222;
const CDP_BASE = `http://127.0.0.1:${CDP_PORT}`;

const CONSEQUENTIAL_ACTION_TYPES = new Set([
  "submit_form",
  "send_message",
  "publish",
  "purchase",
  "delete_item",
]);

let browserProcess = null;
let cdpSocket = null;
let cdpTargetId = null;
let nextMsgId = 1;
const pendingCommands = new Map();

let currentTask = null; // { id, label, cancelled, status, currentSite, currentStep, progress, totalSteps }
let pendingConfirmation = null; // { taskId, resolve, action }

function findBrowserExecutable() {
  const candidates = [
    path.join(process.env.ProgramFiles || "", "Google", "Chrome", "Application", "chrome.exe"),
    path.join(process.env["ProgramFiles(x86)"] || "", "Google", "Chrome", "Application", "chrome.exe"),
    path.join(process.env.LOCALAPPDATA || "", "Google", "Chrome", "Application", "chrome.exe"),
    path.join(process.env["ProgramFiles(x86)"] || "", "Microsoft", "Edge", "Application", "msedge.exe"),
    path.join(process.env.ProgramFiles || "", "Microsoft", "Edge", "Application", "msedge.exe"),
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || null;
}

async function fetchTargets() {
  const res = await fetch(`${CDP_BASE}/json/list`, { signal: AbortSignal.timeout(1500) });
  if (!res.ok) throw new Error(`CDP HTTP ${res.status}`);
  const list = await res.json();
  return Array.isArray(list) ? list.filter((t) => t.type === "page" && t.webSocketDebuggerUrl) : [];
}

async function waitForCdpReady(timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const targets = await fetchTargets();
      if (targets.length > 0) return targets;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Timed out waiting for Chrome DevTools Protocol on port 9222.");
}

function closeSocket() {
  if (cdpSocket) {
    try {
      cdpSocket.close();
    } catch {
      /* ignore */
    }
    cdpSocket = null;
  }
  cdpTargetId = null;
  for (const [, p] of pendingCommands) {
    clearTimeout(p.timer);
    p.reject(new Error("Browser DevTools connection closed."));
  }
  pendingCommands.clear();
}

function openCdpSocket(wsUrl, targetId) {
  return new Promise((resolve, reject) => {
    closeSocket();
    const ws = new WebSocket(wsUrl);
    const timer = setTimeout(() => {
      try {
        ws.close();
      } catch {
        /* ignore */
      }
      reject(new Error("WebSocket connection to Chrome timed out."));
    }, 5000);

    ws.addEventListener("open", () => {
      clearTimeout(timer);
      cdpSocket = ws;
      cdpTargetId = targetId;
      resolve();
    });

    ws.addEventListener("message", (ev) => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (msg.id && pendingCommands.has(msg.id)) {
          const entry = pendingCommands.get(msg.id);
          pendingCommands.delete(msg.id);
          clearTimeout(entry.timer);
          if (msg.error) {
            entry.reject(new Error(msg.error.message || "CDP command failed."));
          } else {
            entry.resolve(msg.result);
          }
        }
      } catch {
        /* ignore non-JSON */
      }
    });

    ws.addEventListener("close", () => {
      if (cdpSocket === ws) closeSocket();
    });

    ws.addEventListener("error", () => {
      clearTimeout(timer);
      reject(new Error("Failed to connect to Chrome DevTools WebSocket."));
    });
  });
}

function cdpSend(method, params = {}, timeoutMs = 15000) {
  if (!cdpSocket || cdpSocket.readyState !== WebSocket.OPEN) {
    return Promise.reject(new Error("Not connected to browser."));
  }
  const id = nextMsgId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingCommands.delete(id);
      reject(new Error(`CDP command ${method} timed out.`));
    }, timeoutMs);
    pendingCommands.set(id, { resolve, reject, timer });
    cdpSocket.send(JSON.stringify({ id, method, params }));
  });
}

async function evalInPage(expression) {
  const res = await cdpSend("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (res?.exceptionDetails) {
    throw new Error(res.exceptionDetails.text || "Page evaluation error.");
  }
  return res?.result?.value;
}

/**
 * Connects to an active CDP page or launches an isolated J.A.R.V.I.S. Chrome/Edge session
 * inside userData so the user's personal browser profile is never replaced or modified.
 */
async function ensureBrowserConnected(app) {
  if (cdpSocket && cdpSocket.readyState === WebSocket.OPEN) {
    return { ok: true, isolated: Boolean(browserProcess) };
  }

  let targets = null;
  try {
    targets = await fetchTargets();
  } catch {
    targets = null;
  }

  if (!targets || targets.length === 0) {
    const exe = findBrowserExecutable();
    if (!exe) {
      throw new Error("Google Chrome or Microsoft Edge was not found on this PC.");
    }
    const profileDir = path.join(app.getPath("userData"), "jarvis-browser-profile");
    fs.mkdirSync(profileDir, { recursive: true });
    browserProcess = spawn(
      exe,
      [
        `--remote-debugging-port=${CDP_PORT}`,
        `--user-data-dir=${profileDir}`,
        "--no-first-run",
        "--no-default-browser-check",
        "about:blank",
      ],
      { detached: true, stdio: "ignore", windowsHide: false },
    );
    browserProcess.on("exit", () => {
      browserProcess = null;
      closeSocket();
    });
    browserProcess.unref();
    targets = await waitForCdpReady(12000);
  }

  const target = targets[0];
  await openCdpSocket(target.webSocketDebuggerUrl, target.id);
  await cdpSend("Page.enable");
  await cdpSend("Runtime.enable");
  return { ok: true, isolated: true, targetId: target.id };
}

async function getBrowserStatus() {
  let connected = Boolean(cdpSocket && cdpSocket.readyState === WebSocket.OPEN);
  let url = "";
  let title = "";
  if (connected) {
    try {
      const info = await evalInPage(`({ url: location.href, title: document.title })`);
      url = info?.url || "";
      title = info?.title || "";
    } catch {
      connected = false;
    }
  }
  return {
    connected,
    running: Boolean(currentTask && !currentTask.cancelled),
    task: currentTask
      ? {
          id: currentTask.id,
          label: currentTask.label,
          status: currentTask.status,
          currentSite: currentTask.currentSite || url,
          currentStep: currentTask.currentStep,
          progress: currentTask.progress,
          totalSteps: currentTask.totalSteps,
        }
      : null,
    url,
    title,
  };
}

async function waitForPageSettled(timeoutMs = 7000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (currentTask?.cancelled) throw new Error("Task cancelled by user.");
    try {
      const state = await evalInPage(`document.readyState`);
      if (state === "complete" || state === "interactive") {
        await new Promise((r) => setTimeout(r, 450));
        return;
      }
    } catch {
      /* page navigating */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
}

async function navigateTo(url) {
  const safeUrl = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  await cdpSend("Page.navigate", { url: safeUrl });
  await waitForPageSettled(8000);
  return await evalInPage(`({ url: location.href, title: document.title })`);
}

async function detectSecurityGate() {
  return await evalInPage(`(() => {
    const text = (document.body?.innerText || "").slice(0, 2000).toLowerCase();
    const hasCaptchaFrame = Boolean(
      document.querySelector('iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"], .g-recaptcha, #cf-turnstile')
    );
    const hasGateText = /verify you are human|complete the captcha|unusual traffic|robot check/i.test(text);
    return hasCaptchaFrame || hasGateText;
  })()`);
}

async function typeIntoElement(targetHint, value, submit = false) {
  const hintJson = JSON.stringify(String(targetHint || "").toLowerCase());
  const valJson = JSON.stringify(String(value || ""));
  const submitJson = JSON.stringify(Boolean(submit));
  const res = await evalInPage(`(() => {
    const hint = ${hintJson};
    const val = ${valJson};
    const shouldSubmit = ${submitJson};
    const candidates = Array.from(document.querySelectorAll(
      'input:not([type="password"]):not([type="hidden"]), textarea, [contenteditable="true"]'
    )).filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 20 && r.height > 12 && getComputedStyle(el).visibility !== 'hidden';
    });

    const score = (el) => {
      const attrs = [
        el.getAttribute('name'),
        el.getAttribute('id'),
        el.getAttribute('placeholder'),
        el.getAttribute('aria-label'),
        el.getAttribute('title'),
        el.getAttribute('type'),
      ].filter(Boolean).join(' ').toLowerCase();
      let s = 0;
      if (hint && attrs.includes(hint)) s += 10;
      if (hint === 'search' && (el.type === 'search' || attrs.includes('search') || attrs.includes('query') || el.name === 'q' || el.name === 'search_query')) s += 8;
      if (el.offsetParent !== null) s += 2;
      return s;
    };

    candidates.sort((a, b) => score(b) - score(a));
    const el = candidates[0];
    if (!el) return { ok: false, error: 'Could not find a matching input field on this page.' };

    el.focus();
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) setter.call(el, val);
    else if ('value' in el) el.value = val;
    else el.textContent = val;

    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));

    if (shouldSubmit) {
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
      el.dispatchEvent(new KeyboardEvent('keypress', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
      el.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
      if (el.form && typeof el.form.requestSubmit === 'function') {
        try { el.form.requestSubmit(); } catch { el.form.submit(); }
      } else if (el.form) {
        el.form.submit();
      }
    }
    return { ok: true, field: el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.name || el.tagName };
  })()`);

  if (submit && res?.ok) {
    await new Promise((r) => setTimeout(r, 900));
    await waitForPageSettled(7000);
  }
  return res;
}

async function clickElement(targetText) {
  const hintJson = JSON.stringify(String(targetText || "").toLowerCase().trim());
  const res = await evalInPage(`(() => {
    const hint = ${hintJson};
    if (!hint) return { ok: false, error: 'No target specified to click.' };
    const els = Array.from(document.querySelectorAll('a, button, [role="button"], input[type="submit"], input[type="button"], [tabindex]'))
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 8 && r.height > 8 && getComputedStyle(el).visibility !== 'hidden';
      });

    let best = null;
    let bestScore = 0;
    for (const el of els) {
      const text = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('title') || el.value || '').toLowerCase().trim();
      if (!text) continue;
      let score = 0;
      if (text === hint) score = 20;
      else if (text.startsWith(hint)) score = 14;
      else if (text.includes(hint)) score = 8;
      if (score > bestScore) {
        bestScore = score;
        best = el;
      }
    }
    if (!best) return { ok: false, error: 'Could not find clickable element matching "' + hint + '".' };
    best.scrollIntoView({ behavior: 'smooth', block: 'center' });
    best.click();
    return { ok: true, clicked: (best.innerText || best.getAttribute('aria-label') || hint).trim().slice(0, 80) };
  })()`);

  if (res?.ok) {
    await new Promise((r) => setTimeout(r, 700));
    await waitForPageSettled(6000);
  }
  return res;
}

async function scrollPage(direction = "down", amount = 650) {
  const delta = direction === "up" ? -Math.abs(amount) : Math.abs(amount);
  await evalInPage(`window.scrollBy({ top: ${delta}, behavior: 'smooth' })`);
  await new Promise((r) => setTimeout(r, 450));
  return { ok: true };
}

async function extractPageContent() {
  const captcha = await detectSecurityGate();
  if (captcha) {
    return {
      ok: false,
      blockedByCaptcha: true,
      error: "This page is protected by a CAPTCHA or human-verification check. Please complete it manually in the browser.",
    };
  }
  const data = await evalInPage(`(() => {
    const title = document.title || '';
    const url = location.href || '';
    const headings = Array.from(document.querySelectorAll('h1, h2, h3'))
      .map((h) => (h.innerText || '').trim())
      .filter((t) => t.length > 2)
      .slice(0, 12);

    // YouTube / Google / GitHub smart result extraction
    const resultItems = Array.from(document.querySelectorAll(
      'ytd-video-renderer #video-title, div.g h3, article h2, #readme article, .markdown-body'
    ))
      .map((el) => (el.innerText || '').trim())
      .filter((t) => t.length > 3)
      .slice(0, 12);

    const rawText = (document.body?.innerText || '')
      .replace(/\\s+/g, ' ')
      .trim()
      .slice(0, 4200);

    return { ok: true, title, url, headings, resultItems, text: rawText };
  })()`);
  return data;
}

function cancelBrowserTask() {
  if (currentTask) {
    currentTask.cancelled = true;
    currentTask.status = "cancelled";
  }
  if (pendingConfirmation) {
    const ref = pendingConfirmation;
    pendingConfirmation = null;
    ref.resolve(false);
  }
  return { ok: true };
}

function resolveBrowserConfirmation(taskId, approved) {
  if (!pendingConfirmation || pendingConfirmation.taskId !== taskId) {
    return { ok: false, error: "No matching confirmation pending." };
  }
  const ref = pendingConfirmation;
  pendingConfirmation = null;
  ref.resolve(Boolean(approved));
  return { ok: true };
}

async function runBrowserPlan(app, payload, emitEvent) {
  const taskId = String(payload?.taskId || `task-${Date.now()}`);
  const label = String(payload?.label || "Browser workflow");
  const steps = Array.isArray(payload?.steps) ? payload.steps : [];
  if (steps.length === 0) {
    return { ok: false, error: "No browser steps provided." };
  }

  currentTask = {
    id: taskId,
    label,
    cancelled: false,
    status: "connecting",
    currentSite: "",
    currentStep: "Connecting to Chrome...",
    progress: 0,
    totalSteps: steps.length,
  };

  const emit = (patch = {}) => {
    if (!currentTask) return;
    Object.assign(currentTask, patch);
    emitEvent({ ...currentTask });
  };

  try {
    emit({ status: "connecting", currentStep: "Launching / connecting Chrome session..." });
    await ensureBrowserConnected(app);

    let extracted = null;
    for (let i = 0; i < steps.length; i++) {
      if (currentTask.cancelled) throw new Error("Automation task cancelled.");
      const step = steps[i];
      const stepType = String(step?.type || "");

      // Safety gate for consequential actions
      if (CONSEQUENTIAL_ACTION_TYPES.has(stepType) || step?.requiresConfirmation) {
        emit({
          status: "awaiting_confirmation",
          currentStep: `Confirm action: ${step.description || stepType}`,
          progress: i,
        });
        const approved = await new Promise((resolve) => {
          pendingConfirmation = { taskId, resolve, action: step };
        });
        if (!approved || currentTask.cancelled) {
          throw new Error("Action declined or task cancelled.");
        }
      }

      emit({
        status: "running",
        currentStep: step.description || `Step ${i + 1} of ${steps.length}: ${stepType}`,
        progress: i,
      });

      if (stepType === "navigate") {
        const info = await navigateTo(step.url);
        emit({ currentSite: info?.title || info?.url || step.url });
      } else if (stepType === "type" || stepType === "search") {
        const res = await typeIntoElement(
          step.target || "search",
          step.value || step.query || "",
          stepType === "search" ? true : Boolean(step.submit),
        );
        if (!res?.ok) throw new Error(res?.error || "Failed to enter text.");
        const info = await evalInPage(`({ url: location.href, title: document.title })`);
        emit({ currentSite: info?.title || info?.url || currentTask.currentSite });
      } else if (stepType === "click") {
        const res = await clickElement(step.target || "");
        if (!res?.ok) throw new Error(res?.error || "Click target not found.");
        const info = await evalInPage(`({ url: location.href, title: document.title })`);
        emit({ currentSite: info?.title || info?.url || currentTask.currentSite });
      } else if (stepType === "scroll") {
        await scrollPage(step.direction || "down", Number(step.amount) || 650);
      } else if (stepType === "back") {
        await evalInPage(`history.back()`);
        await waitForPageSettled(5000);
      } else if (stepType === "wait") {
        await new Promise((r) => setTimeout(r, Math.min(5000, Number(step.ms) || 800)));
      } else if (stepType === "extract") {
        extracted = await extractPageContent();
        if (!extracted?.ok) {
          throw new Error(extracted?.error || "Could not extract page content.");
        }
      } else {
        throw new Error(`Unsupported browser action type: ${stepType}`);
      }

      emit({ progress: i + 1 });
    }

    if (!extracted) {
      extracted = await extractPageContent().catch(() => null);
    }

    emit({ status: "completed", currentStep: "Completed", progress: steps.length });
    const finalSite = extracted?.url || currentTask.currentSite;
    currentTask = null;
    return {
      ok: true,
      url: finalSite,
      title: extracted?.title || "",
      headings: extracted?.headings || [],
      resultItems: extracted?.resultItems || [],
      text: extracted?.text || "",
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const cancelled = Boolean(currentTask?.cancelled);
    emit({
      status: cancelled ? "cancelled" : "error",
      currentStep: message,
    });
    currentTask = null;
    return { ok: false, cancelled, error: message };
  }
}

module.exports = {
  runBrowserPlan,
  cancelBrowserTask,
  resolveBrowserConfirmation,
  getBrowserStatus,
  closeBrowserSession: closeSocket,
};
