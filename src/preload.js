const { contextBridge, ipcRenderer } = require("electron");
// Only the bundled connect screen gets this; the main process checks the sender too.
if (location.protocol === "file:") {
  contextBridge.exposeInMainWorld("blineConsole", {
    connect: (url) => ipcRenderer.invoke("connect", url),
    start: () => ipcRenderer.invoke("start")
  });
}
