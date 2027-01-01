const {
  app,
  BrowserWindow,
  session,
  shell,
  ipcMain,
  screen,
  globalShortcut,
  Tray,
  Menu,
  nativeImage,
  Notification,
  dialog,
} = require("electron");
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
app.commandLine.appendSwitch("js-flags", "--max-old-space-size=256");
app.commandLine.appendSwitch("disk-cache-size", "1048576");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { executeLocalAction, listLocalControlCapabilities } = require("./local-control.cjs");
const {
  runBrowserPlan,
  cancelBrowserTask,
  resolveBrowserConfirmation,
  getBrowserStatus,
  closeBrowserSession,
} = require("./browser-automation.cjs");
const {
  checkForUpdates,
  downloadAndInstallUpdate,
} = require("./updater.cjs");
const {
  isOrbEnabled,
  createFloatingOrb,
  destroyFloatingOrb,
  setFloatingOrbEnabled,
  moveFloatingOrbBy,
  persistFloatingOrbPosition,
  showOrbContextMenu,
  setOrbQuickAskExpanded,
  updateFloatingOrbState,
} = require("./floating-orb.cjs");
const {
  checkOllamaStatus,
  startOllamaService,
  pullOllamaModel,
  streamOllamaChat,
  abortOllamaChat,
  unloadOllamaModel,
  warmupOllama,
} = require("./ollama.cjs");

// JARVIS desktop wrapper: loads the published app so auth, voice, and AI
// (all server-backed) keep working and the desktop app is never stale.
const APP_URL = process.env.JARVIS_APP_URL || "https://jarvis-ai-os.indusforge.workers.dev/app";
const APP_ORIGIN = new URL(APP_URL).origin;

let mainWin = null;
let tray = null;
let isQuitting = false;
let activeShortcut = "CommandOrControl+Shift+J";
const START_HIDDEN = process.argv.includes("--hidden");

let whisperProcess = null;
let whisperBuffer = "";
let whisperReady = false;
let whisperReadyPromise = null;
const whisperPending = new Map();

function resolveUvBinary() {
  const candidates = ["uv"];
  if (process.platform === "win32") {
    if (process.env.USERPROFILE) {
      candidates.push(path.join(process.env.USERPROFILE, ".local", "bin", "uv.exe"));
      candidates.push(path.join(process.env.USERPROFILE, ".cargo", "bin", "uv.exe"));
    }
    if (process.env.LOCALAPPDATA) {
      candidates.push(path.join(process.env.LOCALAPPDATA, "Programs", "uv", "uv.exe"));
    }
  }
  return candidates.find((c) => !c.includes(path.sep) || fs.existsSync(c)) || "uv";
}

function resolveWhisperSidecar() {
  const devDir = path.resolve(__dirname, "..", "python-gesture");
  const packagedDir = path.join(process.resourcesPath || "", "python-gesture");
  const isDev = fs.existsSync(path.join(devDir, "whisper_service.py"));
  const sidecarDir = isDev ? devDir : packagedDir;
  const scriptPath = path.join(sidecarDir, "whisper_service.py");
  if (!fs.existsSync(scriptPath)) return null;

  const writableVenvDir = isDev
    ? path.join(devDir, ".venv")
    : path.join(app.getPath("userData"), "python-gesture-venv");
  const modelDir = isDev
    ? path.join(devDir, "models", "whisper")
    : path.join(app.getPath("userData"), "whisper-models");
  const venvPython = path.join(writableVenvDir, "Scripts", "python.exe");
  const hasFasterWhisper = fs.existsSync(
    path.join(writableVenvDir, "Lib", "site-packages", "faster_whisper"),
  );
  if (fs.existsSync(venvPython) && hasFasterWhisper) {
    return {
      sidecarDir,
      writableVenvDir,
      command: venvPython,
      args: [scriptPath, "--model-dir", modelDir],
    };
  }
  const args = isDev
    ? ["run", "--no-sync", "--directory", sidecarDir, "python", "whisper_service.py", "--model-dir", modelDir]
    : ["run", "--frozen", "--directory", sidecarDir, "python", "whisper_service.py", "--model-dir", modelDir];
  return { sidecarDir, writableVenvDir, command: resolveUvBinary(), args };
}

