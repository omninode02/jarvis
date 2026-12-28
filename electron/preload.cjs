const { contextBridge, ipcRenderer } = require("electron");

function listen(channel, cb) {
  if (typeof cb !== "function") return () => {};
  const handler = (_event, ...args) => cb(...args);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld("jarvisDesktop", {
  isDesktop: true,
  focusMain: () => ipcRenderer.send("focus-main"),
  hideToTray: () => ipcRenderer.send("hide-to-tray"),
  quitApp: () => ipcRenderer.send("quit-app"),
  openExternal: (url) => ipcRenderer.send("open-external", String(url || "")),
  openCompactApp: (url) => ipcRenderer.send("open-compact-app", String(url || "")),
  setTransparentMode: (on) => ipcRenderer.send("set-transparent-mode", !!on),
  showNotification: (title, body, opts) =>
    ipcRenderer.send("show-notification", {
      title: String(title || "J.A.R.V.I.S."),
      body: String(body || ""),
      focusWindow: Boolean(opts && opts.focusWindow),
    }),
  setVoiceShortcut: (accel) => ipcRenderer.send("set-voice-shortcut", String(accel || "")),
  setFloatingOrb: (on) => ipcRenderer.send("set-floating-orb", !!on),
  getFloatingOrb: () => ipcRenderer.invoke("get-floating-orb"),
  updateOrbState: (patch) => ipcRenderer.send("update-orb-state", patch || {}),
  setAutoLaunch: (on) => ipcRenderer.send("set-auto-launch", !!on),
  getAutoLaunch: () => ipcRenderer.invoke("get-auto-launch"),
  runLocalAction: (payload) => ipcRenderer.invoke("run-local-action", payload),
  getLocalCapabilities: () => ipcRenderer.invoke("get-local-capabilities"),
  ollamaStatus: (opts) => ipcRenderer.invoke("ollama-status", opts),
  ollamaStart: (opts) => ipcRenderer.invoke("ollama-start", opts),
  ollamaUnload: (opts) => ipcRenderer.invoke("ollama-unload", opts),
  getAppMetrics: () => ipcRenderer.invoke("get-app-metrics"),
  ollamaPullModel: (opts) => ipcRenderer.invoke("ollama-pull-model", opts),
  ollamaChatStart: (payload) => ipcRenderer.invoke("ollama-chat-start", payload),
  ollamaChatAbort: (requestId) => ipcRenderer.send("ollama-chat-abort", String(requestId || "")),
  transcribeLocal: (payload) => ipcRenderer.invoke("transcribe-local", payload),
  runBrowserPlan: (payload) => ipcRenderer.invoke("browser-run-plan", payload),
  cancelBrowserTask: () => ipcRenderer.invoke("browser-cancel"),
  confirmBrowserAction: (payload) => ipcRenderer.invoke("browser-confirm", payload),
  getBrowserStatus: () => ipcRenderer.invoke("browser-status"),
  checkForUpdates: () => ipcRenderer.invoke("updater-check"),
  installUpdate: (downloadUrl) => ipcRenderer.invoke("updater-install", downloadUrl),
  onUpdaterProgress: (cb) => listen("updater-progress", cb),
  onBrowserAutomationEvent: (cb) => listen("browser-automation-event", cb),
  onOllamaChatEvent: (cb) => listen("ollama-chat-event", cb),
  onOllamaPullProgress: (cb) => listen("ollama-pull-progress", cb),
  onAutoLaunchChange: (cb) => listen("auto-launch-changed", cb),
  onFloatingOrbChange: (cb) => listen("floating-orb-changed", cb),
  onToggleSnapTrigger: (cb) => listen("toggle-snap-trigger", cb),
  onOrbAnalyzeClipboard: (cb) => listen("orb-analyze-clipboard", cb),
  onOrbSubmitCommand: (cb) => listen("orb-submit-command", cb),
  onOpenSettings: (cb) => listen("open-settings", cb),
  onHotkeyVoice: (cb) => listen("hotkey-voice", cb),
  onSessionReset: (cb) => listen("session-reset", cb),
});
