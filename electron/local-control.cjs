const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const POWER_SHELL_TIMEOUT_MS = 8000;

function expandEnvPaths(relCandidates) {
  const roots = [
    process.env.LOCALAPPDATA,
    process.env.APPDATA,
    process.env.ProgramFiles,
    process.env["ProgramFiles(x86)"],
    process.env.SystemRoot || process.env.WINDIR,
  ].filter(Boolean);

  const out = [];
  for (const rel of relCandidates) {
    if (path.isAbsolute(rel)) {
      out.push(rel);
      continue;
    }
    for (const root of roots) {
      out.push(path.join(root, rel));
    }
  }
  return out;
}

function findInPath(exeNames) {
  const pathEntries = (process.env.PATH || "").split(path.delimiter).filter(Boolean);
  for (const dir of pathEntries) {
    for (const name of exeNames) {
      const full = path.join(dir, name);
      if (fs.existsSync(full)) return full;
    }
  }
  return null;
}

function findExecutable(relCandidates, pathNames = []) {
  for (const candidate of expandEnvPaths(relCandidates)) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return pathNames.length ? findInPath(pathNames) : null;
}

function spawnDetached(exePath, args = []) {
  return new Promise((resolve) => {
    try {
      const child = spawn(exePath, args, {
        detached: true,
        stdio: "ignore",
        shell: false,
        windowsHide: false,
      });
      let settled = false;
      child.once("error", (err) => {
        if (settled) return;
        settled = true;
        resolve({ ok: false, error: err.message });
      });
      child.once("spawn", () => {
        if (settled) return;
        settled = true;
        child.unref();
        resolve({ ok: true });
      });
    } catch (err) {
      resolve({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });
}

function runPowerShell(script, timeoutMs = POWER_SHELL_TIMEOUT_MS) {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let timedOut = false;

    const child = spawn(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
      {
        stdio: ["ignore", "pipe", "pipe"],
        shell: false,
        windowsHide: true,
      },
    );

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill();
      } catch {
        /* ignore */
      }
      resolve({ code: 1, stdout: stdout.trim(), stderr: "PowerShell command timed out" });
    }, timeoutMs);

    child.stdout.on("data", (d) => {
      stdout += d.toString("utf8");
    });
    child.stderr.on("data", (d) => {
      stderr += d.toString("utf8");
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({ code: 1, stdout: stdout.trim(), stderr: err.message });
    });
    child.on("exit", (code) => {
      if (timedOut) return;
      clearTimeout(timer);
      resolve({ code: code ?? 1, stdout: stdout.trim(), stderr: stderr.trim() });
    });
  });
}

async function sendVirtualKey(vkHex, repeat = 1) {
  const count = Math.max(1, Math.min(25, Math.trunc(repeat)));
  const hex = Number(vkHex);
  if (!Number.isInteger(hex)) return { code: 1, stderr: "Invalid virtual key" };
  const script = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class JarvisVk {
  [DllImport("user32.dll")]
  public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
}
"@
for ($i = 0; $i -lt ${count}; $i++) {
  [JarvisVk]::keybd_event(${hex}, 0, 0, [UIntPtr]::Zero)
  [JarvisVk]::keybd_event(${hex}, 0, 2, [UIntPtr]::Zero)
  Start-Sleep -Milliseconds 15
}
`;
  return runPowerShell(script);
}

async function sendKeyChord(vkCodes) {
  const safeCodes = vkCodes.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0 && n < 256);
  if (!safeCodes.length) return { code: 1, stderr: "Invalid key chord" };
  const downs = safeCodes.map((c) => `[JarvisChord]::keybd_event(${c}, 0, 0, [UIntPtr]::Zero)`).join("\n");
  const ups = [...safeCodes]
    .reverse()
    .map((c) => `[JarvisChord]::keybd_event(${c}, 0, 2, [UIntPtr]::Zero)`)
    .join("\n");
  const script = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class JarvisChord {
  [DllImport("user32.dll")]
  public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
}
"@
${downs}
Start-Sleep -Milliseconds 25
${ups}
`;
  return runPowerShell(script);
}