function stopWhisperWorker() {
  if (whisperProcess) {
    const pid = whisperProcess.pid;
    try {
      whisperProcess.stdin?.write("quit\n");
    } catch {
      /* ignore */
    }
    if (process.platform === "win32" && pid) {
      try {
        spawn("taskkill", ["/F", "/T", "/PID", String(pid)], {
          windowsHide: true,
          stdio: "ignore",
        });
      } catch {
        /* ignore */
      }
    }
    try {
      whisperProcess.kill();
    } catch {
      /* ignore */
    }
    whisperProcess = null;
  }
  whisperReady = false;
  whisperReadyPromise = null;
  for (const [, pending] of whisperPending) {
    clearTimeout(pending.timer);
    pending.resolve({ ok: false, error: "Local Whisper worker stopped." });
  }
  whisperPending.clear();
}

function ensureWhisperWorker() {
  if (whisperProcess && whisperReady) return Promise.resolve({ ok: true });
  if (whisperReadyPromise) return whisperReadyPromise;

  const spec = resolveWhisperSidecar();
  if (!spec) {
    return Promise.resolve({ ok: false, error: "Local Whisper worker script not found." });
  }

  whisperReadyPromise = new Promise((resolve) => {
    let settled = false;
    const finish = (res) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };

    const child = spawn(spec.command, spec.args, {
      cwd: spec.sidecarDir,
      env: { ...process.env, UV_PROJECT_ENVIRONMENT: spec.writableVenvDir },
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    whisperProcess = child;
    whisperBuffer = "";
    let whisperStderr = "";

    const startupTimer = setTimeout(() => {
      if (!whisperReady) {
        finish({
          ok: false,
          error: whisperStderr.trim()
            ? `Local Whisper startup timed out: ${whisperStderr.trim().slice(-240)}`
            : "Local Whisper startup timed out.",
        });
      }
    }, 180_000);

    child.stderr.on("data", (chunk) => {
      whisperStderr = (whisperStderr + chunk.toString("utf8")).slice(-1200);
    });

    child.stdout.on("data", (chunk) => {
      whisperBuffer += chunk.toString("utf8");
      let nl = whisperBuffer.indexOf("\n");
      while (nl !== -1) {
        const line = whisperBuffer.slice(0, nl).trim();
        whisperBuffer = whisperBuffer.slice(nl + 1);
        if (line) {
          try {
            const msg = JSON.parse(line);
            if (msg.event === "ready") {
              whisperReady = true;
              clearTimeout(startupTimer);
              finish({ ok: true });
            } else if (msg.event === "error") {
              clearTimeout(startupTimer);
              finish({ ok: false, error: String(msg.error || "Whisper failed to start.") });
            } else if (msg.id && whisperPending.has(String(msg.id))) {
              const entry = whisperPending.get(String(msg.id));
              whisperPending.delete(String(msg.id));
              clearTimeout(entry.timer);
              entry.resolve({
                ok: Boolean(msg.ok),
                text: typeof msg.text === "string" ? msg.text : "",
                error: typeof msg.error === "string" ? msg.error : undefined,
              });
            }
          } catch {
            /* ignore non-JSON line */
          }
        }
        nl = whisperBuffer.indexOf("\n");
      }
    });

    child.on("error", (err) => {
      clearTimeout(startupTimer);
      whisperProcess = null;
      whisperReady = false;
      whisperReadyPromise = null;
      finish({ ok: false, error: err.message || "Failed to launch local Whisper." });
    });

    child.on("exit", (code) => {
      clearTimeout(startupTimer);
      whisperProcess = null;
      whisperReady = false;
      whisperReadyPromise = null;
      const detail = whisperStderr.trim().slice(-240);
      finish({
        ok: false,
        error: detail
          ? `Local Whisper worker exited (${code ?? "?"}): ${detail}`
          : `Local Whisper worker exited (${code ?? "?"}).`,
      });
    });
  });

  return whisperReadyPromise;
}

let whisperIdleTimer = null;
const WHISPER_IDLE_MS = 10 * 60 * 1000;

function scheduleWhisperIdleUnload() {
  if (whisperIdleTimer) clearTimeout(whisperIdleTimer);
  whisperIdleTimer = setTimeout(() => {
    whisperIdleTimer = null;
    if (whisperPending.size === 0) {
      stopWhisperWorker();
    }
  }, WHISPER_IDLE_MS);
}

async function transcribeLocal(payload) {
  const ready = await ensureWhisperWorker();
  if (!ready.ok || !whisperProcess || !whisperProcess.stdin) {
    return { ok: false, error: ready.error || "Local Whisper unavailable." };
  }
  scheduleWhisperIdleUnload();
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      whisperPending.delete(id);
      resolve({ ok: false, error: "Local Whisper transcription timed out." });
    }, 15_000);
    whisperPending.set(id, { resolve, timer });
    try {
      whisperProcess.stdin.write(
        JSON.stringify({
          id,
          audioBase64: String(payload?.audioBase64 || ""),
          lang: String(payload?.lang || "en"),
        }) + "\n",
      );
    } catch (err) {
      clearTimeout(timer);
      whisperPending.delete(id);
      resolve({ ok: false, error: err instanceof Error ? err.message : "Write failed." });
    }
  });
}

