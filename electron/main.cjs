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
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { executeLocalAction, listLocalControlCapabilities } = require("./local-control.cjs");
const {
  checkOllamaStatus,
  startOllamaService,
  pullOllamaModel,
  streamOllamaChat,
  abortOllamaChat,
  warmupOllama,
} = require("./ollama.cjs");

// JARVIS desktop wrapper: loads the published app so auth, voice, and AI
// (all server-backed) keep working and the desktop app is never stale.
const APP_URL = process.env.JARVIS_APP_URL || "https://jarvis-ai-os.indusforge.workers.dev/app";
const APP_ORIGIN = new URL(APP_URL).origin;

let mainWin = null;
let liveEyeWin = null;
let tray = null;
let isQuitting = false;
let popoutMode = false;
let popoutOnExit = false;
let savedBounds = null;
let activeShortcut = "CommandOrControl+Shift+J";
const START_HIDDEN = process.argv.includes("--hidden");

let gestureProcess = null;
let gestureBuffer = "";
let whisperProcess = null;
let whisperBuffer = "";
let whisperReady = false;
let whisperReadyPromise = null;
const whisperPending = new Map();
let gestureStatus = {
  active: false,
  starting: false,
  permission: "ask",
  muted: false,
  error: null,
};

function gestureConfigPath() {
  return path.join(app.getPath("userData"), "gesture-config.json");
}

function loadGestureConfig() {
  try {
    const raw = fs.readFileSync(gestureConfigPath(), "utf8");
    const parsed = JSON.parse(raw);
    return {
      permission: ["granted", "denied", "ask"].includes(parsed.permission)
        ? parsed.permission
        : "ask",
      enabled: Boolean(parsed.enabled),
      muted: Boolean(parsed.muted),
    };
  } catch {
    return { permission: "ask", enabled: false, muted: false };
  }
}

function saveGestureConfig(next) {
  try {
    fs.mkdirSync(path.dirname(gestureConfigPath()), { recursive: true });
    fs.writeFileSync(gestureConfigPath(), JSON.stringify(next, null, 2), "utf8");
  } catch {
    /* ignore config persistence errors */
  }
}

function getGestureStatus() {
  const cfg = loadGestureConfig();
  return {
    ...gestureStatus,
    permission: cfg.permission,
    enabled: cfg.enabled,
    muted: cfg.muted,
  };
}

function broadcastGestureStatus() {
  const status = getGestureStatus();
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.webContents.send("gesture-status", status);
  }
  rebuildTrayMenu();
}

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