async function adjustBrightness({ targetPercent, deltaPercent }) {
  const hasAbsolute = typeof targetPercent === "number" && Number.isFinite(targetPercent);
  const clampedTarget = hasAbsolute ? Math.max(5, Math.min(100, Math.round(targetPercent))) : 0;
  const clampedDelta = Math.max(-50, Math.min(50, Math.round(deltaPercent || 0)));

  const script = hasAbsolute
    ? `
$m = Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $m) { Write-Output "NO_BRIGHTNESS_DEVICE"; exit 2 }
Invoke-CimMethod -InputObject $m -MethodName WmiSetBrightness -Arguments @{ Timeout = [uint32]1; Brightness = [byte]${clampedTarget} } | Out-Null
Write-Output "${clampedTarget}"
`
    : `
$b = Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightness -ErrorAction SilentlyContinue | Select-Object -First 1
$m = Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $b -or -not $m) { Write-Output "NO_BRIGHTNESS_DEVICE"; exit 2 }
$next = [math]::Max(5, [math]::Min(100, [int]$b.CurrentBrightness + (${clampedDelta})))
Invoke-CimMethod -InputObject $m -MethodName WmiSetBrightness -Arguments @{ Timeout = [uint32]1; Brightness = [byte]$next } | Out-Null
Write-Output $next
`;

  const res = await runPowerShell(script);
  if (res.stdout.includes("NO_BRIGHTNESS_DEVICE") || res.code !== 0) {
    return {
      ok: false,
      reply:
        "Display brightness control is unavailable on this screen (external desktop monitors often block WMI brightness).",
      spoken: "This display does not expose Windows brightness control.",
    };
  }
  const finalPct = Number.parseInt(res.stdout, 10);
  const pctLabel = Number.isFinite(finalPct) ? `${finalPct}%` : "updated";
  return {
    ok: true,
    reply: `Set screen brightness to **${pctLabel}**.`,
    spoken: `Brightness set to ${pctLabel}.`,
  };
}

async function closeActiveWindowSafe() {
  const selfPid = Number(process.pid);
  const script = `
Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class JarvisWinClose {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassNameW(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowTextW(IntPtr hWnd, StringBuilder lpString, int nMaxCount);
  [DllImport("user32.dll")] public static extern bool PostMessageW(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);
}
"@
$hwnd = [JarvisWinClose]::GetForegroundWindow()
if ($hwnd -eq [IntPtr]::Zero) { Write-Output "ERR:NO_WINDOW"; exit 2 }
[uint32]$winPid = 0
[void][JarvisWinClose]::GetWindowThreadProcessId($hwnd, [ref]$winPid)
if ($winPid -eq ${selfPid}) { Write-Output "ERR:SELF_WINDOW"; exit 3 }
$cls = New-Object System.Text.StringBuilder 256
[void][JarvisWinClose]::GetClassNameW($hwnd, $cls, 256)
$className = $cls.ToString()
$protected = @("Shell_TrayWnd", "Shell_SecondaryTrayWnd", "Progman", "WorkerW", "Windows.UI.Core.CoreWindow")
if ($protected -contains $className) { Write-Output "ERR:PROTECTED:$className"; exit 4 }
$title = New-Object System.Text.StringBuilder 256
[void][JarvisWinClose]::GetWindowTextW($hwnd, $title, 256)
[void][JarvisWinClose]::PostMessageW($hwnd, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero)
Write-Output ("OK:" + $title.ToString())
`;
  const res = await runPowerShell(script);
  if (res.stdout.startsWith("OK:")) {
    const winTitle = res.stdout.slice(3).trim() || "active window";
    return {
      ok: true,
      reply: `Closed **${winTitle}**.`,
      spoken: `Closed ${winTitle}.`,
    };
  }
  if (res.stdout.includes("SELF_WINDOW")) {
    return {
      ok: false,
      reply: "Skipped closing J.A.R.V.I.S. itself — focus another window first or say **minimize Jarvis**.",
      spoken: "Focus another window before asking me to close it.",
    };
  }
  return {
    ok: false,
    reply: "No closable external foreground window was detected.",
    spoken: "No active window found to close.",
  };
}

