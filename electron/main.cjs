const { app, BrowserWindow, session, shell, ipcMain, screen } = require("electron");
const path = require("path");

// JARVIS desktop wrapper: loads the published app so auth, voice, and AI
// (all server-backed) keep working and the desktop app is never stale.
const APP_URL = "https://jarvis0777.lovable.app";

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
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

  // Live mode: shrink into a small always-on-top floating orb over other apps.
  let saved = null;
  ipcMain.on("live-mini", (_e, on) => {
    if (on && !saved) {
      saved = win.getBounds();
      const { workArea } = screen.getPrimaryDisplay();
      win.setMinimumSize(200, 260);
      win.setBounds({ width: 220, height: 280, x: workArea.x + workArea.width - 240, y: workArea.y + workArea.height - 300 });
      win.setAlwaysOnTop(true, "floating");
      win.setVisibleOnAllWorkspaces(true);
    } else if (!on && saved) {
      win.setAlwaysOnTop(false);
      win.setMinimumSize(1024, 700);
      win.setBounds(saved);
      saved = null;
      win.focus();
    }
  });

  // Allow microphone / media so voice commands and wake-word work in-app.
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    const allowed = ["media", "mediaKeySystem", "audioCapture", "speaker-selection"];
    callback(allowed.includes(permission));
  });
  session.defaultSession.setPermissionCheckHandler((_wc, permission) =>
    ["media", "mediaKeySystem", "audioCapture", "speaker-selection"].includes(permission),
  );

  // Open external links in the system browser, keep app navigation inside.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(APP_URL)) return { action: "allow" };
    shell.openExternal(url);
    return { action: "deny" };
  });

  win.loadURL(APP_URL);
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