function resolveGestureSidecar() {
  const devDir = path.resolve(__dirname, "..", "python-gesture");
  const packagedDir = path.join(process.resourcesPath || "", "python-gesture");
  const isDev = fs.existsSync(path.join(devDir, "gesture_service.py"));
  const sidecarDir = isDev ? devDir : packagedDir;
  const scriptPath = path.join(sidecarDir, "gesture_service.py");
  if (!fs.existsSync(scriptPath)) {
    return null;
  }

  const writableVenvDir = isDev
    ? path.join(devDir, ".venv")
    : path.join(app.getPath("userData"), "python-gesture-venv");
  const venvPython = path.join(writableVenvDir, "Scripts", "python.exe");
  const hasMediapipe = fs.existsSync(
    path.join(writableVenvDir, "Lib", "site-packages", "mediapipe"),
  );
  if (fs.existsSync(venvPython) && hasMediapipe) {
    return {
      sidecarDir,
      writableVenvDir,
      command: venvPython,
      args: [scriptPath, "--permission-granted"],
    };
  }

  // Use UV_PROJECT_ENVIRONMENT in userData so packaged apps never write into read-only Program Files.
  const args = isDev
    ? ["run", "--no-sync", "--directory", sidecarDir, "python", "gesture_service.py", "--permission-granted"]
    : ["run", "--frozen", "--directory", sidecarDir, "python", "gesture_service.py", "--permission-granted"];

  return {
    sidecarDir,
    writableVenvDir,
    command: resolveUvBinary(),
    args,
  };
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
    try {
      whisperProcess.stdin?.write("quit\n");
    } catch {
      /* ignore */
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

async function transcribeLocal(payload) {
  const ready = await ensureWhisperWorker();
  if (!ready.ok || !whisperProcess || !whisperProcess.stdin) {
    return { ok: false, error: ready.error || "Local Whisper unavailable." };
  }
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

async function requestCameraPermission(forceAsk = false) {
  const cfg = loadGestureConfig();
  if (!forceAsk && cfg.permission === "granted") {
    return true;
  }

  const dialogOpts = {
    type: "question",
    title: "Camera Permission — J.A.R.V.I.S.",
    message: "Allow J.A.R.V.I.S. to access your camera for hand-gesture control?",
    detail:
      "Runs locally via the Python MediaPipe sidecar in background mode (index pointer, pinch click, pinch-hold to close window, two-finger scroll, fist play/pause, open palm to wake Jarvis) and reads gestures aloud. Video never leaves your PC.",
    buttons: ["Allow Camera", "Deny"],
    defaultId: 0,
    cancelId: 1,
    noLink: true,
    checkboxLabel: "Remember my choice",
    checkboxChecked: true,
  };
  const result =
    mainWin && !mainWin.isDestroyed()
      ? await dialog.showMessageBox(mainWin, dialogOpts)
      : await dialog.showMessageBox(dialogOpts);

  const allowed = result.response === 0;
  if (result.checkboxChecked) {
    saveGestureConfig({
      ...cfg,
      permission: allowed ? "granted" : "denied",
      enabled: allowed ? cfg.enabled : false,
    });
  } else if (!allowed) {
    saveGestureConfig({ ...cfg, enabled: false });
  }
  broadcastGestureStatus();
  return allowed;
}

function sendGestureCommand(cmd) {
  if (gestureProcess && gestureProcess.stdin && !gestureProcess.stdin.destroyed) {
    try {
      gestureProcess.stdin.write(`${cmd}\n`);
    } catch {
      /* ignore broken pipe */
    }
  }
}

function stopGestureSidecar(persistDisabled = false) {
  if (persistDisabled) {
    const cfg = loadGestureConfig();
    saveGestureConfig({ ...cfg, enabled: false });
  }
  if (gestureProcess) {
    const proc = gestureProcess;
    gestureProcess = null;
    sendGestureCommand("stop");
    try {
      proc.stdin?.end();
    } catch {
      /* ignore */
    }
    setTimeout(() => {
      try {
        if (!proc.killed) proc.kill();
      } catch {
        /* ignore */
      }
    }, 600);
  }
  gestureBuffer = "";
  gestureStatus = { ...gestureStatus, active: false, starting: false };
  broadcastGestureStatus();
}

function handleGestureLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return;
  let msg;
  try {
    msg = JSON.parse(trimmed);
  } catch {
    return;
  }
  if (msg.event === "ready") {
    gestureStatus = { ...gestureStatus, active: true, starting: false, error: null };
    const cfg = loadGestureConfig();
    if (cfg.muted) sendGestureCommand("mute");
    broadcastGestureStatus();
    return;
  }
  if (msg.event === "gesture") {
    if (msg.action === "open_jarvis") {
      openJarvisWindow();
    }
    if (mainWin && !mainWin.isDestroyed()) {
      mainWin.webContents.send("gesture-event", msg);
    }
    return;
  }
  if (msg.event === "speak") {
    if (mainWin && !mainWin.isDestroyed()) {
      mainWin.webContents.send("gesture-speak", String(msg.text || ""));
    }
    return;
  }
  if (msg.event === "error") {
    const errMsg = String(msg.message || "Camera gesture service failed.");
    gestureStatus = { ...gestureStatus, active: false, starting: false, error: errMsg };
    if (msg.code === "camera_unavailable" || msg.code === "camera_permission_denied") {
      const cfg = loadGestureConfig();
      saveGestureConfig({ ...cfg, enabled: false });
      showDesktopAlert("J.A.R.V.I.S. Camera", errMsg);
    }
    broadcastGestureStatus();
  }
}

async function setGestureEnabled(enabled) {
  const cfg = loadGestureConfig();
  if (!enabled) {
    stopGestureSidecar(true);
    return getGestureStatus();
  }

  const allowed = await requestCameraPermission(false);
  if (!allowed) {
    gestureStatus = {
      ...gestureStatus,
      active: false,
      starting: false,
      error: "Camera permission denied.",
    };
    saveGestureConfig({ ...cfg, permission: loadGestureConfig().permission, enabled: false });
    broadcastGestureStatus();
    return getGestureStatus();
  }

  saveGestureConfig({ ...loadGestureConfig(), enabled: true });
  if (gestureProcess) {
    return getGestureStatus();
  }

  const runner = resolveGestureSidecar();
  if (!runner) {
    const msg = "Python gesture sidecar script (python-gesture/gesture_service.py) was not found.";
    gestureStatus = { ...gestureStatus, active: false, starting: false, error: msg };
    saveGestureConfig({ ...loadGestureConfig(), enabled: false });
    broadcastGestureStatus();
    return getGestureStatus();
  }

  gestureStatus = { ...gestureStatus, starting: true, error: null };
  broadcastGestureStatus();

  const child = spawn(runner.command, runner.args, {
    cwd: runner.sidecarDir,
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
    env: {
      ...process.env,
      UV_PROJECT_ENVIRONMENT: runner.writableVenvDir,
      MPLCONFIGDIR: path.join(app.getPath("temp"), "jarvis_mplconfig"),
      PYTHONUNBUFFERED: "1",
    },
  });
  gestureProcess = child;

  child.stdout.on("data", (chunk) => {
    gestureBuffer += chunk.toString("utf8");
    const lines = gestureBuffer.split(/\r?\n/);
    gestureBuffer = lines.pop() ?? "";
    for (const line of lines) handleGestureLine(line);
  });

  child.stderr.on("data", (chunk) => {
    const text = chunk.toString("utf8").trim();
    if (text && gestureStatus.starting) {
      // Surface critical startup errors while ignoring noisy MediaPipe INFO logs.
      if (/Traceback|Error|Exception/i.test(text)) {
        gestureStatus = { ...gestureStatus, error: text.slice(0, 300) };
      }
    }
  });

  child.on("error", (err) => {
    if (gestureProcess === child) gestureProcess = null;
    gestureStatus = {
      ...gestureStatus,
      active: false,
      starting: false,
      error: `Failed to start Python gesture sidecar: ${err.message}`,
    };
    saveGestureConfig({ ...loadGestureConfig(), enabled: false });
    broadcastGestureStatus();
  });

  child.on("exit", (code) => {
    if (gestureProcess === child) gestureProcess = null;
    gestureStatus = {
      ...gestureStatus,
      active: false,
      starting: false,
      ...(code && code !== 0 && !gestureStatus.error
        ? { error: `Gesture sidecar exited with code ${code}` }
        : {}),
    };
    broadcastGestureStatus();
  });

  return getGestureStatus();
}

function setGestureSpeech(speechOn) {
  const muted = !speechOn;
  const cfg = loadGestureConfig();
  saveGestureConfig({ ...cfg, muted });
  gestureStatus = { ...gestureStatus, muted };
  sendGestureCommand(muted ? "mute" : "unmute");
  broadcastGestureStatus();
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

function enterLiveOrb(focusWin = false) {
  if (!mainWin || mainWin.isDestroyed()) return;
  if (!popoutMode) {
    savedBounds = mainWin.getBounds();
  }
  const { workArea } = screen.getPrimaryDisplay();
  popoutMode = true;
  mainWin.setMinimumSize(180, 210);
  mainWin.setBounds({
    width: 210,
    height: 240,
    x: workArea.x + workArea.width - 230,
    y: workArea.y + workArea.height - 260,
  });
  mainWin.setAlwaysOnTop(true, "screen-saver");
  mainWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  mainWin.show();
  if (focusWin) mainWin.focus();
}

function enterPopout(focusWin = true) {
  if (!mainWin || mainWin.isDestroyed()) return;
  if (!popoutMode) {
    savedBounds = mainWin.getBounds();
  }
  const { workArea } = screen.getPrimaryDisplay();
  popoutMode = true;
  mainWin.setMinimumSize(240, 320);
  mainWin.setBounds({
    width: 280,
    height: 410,
    x: workArea.x + workArea.width - 300,
    y: workArea.y + workArea.height - 430,
  });
  mainWin.setAlwaysOnTop(true, "screen-saver");
  mainWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  mainWin.show();
  if (focusWin) mainWin.focus();
  mainWin.webContents.send("popout-changed", true);
}

function exitPopout() {
  if (!mainWin || mainWin.isDestroyed()) return;
  popoutMode = false;
  mainWin.setAlwaysOnTop(false);
  mainWin.setVisibleOnAllWorkspaces(false);
  mainWin.setMinimumSize(1024, 700);
  if (savedBounds) {
    mainWin.setBounds(savedBounds);
    savedBounds = null;
  }
  mainWin.show();
  mainWin.focus();
  mainWin.webContents.send("popout-changed", false);
}

function openJarvisWindow() {
  if (!mainWin || mainWin.isDestroyed()) {
    createWindow();
    return;
  }
  if (mainWin.isMinimized()) mainWin.restore();
  if (popoutMode) {
    exitPopout();
  } else {
    mainWin.show();
    mainWin.focus();
  }
}

function triggerGlobalVoice() {
  if (!mainWin || mainWin.isDestroyed()) {
    createWindow();
    return;
  }
  if (mainWin.isMinimized()) mainWin.restore();
  if (!mainWin.isVisible()) {
    enterPopout(true);
  } else {
    mainWin.show();
    mainWin.focus();
  }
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
  const gStatus = getGestureStatus();
  const menu = Menu.buildFromTemplate([
    { label: "Voice Activate (" + activeShortcut + ")", click: () => triggerGlobalVoice() },
    {
      label: "Show J.A.R.V.I.S.",
      click: () => {
        if (!mainWin || mainWin.isDestroyed()) createWindow();
        else {
          if (mainWin.isMinimized()) mainWin.restore();
          mainWin.show();
          mainWin.focus();
        }
      },
    },
    { type: "separator" },
    {
      label: gStatus.starting
        ? "Hand Gesture Camera (Starting...)"
        : "Hand Gesture Camera",
      type: "checkbox",
      checked: gStatus.active || gStatus.starting,
      click: (item) => {
        void setGestureEnabled(item.checked);
      },
    },
    {
      label: "Camera Permission Settings...",
      click: () => {
        void requestCameraPermission(true);
      },
    },
    { type: "separator" },
    {
      label: "Launch on Windows Startup",
      type: "checkbox",
      checked: getAutoLaunch(),
      click: (item) => setAutoLaunch(item.checked),
    },
    { type: "separator" },
    {
      label: "Quit J.A.R.V.I.S.",
      click: () => {
        isQuitting = true;
        app.quit();
      },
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
      backgroundThrottling: false,
    },
  });
  mainWin = win;

  // Keep normal window minimize/close behavior (never shrink into a small square pop-up).
  win.on("close", (e) => {
    if (!isQuitting && popoutOnExit) {
      e.preventDefault();
      win.hide();
      return;
    }
    if (liveEyeWin && !liveEyeWin.isDestroyed()) {
      liveEyeWin.close();
      liveEyeWin = null;
    }
    isQuitting = true;
    stopGestureSidecar(false);
    stopWhisperWorker();
    app.quit();
  });

  win.on("closed", () => {
    if (liveEyeWin && !liveEyeWin.isDestroyed()) {
      liveEyeWin.close();
      liveEyeWin = null;
    }
    isQuitting = true;
    stopGestureSidecar(false);
    stopWhisperWorker();
    app.quit();
    if (mainWin === win) mainWin = null;
  });

  // Allow microphone / notifications seamlessly while prompting explicitly before granting camera access.
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback, details) => {
    const wantsVideo =
      permission === "videoCapture" ||
      (permission === "media" &&
        Array.isArray(details?.mediaTypes) &&
        details.mediaTypes.includes("video"));
    if (wantsVideo) {
      void requestCameraPermission(false).then((ok) => callback(ok));
      return;
    }
    const allowed = ["media", "mediaKeySystem", "audioCapture", "speaker-selection", "notifications"];
    callback(allowed.includes(permission));
  });
  session.defaultSession.setPermissionCheckHandler((_wc, permission, _origin, details) => {
    if (
      permission === "videoCapture" ||
      (permission === "media" &&
        Array.isArray(details?.mediaTypes) &&
        details.mediaTypes.includes("video"))
    ) {
      return loadGestureConfig().permission === "granted";
    }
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

  win.loadURL(APP_URL);
}

function updateLiveEyeOverlay(payload) {
  const active = Boolean(payload && payload.active);
  if (!active) {
    if (liveEyeWin && !liveEyeWin.isDestroyed()) {
      liveEyeWin.close();
    }
    liveEyeWin = null;
    return;
  }
  const state = String((payload && payload.state) || "listening");
  const muted = Boolean(payload && payload.muted);
  const accent = muted ? "#94a3b8" : state === "speaking" ? "#38bdf8" : "#22d3ee";
  const eyeScaleY = state === "speaking" ? "1.18" : state === "listening" ? "0.95" : "0.75";

  if (!liveEyeWin || liveEyeWin.isDestroyed()) {
    const { workArea } = screen.getPrimaryDisplay();
    liveEyeWin = new BrowserWindow({
      width: 118,
      height: 118,
      x: workArea.x + workArea.width - 142,
      y: workArea.y + workArea.height - 142,
      frame: false,
      transparent: true,
      resizable: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      hasShadow: false,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        preload: path.join(__dirname, "preload.cjs"),
      },
    });
    liveEyeWin.setAlwaysOnTop(true, "screen-saver");
    liveEyeWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    liveEyeWin.on("closed", () => {
      liveEyeWin = null;
    });
  }

  const html = `<!doctype html><html><body style="margin:0;background:transparent;overflow:hidden;display:grid;place-items:center;height:100vh;user-select:none;">
  <div id="eye-orb" title="Drag to move · Click to open J.A.R.V.I.S." style="cursor:grab;width:88px;height:88px;border-radius:9999px;background:radial-gradient(circle at 30% 30%,rgba(15,23,42,.96),rgba(2,6,23,.98));border:2px solid ${accent};box-shadow:0 0 24px ${accent}66,inset 0 0 18px ${accent}33;display:grid;place-items:center;position:relative;">
    <svg width="56" height="32" viewBox="0 0 56 32" fill="none" style="pointer-events:none;transform:scaleY(${eyeScaleY});transition:transform .16s ease;">
      <rect x="6" y="7" width="16" height="18" rx="8" fill="${accent}" style="filter:drop-shadow(0 0 8px ${accent})"/>
      <rect x="34" y="7" width="16" height="18" rx="8" fill="${accent}" style="filter:drop-shadow(0 0 8px ${accent})"/>
      <circle cx="14" cy="14" r="3" fill="#ecfeff" opacity="0.9"/>
      <circle cx="42" cy="14" r="3" fill="#ecfeff" opacity="0.9"/>
    </svg>
    <span style="pointer-events:none;position:absolute;top:7px;right:7px;width:9px;height:9px;border-radius:9999px;background:${muted ? "#f59e0b" : "#34d399"};box-shadow:0 0 8px ${muted ? "#f59e0b" : "#34d399"};"></span>
  </div>
  <script>
    const orb = document.getElementById('eye-orb');
    let dragging = false, moved = false, lastX = 0, lastY = 0;
    orb.addEventListener('pointerdown', (e) => {
      dragging = true; moved = false; lastX = e.screenX; lastY = e.screenY;
      orb.style.cursor = 'grabbing';
      orb.setPointerCapture(e.pointerId);
    });
    orb.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.screenX - lastX, dy = e.screenY - lastY;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) moved = true;
        lastX = e.screenX; lastY = e.screenY;
        window.jarvisDesktop?.moveLiveEye?.(dx, dy);
      }
    });
    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      orb.style.cursor = 'grab';
      if (!moved) window.jarvisDesktop?.focusMain?.();
    };
    orb.addEventListener('pointerup', endDrag);
    orb.addEventListener('pointercancel', endDrag);
  </script></body></html>`;
  void liveEyeWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
}

ipcMain.on("move-live-eye", (_e, dx, dy) => {
  if (!liveEyeWin || liveEyeWin.isDestroyed()) return;
  const [x, y] = liveEyeWin.getPosition();
  liveEyeWin.setPosition(Math.round(x + Number(dx || 0)), Math.round(y + Number(dy || 0)));
});
ipcMain.on("focus-main", () => {
  if (!mainWin || mainWin.isDestroyed()) return;
  if (popoutMode) exitPopout();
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

ipcMain.on("live-mini", (_e, on) => {
  if (on) enterLiveOrb(false);
  else exitPopout();
});
ipcMain.on("live-eye-overlay", (_e, payload) => updateLiveEyeOverlay(payload));
ipcMain.on("popout-mode", (_e, on) => {
  if (on) enterPopout(true);
  else exitPopout();
});
ipcMain.on("hide-to-tray", () => {
  if (mainWin && !mainWin.isDestroyed()) mainWin.hide();
});
ipcMain.on("quit-app", () => {
  isQuitting = true;
  app.quit();
});
ipcMain.on("open-external", (_e, url) => openExternalSafe(url));
ipcMain.on("show-notification", (_e, payload) => {
  showDesktopAlert(payload?.title, payload?.body, { focusWindow: Boolean(payload?.focusWindow) });
});
ipcMain.on("set-voice-shortcut", (_e, accel) => registerVoiceShortcut(accel));
ipcMain.on("set-popout-on-exit", (_e, on) => {
  popoutOnExit = !!on;
});
ipcMain.on("set-auto-launch", (_e, on) => setAutoLaunch(on));
ipcMain.handle("get-auto-launch", () => getAutoLaunch());
ipcMain.handle("request-camera-permission", (_e, force) => requestCameraPermission(Boolean(force)));
ipcMain.handle("set-gesture-enabled", (_e, on) => setGestureEnabled(Boolean(on)));
ipcMain.on("set-gesture-speech", (_e, on) => setGestureSpeech(Boolean(on)));
ipcMain.handle("get-gesture-status", () => getGestureStatus());
ipcMain.handle("set-gesture-preview", (_e, on) => {
  sendGestureCommand(on ? "preview_on" : "preview_off");
  return true;
});
ipcMain.handle("test-gesture-simulator", async () => {
  const runner = resolveGestureSidecar();
  if (!runner) {
    return { ok: false, error: "Python gesture sidecar script was not found." };
  }
  const baseArgs = runner.args.filter((a) => a !== "--permission-granted");
  const extraFlags = ["--self-test"];
  if (gestureProcess) extraFlags.push("--skip-camera-check");
  return await new Promise((resolve) => {
    const proc = spawn(runner.command, [...baseArgs, ...extraFlags], {
      cwd: runner.sidecarDir,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
      env: {
        ...process.env,
        UV_PROJECT_ENVIRONMENT: runner.writableVenvDir,
        MPLCONFIGDIR: path.join(app.getPath("temp"), "jarvis_mplconfig"),
        PYTHONUNBUFFERED: "1",
      },
    });
    let out = "";
    let err = "";
    const timer = setTimeout(() => {
      try {
        proc.kill();
      } catch {
        /* ignore */
      }
      resolve({ ok: false, error: "Python gesture simulator timed out." });
    }, 45_000);
    proc.stdout.on("data", (d) => {
      out += d.toString("utf8");
    });
    proc.stderr.on("data", (d) => {
      err += d.toString("utf8");
    });
    proc.on("error", (e) => {
      clearTimeout(timer);
      resolve({ ok: false, error: e.message });
    });
    proc.on("close", (code) => {
      clearTimeout(timer);
      const lastLine = out
        .trim()
        .split(/\r?\n/)
        .reverse()
        .find((l) => l.trim().startsWith("{"));
      if (lastLine) {
        try {
          const parsed = JSON.parse(lastLine);
          if (gestureProcess && parsed.cameraAvailable === null) {
            parsed.cameraAvailable = true;
          }
          resolve(parsed);
          return;
        } catch {
          /* fall through */
        }
      }
      resolve({
        ok: false,
        error: err.trim().slice(0, 300) || `Simulator exited with code ${code}`,
      });
    });
  });
});
ipcMain.handle("run-local-action", (_e, payload) =>
  executeLocalAction(payload, { app, shell, dialog, getMainWindow: () => mainWin }),
);
ipcMain.handle("get-local-capabilities", () => listLocalControlCapabilities());
ipcMain.handle("ollama-status", (_e, opts) => checkOllamaStatus(opts || {}));
ipcMain.handle("ollama-start", (_e, opts) => startOllamaService(opts || {}));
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

app.whenReady().then(() => {
  createWindow();
  createTray();
  registerVoiceShortcut(activeShortcut);
  void warmupOllama();
  setTimeout(() => void ensureWhisperWorker(), 1500);
  const cfg = loadGestureConfig();
  if (cfg.enabled && cfg.permission === "granted") {
    void setGestureEnabled(true);
  }
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
    else if (mainWin && !mainWin.isVisible()) enterPopout(true);
  });
});

app.on("before-quit", () => {
  isQuitting = true;
  if (liveEyeWin && !liveEyeWin.isDestroyed()) liveEyeWin.close();
  stopGestureSidecar(false);
  stopWhisperWorker();
});

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
  stopGestureSidecar(false);
  stopWhisperWorker();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    isQuitting = true;
    app.quit();
  }
});