const FOLDERS = {
  downloads: "Downloads",
  documents: "Documents",
  desktop: "Desktop",
  pictures: "Pictures",
  music: "Music",
  videos: "Videos",
  home: "Home folder",
};

const APPS = {
  vscode: {
    label: "VS Code",
    rel: [
      "Programs\\Microsoft VS Code\\Code.exe",
      "Microsoft VS Code\\Code.exe",
    ],
    pathNames: ["Code.exe"],
  },
  cursor: {
    label: "Cursor",
    rel: ["Programs\\cursor\\Cursor.exe", "cursor\\Cursor.exe"],
    pathNames: ["Cursor.exe"],
  },
  terminal: {
    label: "Windows Terminal",
    rel: ["Microsoft\\WindowsApps\\wt.exe"],
    pathNames: ["wt.exe", "powershell.exe"],
  },
  powershell: {
    label: "PowerShell",
    rel: ["System32\\WindowsPowerShell\\v1.0\\powershell.exe"],
    pathNames: ["pwsh.exe", "powershell.exe"],
  },
  cmd: {
    label: "Command Prompt",
    rel: ["System32\\cmd.exe"],
    pathNames: ["cmd.exe"],
  },
  explorer: {
    label: "File Explorer",
    rel: ["explorer.exe", "System32\\explorer.exe"],
    pathNames: ["explorer.exe"],
  },
  notepad: {
    label: "Notepad",
    rel: ["System32\\notepad.exe"],
    pathNames: ["notepad.exe"],
  },
  calculator: {
    label: "Calculator",
    rel: ["System32\\calc.exe"],
    pathNames: ["calc.exe"],
  },
  paint: {
    label: "Paint",
    rel: ["System32\\mspaint.exe"],
    pathNames: ["mspaint.exe"],
  },
  snipping_tool: {
    label: "Snipping Tool",
    uri: "ms-screenclip:",
    rel: ["System32\\SnippingTool.exe"],
    pathNames: ["SnippingTool.exe"],
  },
  task_manager: {
    label: "Task Manager",
    rel: ["System32\\Taskmgr.exe"],
    pathNames: ["Taskmgr.exe"],
  },
  control_panel: {
    label: "Control Panel",
    rel: ["System32\\control.exe"],
    pathNames: ["control.exe"],
  },
  settings: {
    label: "Windows Settings",
    uri: "ms-settings:",
  },
  sound_settings: {
    label: "Sound Settings",
    uri: "ms-settings:sound",
  },
  display_settings: {
    label: "Display Settings",
    uri: "ms-settings:display",
  },
  wifi_settings: {
    label: "Wi-Fi Settings",
    uri: "ms-settings:network-wifi",
  },
  bluetooth_settings: {
    label: "Bluetooth Settings",
    uri: "ms-settings:bluetooth",
  },
  device_manager: {
    label: "Device Manager",
    openPath: "devmgmt.msc",
    rel: ["System32\\devmgmt.msc"],
  },
  chrome: {
    label: "Google Chrome",
    rel: [
      "Google\\Chrome\\Application\\chrome.exe",
    ],
    pathNames: ["chrome.exe"],
  },
  edge: {
    label: "Microsoft Edge",
    rel: [
      "Microsoft\\Edge\\Application\\msedge.exe",
    ],
    pathNames: ["msedge.exe"],
  },
  spotify_app: {
    label: "Spotify Desktop",
    rel: ["Spotify\\Spotify.exe"],
    uri: "spotify:",
  },
  discord_app: {
    label: "Discord Desktop",
    rel: ["Discord\\Update.exe"],
    args: ["--processStart", "Discord.exe"],
    uri: "discord:",
  },
  word: {
    label: "Microsoft Word",
    rel: [
      "Microsoft Office\\root\\Office16\\WINWORD.EXE",
      "Microsoft Office\\Office16\\WINWORD.EXE",
    ],
    pathNames: ["WINWORD.EXE"],
  },
  excel: {
    label: "Microsoft Excel",
    rel: [
      "Microsoft Office\\root\\Office16\\EXCEL.EXE",
      "Microsoft Office\\Office16\\EXCEL.EXE",
    ],
    pathNames: ["EXCEL.EXE"],
  },
  powerpoint: {
    label: "Microsoft PowerPoint",
    rel: [
      "Microsoft Office\\root\\Office16\\POWERPNT.EXE",
      "Microsoft Office\\Office16\\POWERPNT.EXE",
    ],
    pathNames: ["POWERPNT.EXE"],
  },
};

