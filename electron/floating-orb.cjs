const { BrowserWindow, Menu, screen } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const ORB_WIN_SIZE = 108;
const ORB_ASK_WIDTH = 340;
const ORB_ASK_HEIGHT = 116;

let orbWin = null;
let displayListenersAttached = false;
let quickAskExpanded = false;
let latestOrbState = { aiState: "idle", snapEnabled: false, timerText: "", alertActive: false };

function configPath(app) {
  return path.join(app.getPath("userData"), "floating-orb-config.json");
}

function loadOrbConfig(app) {
  try {
    const raw = fs.readFileSync(configPath(app), "utf8");
    const parsed = JSON.parse(raw);
    return {
      enabled: parsed.enabled !== false,
      x: typeof parsed.x === "number" ? parsed.x : null,
      y: typeof parsed.y === "number" ? parsed.y : null,
    };
  } catch {
    return { enabled: true, x: null, y: null };
  }
}

function saveOrbConfig(app, next) {
  try {
    fs.mkdirSync(path.dirname(configPath(app)), { recursive: true });
    fs.writeFileSync(configPath(app), JSON.stringify(next, null, 2), "utf8");
  } catch {
    /* ignore config persistence errors */
  }
}

/**
 * Clamps (x, y) to the nearest monitor's workArea so the orb never becomes
 * unreachable after monitor disconnects or resolution changes.
 */
function clampToWorkArea(x, y) {
  const targetDisplay =
    typeof x === "number" && typeof y === "number"
      ? screen.getDisplayNearestPoint({ x: Math.round(x), y: Math.round(y) })
      : screen.getPrimaryDisplay();
  const wa = targetDisplay.workArea;
  const maxX = wa.x + wa.width - ORB_WIN_SIZE;
  const maxY = wa.y + wa.height - ORB_WIN_SIZE;
  const defaultX = wa.x + wa.width - ORB_WIN_SIZE - 26;
  const defaultY = wa.y + wa.height - ORB_WIN_SIZE - 28;
  return {
    x: Math.min(maxX, Math.max(wa.x, typeof x === "number" ? Math.round(x) : defaultX)),
    y: Math.min(maxY, Math.max(wa.y, typeof y === "number" ? Math.round(y) : defaultY)),
  };
}

function isOrbEnabled(app) {
  return loadOrbConfig(app).enabled;
}

function ensureOrbPositionOnScreen(app) {
  if (!orbWin || orbWin.isDestroyed()) return;
  const [x, y] = orbWin.getPosition();
  const clamped = clampToWorkArea(x, y);
  if (clamped.x !== x || clamped.y !== y) {
    orbWin.setPosition(clamped.x, clamped.y);
    const cfg = loadOrbConfig(app);
    saveOrbConfig(app, { ...cfg, x: clamped.x, y: clamped.y });
  }
}

function createFloatingOrb(app, onStateChange) {
  const cfg = loadOrbConfig(app);
  if (!cfg.enabled) return null;
  if (orbWin && !orbWin.isDestroyed()) {
    if (!orbWin.isVisible()) orbWin.showInactive();
    return orbWin;
  }

  const pos = clampToWorkArea(cfg.x, cfg.y);
  orbWin = new BrowserWindow({
    width: ORB_WIN_SIZE,
    height: ORB_WIN_SIZE,
    x: pos.x,
    y: pos.y,
    frame: false,
    transparent: true,
    resizable: false,
    movable: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    focusable: false,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, "orb-preload.cjs"),
    },
  });

  orbWin.setAlwaysOnTop(true, "screen-saver");
  orbWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  void orbWin.loadFile(path.join(__dirname, "orb.html"));

  orbWin.once("ready-to-show", () => {
    if (orbWin && !orbWin.isDestroyed()) {
      orbWin.showInactive();
      orbWin.webContents.send("orb-state", latestOrbState);
    }
  });

  orbWin.on("closed", () => {
    orbWin = null;
  });

  if (!displayListenersAttached) {
    displayListenersAttached = true;
    const handleDisplayChange = () => ensureOrbPositionOnScreen(app);
    screen.on("display-metrics-changed", handleDisplayChange);
    screen.on("display-added", handleDisplayChange);
    screen.on("display-removed", handleDisplayChange);
  }

  onStateChange?.(true);
  return orbWin;
}

function destroyFloatingOrb() {
  if (orbWin && !orbWin.isDestroyed()) {
    orbWin.close();
  }
  orbWin = null;
}

