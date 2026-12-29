// All a page gets of the app: send an intent, listen for sheets.
const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('gifmaker', {
  // A path comes only from a file the user dropped; one the page made up is taken out.
  send(intent, droppedFile) {
    const { path, ...rest } = intent;
    ipcRenderer.send('intent', droppedFile ? { ...rest, path: webUtils.getPathForFile(droppedFile) } : rest);
  },
  listen(listener) {
    ipcRenderer.on('sheet', (event, sheet) => listener(sheet));
  },
});
