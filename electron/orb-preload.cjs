const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("jarvisOrb", {
  openMain: () => ipcRenderer.send("orb-open-main"),
  startVoice: () => ipcRenderer.send("orb-start-voice"),
  toggleSnap: () => ipcRenderer.send("orb-toggle-snap"),
  hideOrb: () => ipcRenderer.send("orb-hide"),
  moveBy: (dx, dy) => ipcRenderer.send("orb-move-by", Number(dx) || 0, Number(dy) || 0),
  dragEnd: () => ipcRenderer.send("orb-drag-end"),
  openContextMenu: () => ipcRenderer.send("orb-context-menu"),
  onState: (cb) => {
    if (typeof cb !== "function") return () => {};
    const handler = (_e, state) => cb(state);
    ipcRenderer.on("orb-state", handler);
    return () => ipcRenderer.removeListener("orb-state", handler);
  },
});