function showDesktopAlert(title, body, opts = {}) {
  try {
    if (opts.focusWindow && mainWin && !mainWin.isDestroyed()) {
      if (!mainWin.isVisible()) mainWin.show();
      if (mainWin.isMinimized()) mainWin.restore();
      mainWin.flashFrame(true);
    }
    if (!Notification.isSupported()) return;
    new Notification({
      title: String(title || "J.A.R.V.I.S."),
      body: String(body || ""),
      icon: path.join(__dirname, "icon.png"),
      urgency: "critical",
    }).show();
  } catch {
    /* ignore */
  }
}

app.setAppUserModelId("com.indusforge.jarvis");
const gotSingleLock = app.requestSingleInstanceLock();
if (!gotSingleLock) {
  app.quit();
  process.exit(0);
}
app.on("second-instance", () => {
  if (!mainWin || mainWin.isDestroyed()) {
    createWindow();
    return;
  }
  if (mainWin.isMinimized()) mainWin.restore();
  mainWin.show();
  mainWin.focus();
});

function getAutoLaunch() {
  try {
    return Boolean(app.getLoginItemSettings().openAtLogin);
  } catch {
    return false;
  }
}

function setAutoLaunch(enabled) {
  const on = Boolean(enabled);
  try {
    if (app.isPackaged) {
      app.setLoginItemSettings({
        openAtLogin: on,
        path: process.execPath,
        args: ["--hidden"],
      });
    } else {
      app.setLoginItemSettings({
        openAtLogin: on,
        path: process.execPath,
        args: [path.resolve(__dirname, ".."), "--hidden"],
      });
    }
  } catch {
    /* ignore on unsupported platform */
  }
  rebuildTrayMenu();
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.webContents.send("auto-launch-changed", getAutoLaunch());
  }
}

function openExternalSafe(url) {
  if (typeof url === "string" && /^https?:\/\//i.test(url.trim())) {
    void shell.openExternal(url.trim());
  }
}

function openCompactAppWindow(url) {
  if (typeof url !== "string" || !/^https?:\/\//i.test(url.trim())) return;
  const targetUrl = url.trim();
  const { workArea } = screen.getPrimaryDisplay();
  const width = Math.min(960, Math.max(680, Math.round(workArea.width * 0.62)));
  const height = Math.min(680, Math.max(520, Math.round(workArea.height * 0.72)));
  const x = workArea.x + Math.round((workArea.width - width) / 2);
  const y = workArea.y + Math.round((workArea.height - height) / 2);

  const appWin = new BrowserWindow({
    width,
    height,
    x,
    y,
    backgroundColor: "#05060f",
    autoHideMenuBar: true,
    icon: path.join(__dirname, "icon.png"),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  appWin.webContents.setWindowOpenHandler(({ url: childUrl }) => {
    openExternalSafe(childUrl);
    return { action: "deny" };
  });
  void appWin.loadURL(targetUrl);
}

function openJarvisWindow() {
  if (!mainWin || mainWin.isDestroyed()) {
    createWindow();
    return;
  }
  if (mainWin.isMinimized()) mainWin.restore();
  mainWin.show();
  mainWin.focus();
}

function openSettingsWindow() {
  openJarvisWindow();
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.webContents.send("open-settings");
  }
}

function exitJarvisApp() {
  isQuitting = true;
  destroyFloatingOrb();
  closeBrowserSession();
  stopWhisperWorker();
  app.quit();
}

function broadcastFloatingOrb(enabled) {
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.webContents.send("floating-orb-changed", Boolean(enabled));
  }
  rebuildTrayMenu();
}

function triggerGlobalVoice() {
  openJarvisWindow();
  mainWin.webContents.send("hotkey-voice");
}

function registerVoiceShortcut(accel) {
  globalShortcut.unregisterAll();
  const candidates = [
    accel || activeShortcut,
    "CommandOrControl+Shift+J",
    "Alt+J",
    "CommandOrControl+Shift+Space",
  ].filter(Boolean);

  for (const candidate of candidates) {
    try {
      if (globalShortcut.register(candidate, triggerGlobalVoice)) {
        activeShortcut = candidate;
        break;
      }
    } catch {
      /* try fallback */
    }
  }
  // Also try binding Alt+J as a convenient secondary trigger if primary isn't Alt+J.
  if (activeShortcut !== "Alt+J") {
    try {
      globalShortcut.register("Alt+J", triggerGlobalVoice);
    } catch {
      /* ignore conflict */
    }
  }
  rebuildTrayMenu();
}

function rebuildTrayMenu() {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    { label: "Open J.A.R.V.I.S.", click: () => openJarvisWindow() },
    { label: "Voice Activate (" + activeShortcut + ")", click: () => triggerGlobalVoice() },
    { type: "separator" },
    {
      label: "Settings",
      click: () => openSettingsWindow(),
    },
    {
      label: "Launch on Windows Startup",
      type: "checkbox",
      checked: getAutoLaunch(),
      click: (item) => setAutoLaunch(item.checked),
    },
    { type: "separator" },
    {
      label: "Exit J.A.R.V.I.S.",
      click: () => exitJarvisApp(),
    },
  ]);
  tray.setContextMenu(menu);
}

