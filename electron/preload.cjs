const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("jarvisDesktop", {
  setLiveMini: (on) => ipcRenderer.send("live-mini", !!on),
});
