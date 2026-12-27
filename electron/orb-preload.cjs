const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("jarvisOrb", {
  openMain: () => ipcRenderer.send("orb-open-main"),
  moveBy: (dx, dy) => ipcRenderer.send("orb-move-by", Number(dx) || 0, Number(dy) || 0),
  dragEnd: () => ipcRenderer.send("orb-drag-end"),
  openContextMenu: () => ipcRenderer.send("orb-context-menu"),
});