function listLocalControlCapabilities() {
  return {
    platform: process.platform,
    supported: process.platform === "win32",
    apps: Object.entries(APPS).map(([id, def]) => ({ id, label: def.label })),
    folders: Object.entries(FOLDERS).map(([id, label]) => ({ id, label })),
    system: [
      "volume_mute",
      "volume_up",
      "volume_down",
      "media_play_pause",
      "media_next",
      "media_prev",
      "brightness_set",
      "brightness_up",
      "brightness_down",
      "show_desktop",
      "restore_windows",
      "desktop_next",
      "desktop_prev",
      "minimize_jarvis",
      "close_active_window",
      "lock_screen",
      "sleep",
      "restart",
      "shutdown",
    ],
  };
}

async function executeAppAction(id, { shell }) {
  const def = APPS[id];
  if (!def) {
    return { ok: false, reply: `Unknown desktop app "${id}".` };
  }

  if (def.openPath) {
    const resolved = findExecutable(def.rel || []);
    if (resolved) {
      const errMsg = await shell.openPath(resolved);
      if (!errMsg) {
        return { ok: true, reply: `Opening **${def.label}**.`, spoken: `Opening ${def.label}.` };
      }
      return { ok: false, reply: `Could not open **${def.label}**: ${errMsg}` };
    }
  }

  if (def.rel || def.pathNames) {
    const exePath = findExecutable(def.rel || [], def.pathNames || []);
    if (exePath) {
      const res = await spawnDetached(exePath, def.args || []);
      if (res.ok) {
        return { ok: true, reply: `Opening **${def.label}**.`, spoken: `Opening ${def.label}.` };
      }
    }
  }

  if (def.uri) {
    try {
      await shell.openExternal(def.uri);
      return { ok: true, reply: `Opening **${def.label}**.`, spoken: `Opening ${def.label}.` };
    } catch {
      /* fall through */
    }
  }

  return {
    ok: false,
    reply: `**${def.label}** was not found in standard Windows install locations.`,
    spoken: `${def.label} is not installed in the standard location.`,
  };
}

async function confirmSensitiveAction(dialog, getMainWindow, title, message, actionLabel) {
  const parent = getMainWindow?.();
  const res = await dialog.showMessageBox(parent && !parent.isDestroyed() ? parent : undefined, {
    type: "warning",
    title,
    message,
    detail: "Confirm this Windows power command requested in J.A.R.V.I.S.",
    buttons: [actionLabel, "Cancel"],
    defaultId: 1,
    cancelId: 1,
    noLink: true,
  });
  return res.response === 0;
}