function createTray() {
  if (tray) return;
  const img = nativeImage.createFromPath(path.join(__dirname, "icon.png"));
  tray = new Tray(img.isEmpty() ? img : img.resize({ width: 16, height: 16 }));
  tray.setToolTip("J.A.R.V.I.S. AI OS (" + activeShortcut + ")");
  tray.on("click", () => {
    if (!mainWin || mainWin.isDestroyed()) {
      createWindow();
      return;
    }
    if (mainWin.isMinimized()) mainWin.restore();
    mainWin.show();
    mainWin.focus();
  });
  rebuildTrayMenu();
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    show: !START_HIDDEN,
    backgroundColor: "#05060f",
    title: "J.A.R.V.I.S.",
    icon: path.join(__dirname, "icon.png"),
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, "preload.cjs"),
      backgroundThrottling: true,
    },
  });
  mainWin = win;

  win.on("close", (e) => {
    if (!isQuitting) {
      e.preventDefault();
      if (!win.isDestroyed()) {
        win.webContents.send("session-reset");
      }
      stopWhisperWorker();
      void unloadOllamaModel();
      void session.defaultSession.clearCache().catch(() => {});
      win.hide();
      return;
    }
    destroyFloatingOrb();
    closeBrowserSession();
    stopWhisperWorker();
    void unloadOllamaModel();
  });

  win.on("closed", () => {
    if (mainWin === win) mainWin = null;
    if (isQuitting) {
      destroyFloatingOrb();
      closeBrowserSession();
      stopWhisperWorker();
      app.quit();
    }
  });

  // Allow microphone and notifications seamlessly.
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    const allowed = ["media", "mediaKeySystem", "audioCapture", "speaker-selection", "notifications"];
    callback(allowed.includes(permission));
  });
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => {
    return ["media", "mediaKeySystem", "audioCapture", "speaker-selection", "notifications"].includes(
      permission,
    );
  });

  // Open external links (ChatGPT, Gemini, Claude, etc.) in the system browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(APP_ORIGIN) || url.startsWith("http://localhost:")) return { action: "allow" };
    openExternalSafe(url);
    return { action: "deny" };
  });

  win.webContents.on("did-fail-load", (_e, errorCode, errorDesc, validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    const html = `<!doctype html><html><body style="margin:0;background:#05060f;color:#e5e7eb;font-family:system-ui,sans-serif;display:grid;place-items:center;height:100vh;text-align:center;padding:24px"><div><h2 style="margin:0 0 8px;font-size:18px;letter-spacing:.08em">J.A.R.V.I.S. OFFLINE</h2><p style="margin:0 0 18px;color:#9ca3af;font-size:13px">Could not reach ${String(validatedURL)} (${String(errorDesc)}).</p><button onclick="location.href='${APP_URL}'" style="background:#38bdf8;color:#05060f;border:0;border-radius:10px;padding:10px 18px;font-weight:600;cursor:pointer">Retry Connection</button></div></body></html>`;
    void win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  });

  let crashCount = 0;
  let lastCrashAt = 0;
  win.webContents.on("render-process-gone", (_e, details) => {
    console.error("[jarvis-electron] render-process-gone:", details.reason, details.exitCode);
    if (details.reason === "clean-exit" || win.isDestroyed()) return;
    const now = Date.now();
    if (now - lastCrashAt > 60_000) crashCount = 0;
    lastCrashAt = now;
    crashCount += 1;
    if (crashCount <= 2) {
      void session.defaultSession.clearCache().catch(() => {});
      void win.loadURL(APP_URL, {
        extraHeaders: "pragma: no-cache\nCache-Control: no-cache, no-store, must-revalidate",
      });
    } else {
      const html = `<!doctype html><html><body style="margin:0;background:#05060f;color:#e5e7eb;font-family:system-ui,sans-serif;display:grid;place-items:center;height:100vh;text-align:center;padding:24px"><div><h2 style="margin:0 0 8px;font-size:18px;letter-spacing:.08em">RENDERER RECOVERY PAUSED</h2><p style="margin:0 0 18px;color:#9ca3af;font-size:13px">Renderer exited (${String(details.reason)}). Click Reload to restart cleanly.</p><button onclick="location.href='${APP_URL}'" style="background:#38bdf8;color:#05060f;border:0;border-radius:10px;padding:10px 18px;font-weight:600;cursor:pointer">Reload J.A.R.V.I.S.</button></div></body></html>`;
      void win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    }
  });

  void session.defaultSession
    .clearCache()
    .catch(() => {})
    .finally(() => {
      if (!win.isDestroyed()) {
        void win.loadURL(APP_URL, {
          extraHeaders: "pragma: no-cache\nCache-Control: no-cache, no-store, must-revalidate",
        });
      }
    });
}

