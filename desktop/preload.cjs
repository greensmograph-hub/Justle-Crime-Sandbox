// Exposes a narrow, crash-safe file storage bridge for Justle World saves.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('justleSaves', {
  get: (key) => ipcRenderer.sendSync('justle-save:get', String(key)),
  set: (key, value) => ipcRenderer.sendSync('justle-save:set', String(key), String(value)),
  remove: (key) => ipcRenderer.sendSync('justle-save:remove', String(key)),
});