async function executeSystemAction(id, value, { dialog, getMainWindow }) {
  switch (id) {
    case "volume_mute": {
      const res = await sendVirtualKey(0xad, 1);
      return res.code === 0
        ? { ok: true, reply: "Toggled system volume **mute**.", spoken: "Volume mute toggled." }
        : { ok: false, reply: "Could not toggle system volume." };
    }
    case "volume_up": {
      const steps = typeof value === "number" ? Math.max(1, Math.min(25, Math.round(value / 2))) : 5;
      const res = await sendVirtualKey(0xaf, steps);
      return res.code === 0
        ? { ok: true, reply: `Increased system volume (+${steps * 2}%).`, spoken: "Volume up." }
        : { ok: false, reply: "Could not increase system volume." };
    }
    case "volume_down": {
      const steps = typeof value === "number" ? Math.max(1, Math.min(25, Math.round(value / 2))) : 5;
      const res = await sendVirtualKey(0xae, steps);
      return res.code === 0
        ? { ok: true, reply: `Decreased system volume (-${steps * 2}%).`, spoken: "Volume down." }
        : { ok: false, reply: "Could not decrease system volume." };
    }
    case "media_play_pause": {
      const res = await sendVirtualKey(0xb3, 1);
      return res.code === 0
        ? { ok: true, reply: "Toggled media **Play / Pause**.", spoken: "Media toggled." }
        : { ok: false, reply: "Could not send media key." };
    }
    case "media_next": {
      const res = await sendVirtualKey(0xb0, 1);
      return res.code === 0
        ? { ok: true, reply: "Skipped to **next track**.", spoken: "Next track." }
        : { ok: false, reply: "Could not skip track." };
    }
    case "media_prev": {
      const res = await sendVirtualKey(0xb1, 1);
      return res.code === 0
        ? { ok: true, reply: "Went back to **previous track**.", spoken: "Previous track." }
        : { ok: false, reply: "Could not switch track." };
    }
    case "brightness_set":
      return adjustBrightness({ targetPercent: typeof value === "number" ? value : 70 });
    case "brightness_up":
      return adjustBrightness({ deltaPercent: typeof value === "number" ? Math.abs(value) : 15 });
    case "brightness_down":
      return adjustBrightness({ deltaPercent: -(typeof value === "number" ? Math.abs(value) : 15) });
    case "show_desktop": {
      const res = await runPowerShell("(New-Object -ComObject Shell.Application).MinimizeAll()");
      return res.code === 0
        ? { ok: true, reply: "Minimized open windows to **Show Desktop**.", spoken: "Showing desktop." }
        : { ok: false, reply: "Could not minimize windows." };
    }
    case "restore_windows": {
      const res = await runPowerShell("(New-Object -ComObject Shell.Application).UndoMinimizeALL()");
      return res.code === 0
        ? { ok: true, reply: "**Restored** minimized windows.", spoken: "Restoring windows." }
        : { ok: false, reply: "Could not restore windows." };
    }
    case "desktop_next": {
      // Ctrl + Win + Right Arrow
      const res = await sendKeyChord([0xa2, 0x5b, 0x27]);
      return res.code === 0
        ? { ok: true, reply: "Switched to **next virtual desktop**.", spoken: "Next desktop." }
        : { ok: false, reply: "Could not switch virtual desktop." };
    }
    case "desktop_prev": {
      // Ctrl + Win + Left Arrow
      const res = await sendKeyChord([0xa2, 0x5b, 0x25]);
      return res.code === 0
        ? { ok: true, reply: "Switched to **previous virtual desktop**.", spoken: "Previous desktop." }
        : { ok: false, reply: "Could not switch virtual desktop." };
    }
    case "minimize_jarvis": {
      const win = getMainWindow?.();
      if (win && !win.isDestroyed()) {
        win.minimize();
        return { ok: true, reply: "Minimized J.A.R.V.I.S.", spoken: "Minimizing." };
      }
      return { ok: false, reply: "J.A.R.V.I.S. window is not open." };
    }
    case "close_active_window":
      return closeActiveWindowSafe();
    case "lock_screen": {
      const res = await spawnDetached("rundll32.exe", ["user32.dll,LockWorkStation"]);
      return res.ok
        ? { ok: true, reply: "Locking Windows session.", spoken: "Locking screen." }
        : { ok: false, reply: "Could not lock Windows session." };
    }
    case "sleep": {
      const ok = await confirmSensitiveAction(
        dialog,
        getMainWindow,
        "Sleep Windows — J.A.R.V.I.S.",
        "Put this PC to sleep?",
        "Sleep Now",
      );
      if (!ok) return { ok: false, cancelled: true, reply: "Cancelled PC sleep.", spoken: "Cancelled." };
      const res = await spawnDetached("rundll32.exe", ["powrprof.dll,SetSuspendState", "0,1,0"]);
      return res.ok
        ? { ok: true, reply: "Putting PC to sleep.", spoken: "Going to sleep." }
        : { ok: false, reply: "Could not put PC to sleep." };
    }
    case "restart": {
      const ok = await confirmSensitiveAction(
        dialog,
        getMainWindow,
        "Restart Windows — J.A.R.V.I.S.",
        "Restart this computer now?",
        "Restart Now",
      );
      if (!ok) return { ok: false, cancelled: true, reply: "Cancelled restart.", spoken: "Cancelled." };
      const res = await spawnDetached("shutdown.exe", ["/r", "/t", "0"]);
      return res.ok
        ? { ok: true, reply: "Restarting Windows now.", spoken: "Restarting." }
        : { ok: false, reply: "Could not trigger Windows restart." };
    }
    case "shutdown": {
      const ok = await confirmSensitiveAction(
        dialog,
        getMainWindow,
        "Shut Down Windows — J.A.R.V.I.S.",
        "Shut down this computer now?",
        "Shut Down Now",
      );
      if (!ok) return { ok: false, cancelled: true, reply: "Cancelled shutdown.", spoken: "Cancelled." };
      const res = await spawnDetached("shutdown.exe", ["/s", "/t", "0"]);
      return res.ok
        ? { ok: true, reply: "Shutting down Windows now.", spoken: "Shutting down." }
        : { ok: false, reply: "Could not trigger Windows shutdown." };
    }
    default:
      return { ok: false, reply: `Unsupported system action "${id}".` };
  }
}