ipcMain.on("focus-main", () => {
  if (!mainWin || mainWin.isDestroyed()) return;
  if (mainWin.isMinimized()) mainWin.restore();
  mainWin.show();
  mainWin.setAlwaysOnTop(true, "screen-saver");
  mainWin.moveTop();
  mainWin.focus();
  setTimeout(() => {
    if (mainWin && !mainWin.isDestroyed()) {
      mainWin.setAlwaysOnTop(false);
    }
  }, 160);
});

ipcMain.on("hide-to-tray", () => {
  if (mainWin && !mainWin.isDestroyed()) mainWin.hide();
});
ipcMain.on("quit-app", () => exitJarvisApp());
ipcMain.on("orb-open-main", () => openJarvisWindow());
ipcMain.on("orb-start-voice", () => triggerGlobalVoice());
ipcMain.on("orb-toggle-snap", () => {
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.webContents.send("toggle-snap-trigger");
  }
});
ipcMain.on("orb-analyze-clipboard", () => {
  openJarvisWindow();
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.webContents.send("orb-analyze-clipboard");
  }
});
ipcMain.on("orb-submit-command", (_e, text) => {
  const cmd = String(text || "").trim();
  if (!cmd) return;
  openJarvisWindow();
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.webContents.send("orb-submit-command", cmd);
  }
});
ipcMain.on("orb-quick-ask", (_e, open) => setOrbQuickAskExpanded(app, Boolean(open)));
ipcMain.on("orb-hide", () => setFloatingOrbEnabled(app, false, broadcastFloatingOrb));
ipcMain.on("orb-move-by", (_e, dx, dy) => moveFloatingOrbBy(dx, dy));
ipcMain.on("orb-drag-end", () => persistFloatingOrbPosition(app));
ipcMain.on("update-orb-state", (_e, patch) => updateFloatingOrbState(patch || {}));
ipcMain.on("orb-context-menu", () =>
  showOrbContextMenu(app, {
    openMain: () => openJarvisWindow(),
    startVoice: () => triggerGlobalVoice(),
    openSettings: () => openSettingsWindow(),
    exitApp: () => exitJarvisApp(),
    onOrbStateChange: broadcastFloatingOrb,
  }),
);
ipcMain.on("set-floating-orb", () => {
  destroyFloatingOrb();
});
ipcMain.handle("get-floating-orb", () => false);
ipcMain.on("open-external", (_e, url) => openExternalSafe(url));
ipcMain.on("open-compact-app", (_e, url) => openCompactAppWindow(url));
ipcMain.on("set-transparent-mode", (_e, on) => {
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.setOpacity(on ? 0.88 : 1.0);
  }
});
ipcMain.on("show-notification", (_e, payload) => {
  showDesktopAlert(payload?.title, payload?.body, { focusWindow: Boolean(payload?.focusWindow) });
});
ipcMain.on("set-voice-shortcut", (_e, accel) => registerVoiceShortcut(accel));
ipcMain.on("set-auto-launch", (_e, on) => setAutoLaunch(on));
ipcMain.handle("get-auto-launch", () => getAutoLaunch());
ipcMain.handle("run-local-action", (_e, payload) =>
  executeLocalAction(payload, { app, shell, dialog, getMainWindow: () => mainWin }),
);
ipcMain.handle("get-local-capabilities", () => listLocalControlCapabilities());
ipcMain.handle("ollama-status", (_e, opts) => checkOllamaStatus(opts || {}));
ipcMain.handle("ollama-start", (_e, opts) => startOllamaService(opts || {}));
ipcMain.handle("ollama-unload", (_e, opts) => unloadOllamaModel(opts || {}));
ipcMain.handle("get-app-metrics", () => {
  try {
    const metrics = app.getAppMetrics();
    let cpuPercent = 0;
    let memoryKb = 0;
    let gpuActive = false;
    for (const m of metrics) {
      cpuPercent += Number(m.cpu?.percentCPUUsage || 0);
      memoryKb += Number(m.memory?.workingSetSize || 0);
      if (m.type === "GPU") gpuActive = true;
    }
    return {
      ok: true,
      cpuPercent: Math.round(cpuPercent * 10) / 10,
      memoryMb: Math.round((memoryKb / 1024) * 10) / 10,
      processCount: metrics.length,
      gpuActive,
      whisperActive: Boolean(whisperProcess && !whisperProcess.killed),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
});
ipcMain.handle("ollama-pull-model", (event, opts) =>
  pullOllamaModel(opts || {}, (progress) => {
    if (!event.sender.isDestroyed()) {
      event.sender.send("ollama-pull-progress", progress);
    }
  }),
);
ipcMain.handle("ollama-chat-start", (event, payload) =>
  streamOllamaChat(payload, (evt) => {
    if (!event.sender.isDestroyed()) {
      event.sender.send("ollama-chat-event", evt);
    }
  }),
);
ipcMain.on("ollama-chat-abort", (_e, requestId) => abortOllamaChat(requestId));
ipcMain.handle("transcribe-local", (_e, payload) => transcribeLocal(payload));
ipcMain.handle("browser-run-plan", (event, payload) =>
  runBrowserPlan(app, payload, (evt) => {
    if (!event.sender.isDestroyed()) {
      event.sender.send("browser-automation-event", evt);
    }
  }),
);
ipcMain.handle("browser-cancel", () => cancelBrowserTask());
ipcMain.handle("browser-confirm", (_e, payload) =>
  resolveBrowserConfirmation(String(payload?.taskId || ""), Boolean(payload?.approved)),
);
ipcMain.handle("browser-status", () => getBrowserStatus());
ipcMain.handle("updater-check", () => checkForUpdates(app));
ipcMain.handle("updater-install", (event, downloadUrl) =>
  downloadAndInstallUpdate(
    app,
    String(downloadUrl || ""),
    (progress) => {
      if (!event.sender.isDestroyed()) {
        event.sender.send("updater-progress", progress);
      }
    },
    () => exitJarvisApp(),
  ),
);

process.on("uncaughtException", (err) => {
  console.error("[jarvis-electron] uncaughtException:", err);
});
process.on("unhandledRejection", (reason) => {
  console.error("[jarvis-electron] unhandledRejection:", reason);
});

app.on("child-process-gone", (_e, details) => {
  console.error("[jarvis-electron] child-process-gone:", details.type, details.reason, details.exitCode);
});

app.whenReady().then(() => {
  createWindow();
  createTray();
  destroyFloatingOrb();
  registerVoiceShortcut(activeShortcut);
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
    else openJarvisWindow();
  });
});

app.on("before-quit", () => {
  isQuitting = true;
  destroyFloatingOrb();
  closeBrowserSession();
  stopWhisperWorker();
});

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
  destroyFloatingOrb();
  closeBrowserSession();
  stopWhisperWorker();
});

app.on("window-all-closed", () => {
  if (isQuitting && process.platform !== "darwin") {
    app.quit();
  }
});