function setFloatingOrbEnabled(app, enabled, onStateChange) {
  const cfg = loadOrbConfig(app);
  const next = { ...cfg, enabled: Boolean(enabled) };
  saveOrbConfig(app, next);
  if (next.enabled) {
    createFloatingOrb(app, onStateChange);
  } else {
    destroyFloatingOrb();
  }
  onStateChange?.(next.enabled);
  return next.enabled;
}

function moveFloatingOrbBy(dx, dy) {
  if (!orbWin || orbWin.isDestroyed()) return;
  const numDx = Number(dx);
  const numDy = Number(dy);
  if (!Number.isFinite(numDx) || !Number.isFinite(numDy)) return;
  try {
    const pos = orbWin.getPosition();
    const x = Number(pos?.[0]);
    const y = Number(pos?.[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const nextX = Math.trunc(Math.round(x + numDx));
    const nextY = Math.trunc(Math.round(y + numDy));
    if (!Number.isSafeInteger(nextX) || !Number.isSafeInteger(nextY)) return;
    orbWin.setPosition(nextX, nextY);
  } catch {
    /* ignore transient drag/display coordinate errors */
  }
}

function persistFloatingOrbPosition(app) {
  if (!orbWin || orbWin.isDestroyed()) return;
  try {
    const pos = orbWin.getPosition();
    const x = Number(pos?.[0]);
    const y = Number(pos?.[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const clamped = clampToWorkArea(x, y);
    if (
      Number.isSafeInteger(clamped.x) &&
      Number.isSafeInteger(clamped.y) &&
      (clamped.x !== x || clamped.y !== y)
    ) {
      orbWin.setPosition(clamped.x, clamped.y);
    }
    const cfg = loadOrbConfig(app);
    saveOrbConfig(app, { ...cfg, x: clamped.x, y: clamped.y });
  } catch {
    /* ignore transient persistence errors */
  }
}

function showOrbContextMenu(app, actions) {
  if (!orbWin || orbWin.isDestroyed()) return;
  const menu = Menu.buildFromTemplate([
    { label: "Open J.A.R.V.I.S.", click: () => actions.openMain() },
    { label: "Start Voice Interaction", click: () => actions.startVoice() },
    { type: "separator" },
    {
      label: "Hide Floating Orb",
      click: () => setFloatingOrbEnabled(app, false, actions.onOrbStateChange),
    },
    { label: "Settings", click: () => actions.openSettings() },
    { type: "separator" },
    { label: "Exit J.A.R.V.I.S.", click: () => actions.exitApp() },
  ]);
  menu.popup({ window: orbWin });
}

function setOrbQuickAskExpanded(app, open) {
  if (!orbWin || orbWin.isDestroyed()) return;
  const next = Boolean(open);
  if (next === quickAskExpanded) return;
  quickAskExpanded = next;
  const [x, y] = orbWin.getPosition();
  if (next) {
    const wa = screen.getDisplayNearestPoint({ x, y }).workArea;
    const width = ORB_ASK_WIDTH;
    const height = ORB_ASK_HEIGHT;
    const clampedX = Math.min(wa.x + wa.width - width - 8, Math.max(wa.x + 8, x - (width - ORB_WIN_SIZE)));
    const clampedY = Math.min(wa.y + wa.height - height - 8, Math.max(wa.y + 8, y));
    orbWin.setFocusable(true);
    orbWin.setBounds({ x: clampedX, y: clampedY, width, height });
    orbWin.focus();
  } else {
    const cfg = loadOrbConfig(app);
    const pos = clampToWorkArea(cfg.x ?? x, cfg.y ?? y);
    orbWin.setFocusable(false);
    orbWin.setBounds({ x: pos.x, y: pos.y, width: ORB_WIN_SIZE, height: ORB_WIN_SIZE });
  }
}

function updateFloatingOrbState(patch) {
  latestOrbState = { ...latestOrbState, ...patch };
  if (orbWin && !orbWin.isDestroyed()) {
    orbWin.webContents.send("orb-state", latestOrbState);
  }
}

module.exports = {
  isOrbEnabled,
  createFloatingOrb,
  destroyFloatingOrb,
  setFloatingOrbEnabled,
  moveFloatingOrbBy,
  persistFloatingOrbPosition,
  showOrbContextMenu,
  setOrbQuickAskExpanded,
  updateFloatingOrbState,
};