function searchLocalFilesAndApps(query, deps, scopeFolder) {
  const cleanQuery = String(query || "").trim().toLowerCase();
  if (!cleanQuery) return [];

  const tokens = cleanQuery.split(/\s+/).filter(Boolean);
  const roots = [];
  const addRoot = (dir, label) => {
    if (dir && fs.existsSync(dir) && !roots.some((r) => r.dir === dir)) {
      roots.push({ dir, label });
    }
  };

  if (scopeFolder && FOLDERS[scopeFolder]) {
    try {
      addRoot(deps.app.getPath(scopeFolder), FOLDERS[scopeFolder]);
    } catch {
      /* ignore */
    }
  } else {
    for (const key of ["desktop", "documents", "downloads"]) {
      try {
        addRoot(deps.app.getPath(key), FOLDERS[key]);
      } catch {
        /* ignore */
      }
    }
    const home = process.env.USERPROFILE || "";
    if (home) {
      addRoot(path.join(home, "OneDrive", "Documents"), "OneDrive Documents");
      addRoot(path.join(home, "OneDrive", "Desktop"), "OneDrive Desktop");
    }
    if (process.env.APPDATA) {
      addRoot(path.join(process.env.APPDATA, "Microsoft", "Windows", "Start Menu", "Programs"), "Start Menu");
    }
    if (process.env.ProgramData) {
      addRoot(path.join(process.env.ProgramData, "Microsoft", "Windows", "Start Menu", "Programs"), "Start Menu");
    }
  }

  const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "dist-electron", ".venv", "__pycache__"]);
  const matches = [];
  const MAX_VISITED = 4000;
  let visited = 0;

  const walk = (dir, rootLabel, depth) => {
    if (depth > 3 || visited >= MAX_VISITED) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (visited >= MAX_VISITED) break;
      visited += 1;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name) && !entry.name.startsWith(".")) {
          walk(fullPath, rootLabel, depth + 1);
        }
        continue;
      }
      const lowerName = entry.name.toLowerCase();
      const baseNoExt = lowerName.replace(/\.[^.]+$/, "");
      const allMatch = tokens.every((t) => lowerName.includes(t));
      if (!allMatch) continue;

      let score = 1;
      if (baseNoExt === cleanQuery || lowerName === cleanQuery) score = 100;
      else if (baseNoExt.startsWith(cleanQuery)) score = 60;
      else if (lowerName.includes(cleanQuery)) score = 30;
      if (lowerName.endsWith(".lnk")) score -= 2;

      let mtimeMs = 0;
      try {
        mtimeMs = fs.statSync(fullPath).mtimeMs;
      } catch {
        /* ignore */
      }
      matches.push({ name: entry.name, fullPath, rootLabel, score, mtimeMs });
    }
  };

  for (const r of roots) {
    walk(r.dir, r.label, 0);
  }

  matches.sort((a, b) => (b.score !== a.score ? b.score - a.score : b.mtimeMs - a.mtimeMs));
  return matches.slice(0, 6);
}

