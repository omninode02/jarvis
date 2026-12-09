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
} = require("electron");
const path = require("path");

// JARVIS desktop wrapper: loads the published app so auth, voice, and AI
// (all server-backed) keep working and the desktop app is never stale.
const APP_URL = process.env.JARVIS_APP_URL || "https://jarvizz-ai.vercel.app";

let mainWin = null;
let tray = null;
let isQuitting = false;
let popoutMode = false;
let popoutOnExit = true;
let savedBounds = null;
let activeShortcut = "CommandOrControl+Shift+J";
const START_HIDDEN = process.argv.includes("--hidden");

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
  if (!mainWin.isVisible() || popoutMode) enterPopout(true);
  else {
    mainWin.show();
    mainWin.focus();
  }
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
  const menu = Menu.buildFromTemplate([
    { label: "Voice Activate (" + activeShortcut + ")", click: () => triggerGlobalVoice() },
    { label: "Pop Out Over Windows", click: () => enterPopout(true) },
    { label: "Show Full J.A.R.V.I.S.", click: () => exitPopout() },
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
    if (!mainWin.isVisible()) {
      enterPopout(true);
    } else if (popoutMode) {
      exitPopout();
    } else {
      mainWin.focus();
    }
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

  // Closing the window keeps Jarvis accessible as a floating pop-out over other apps
  // unless Quit was requested from the system tray.
  win.on("close", (e) => {
    if (!isQuitting && popoutOnExit) {
      e.preventDefault();
      if (popoutMode) {
        win.hide();
      } else {
        enterPopout(false);
      }
    }
  });

  // Allow microphone / media so voice commands and wake-word work in-app.
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    const allowed = ["media", "mediaKeySystem", "audioCapture", "speaker-selection", "notifications"];
    callback(allowed.includes(permission));
  });
  session.defaultSession.setPermissionCheckHandler((_wc, permission) =>
    ["media", "mediaKeySystem", "audioCapture", "speaker-selection", "notifications"].includes(permission),
  );

  // Open external links (ChatGPT, Gemini, Claude, etc.) in the system browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(APP_URL) || url.startsWith("http://localhost:")) return { action: "allow" };
    openExternalSafe(url);
    return { action: "deny" };
  });

  win.loadURL(APP_URL);
}

ipcMain.on("live-mini", (_e, on) => {
  if (on) enterPopout(false);
  else exitPopout();
});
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
  try {
    if (!Notification.isSupported()) return;
    const title = typeof payload?.title === "string" ? payload.title : "J.A.R.V.I.S.";
    const body = typeof payload?.body === "string" ? payload.body : "";
    new Notification({
      title,
      body,
      icon: path.join(__dirname, "icon.png"),
      urgency: "critical",
    }).show();
  } catch {
    /* ignore */
  }
});
ipcMain.on("set-voice-shortcut", (_e, accel) => registerVoiceShortcut(accel));
ipcMain.on("set-popout-on-exit", (_e, on) => {
  popoutOnExit = !!on;
});
ipcMain.on("set-auto-launch", (_e, on) => setAutoLaunch(on));
ipcMain.handle("get-auto-launch", () => getAutoLaunch());

app.whenReady().then(() => {
  createWindow();
  createTray();
  registerVoiceShortcut(activeShortcut);
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
    else if (mainWin && !mainWin.isVisible()) enterPopout(true);
  });
});

app.on("before-quit", () => {
  isQuitting = true;
});

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin" && isQuitting) app.quit();
});
