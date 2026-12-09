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
  setPopout: (on) => ipcRenderer.send("popout-mode", !!on),
  hideToTray: () => ipcRenderer.send("hide-to-tray"),
  quitApp: () => ipcRenderer.send("quit-app"),
  openExternal: (url) => ipcRenderer.send("open-external", String(url || "")),
  showNotification: (title, body) =>
    ipcRenderer.send("show-notification", { title: String(title || "J.A.R.V.I.S."), body: String(body || "") }),
  setVoiceShortcut: (accel) => ipcRenderer.send("set-voice-shortcut", String(accel || "")),
  setPopoutOnExit: (on) => ipcRenderer.send("set-popout-on-exit", !!on),
  setAutoLaunch: (on) => ipcRenderer.send("set-auto-launch", !!on),
  getAutoLaunch: () => ipcRenderer.invoke("get-auto-launch"),
  onAutoLaunchChange: (cb) => listen("auto-launch-changed", cb),
  onHotkeyVoice: (cb) => listen("hotkey-voice", cb),
  onPopoutChange: (cb) => listen("popout-changed", cb),
});