async function executeFileSearch(id, value, deps) {
  const raw = String(value || "").trim();
  const [scopeRaw, queryRaw] = raw.includes("|") ? raw.split("|", 2) : ["", raw];
  const query = (queryRaw || "").trim();
  const scopeFolder = scopeRaw && FOLDERS[scopeRaw] ? scopeRaw : "";
  if (!query) {
    return { ok: false, reply: "Tell me which file or app name to search for." };
  }

  const hits = searchLocalFilesAndApps(query, deps, scopeFolder);
  if (hits.length === 0) {
    return {
      ok: false,
      reply: `No local files or apps matching **${query}** were found in Desktop, Documents, Downloads, or Start Menu.`,
      spoken: `I couldn't find ${query} in your local folders.`,
    };
  }

  const top = hits[0];
  if (id === "find") {
    const list = hits.map((h) => `• **${h.name}** (${h.rootLabel})`).join("\n");
    return {
      ok: true,
      reply: `Found ${hits.length} match${hits.length === 1 ? "" : "es"} for **${query}**:\n${list}`,
      spoken: `Found ${hits.length} match${hits.length === 1 ? "" : "es"} for ${query}. Top match is ${top.name}.`,
    };
  }

  const errMsg = await deps.shell.openPath(top.fullPath);
  if (errMsg) {
    return { ok: false, reply: `Found **${top.name}**, but could not open it: ${errMsg}` };
  }
  const extra =
    hits.length > 1
      ? `\nAlso found: ${hits
          .slice(1, 4)
          .map((h) => `\`${h.name}\``)
          .join(", ")}`
      : "";
  return {
    ok: true,
    reply: `Opened **${top.name}** from **${top.rootLabel}**.${extra}`,
    spoken: `Opening ${top.name.replace(/\.[^.]+$/, "")}.`,
  };
}

async function executeLocalAction(payload, deps) {
  if (!payload || typeof payload !== "object") {
    return { ok: false, reply: "Invalid local control request." };
  }
  if (process.platform !== "win32") {
    return {
      ok: false,
      reply: "Local Windows app and OS controls are only supported on Windows desktop.",
    };
  }

  const { kind, id, value } = payload;
  if (kind === "file_search") {
    return executeFileSearch(String(id || "open"), value, deps);
  }
  if (kind === "folder") {
    const label = FOLDERS[id];
    if (!label) return { ok: false, reply: `Unknown Windows folder "${String(id)}".` };
    try {
      const targetDir = deps.app.getPath(id);
      const errMsg = await deps.shell.openPath(targetDir);
      if (errMsg) return { ok: false, reply: `Could not open **${label}**: ${errMsg}` };
      return { ok: true, reply: `Opened **${label}** folder.`, spoken: `Opening ${label}.` };
    } catch {
      return { ok: false, reply: `Could not resolve **${label}** folder.` };
    }
  }

  if (kind === "app") {
    return executeAppAction(String(id || ""), deps);
  }

  if (kind === "system") {
    return executeSystemAction(String(id || ""), value, deps);
  }

  return { ok: false, reply: `Unknown control category "${String(kind)}".` };
}

module.exports = {
  APPS,
  FOLDERS,
  executeLocalAction,
  listLocalControlCapabilities,
};
