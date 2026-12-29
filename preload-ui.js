// Zeepy Browser 1.0, by Zeepy
const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('pane', {
  send: (cmd, arg) => ipcRenderer.send('ui', cmd, arg),
  fileAt: (f) => webUtils.getPathForFile(f),
  suggest: (what, arg) => ipcRenderer.invoke('suggest', what, arg),
  on: (fn) => ipcRenderer.on('ui', (_e, type, data) => fn(type, data)),
});
