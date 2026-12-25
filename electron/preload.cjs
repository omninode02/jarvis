const { contextBridge, ipcRenderer } = require("electron");

function listen(channel, cb) {
  if (typeof cb !== "function") return () => {};
  const handler = (_event, ...args) => cb(...args);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld("jarvisDesktop", {
  isDesktop: true,
  setLiveMini: (on) => ipcRenderer.send("live-mini", !!on),
  setLiveEyeOverlay: (payload) => ipcRenderer.send("live-eye-overlay", payload),
  moveLiveEye: (dx, dy) => ipcRenderer.send("move-live-eye", Number(dx) || 0, Number(dy) || 0),
  focusMain: () => ipcRenderer.send("focus-main"),
  setPopout: (on) => ipcRenderer.send("popout-mode", !!on),
  hideToTray: () => ipcRenderer.send("hide-to-tray"),
  quitApp: () => ipcRenderer.send("quit-app"),
  openExternal: (url) => ipcRenderer.send("open-external", String(url || "")),
  showNotification: (title, body, opts) =>
    ipcRenderer.send("show-notification", {
      title: String(title || "J.A.R.V.I.S."),
      body: String(body || ""),
      focusWindow: Boolean(opts && opts.focusWindow),
    }),
  setVoiceShortcut: (accel) => ipcRenderer.send("set-voice-shortcut", String(accel || "")),
  setPopoutOnExit: (on) => ipcRenderer.send("set-popout-on-exit", !!on),
  setAutoLaunch: (on) => ipcRenderer.send("set-auto-launch", !!on),
  getAutoLaunch: () => ipcRenderer.invoke("get-auto-launch"),
  requestCameraPermission: (force) => ipcRenderer.invoke("request-camera-permission", !!force),
  setGestureEnabled: (on) => ipcRenderer.invoke("set-gesture-enabled", !!on),
  setGestureSpeech: (on) => ipcRenderer.send("set-gesture-speech", !!on),
  getGestureStatus: () => ipcRenderer.invoke("get-gesture-status"),
  setGesturePreview: (on) => ipcRenderer.invoke("set-gesture-preview", !!on),
  testGestureSimulator: () => ipcRenderer.invoke("test-gesture-simulator"),
  runLocalAction: (payload) => ipcRenderer.invoke("run-local-action", payload),
  getLocalCapabilities: () => ipcRenderer.invoke("get-local-capabilities"),
  ollamaStatus: (opts) => ipcRenderer.invoke("ollama-status", opts),
  ollamaStart: (opts) => ipcRenderer.invoke("ollama-start", opts),
  ollamaPullModel: (opts) => ipcRenderer.invoke("ollama-pull-model", opts),
  ollamaChatStart: (payload) => ipcRenderer.invoke("ollama-chat-start", payload),
  ollamaChatAbort: (requestId) => ipcRenderer.send("ollama-chat-abort", String(requestId || "")),
  transcribeLocal: (payload) => ipcRenderer.invoke("transcribe-local", payload),
  onOllamaChatEvent: (cb) => listen("ollama-chat-event", cb),
  onOllamaPullProgress: (cb) => listen("ollama-pull-progress", cb),
  onAutoLaunchChange: (cb) => listen("auto-launch-changed", cb),
  onHotkeyVoice: (cb) => listen("hotkey-voice", cb),
  onPopoutChange: (cb) => listen("popout-changed", cb),
  onGestureStatus: (cb) => listen("gesture-status", cb),
  onGestureEvent: (cb) => listen("gesture-event", cb),
  onGestureSpeak: (cb) => listen("gesture-speak", cb),
});
