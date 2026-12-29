// Composition root: creates the modules and passes in what they need.
import { app, BrowserWindow } from 'electron';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chooseFolders } from './shell/folders/index.js';

const folders = chooseFolders(process.env, {
  data: app.getPath('userData'),
  cache: join(app.getPath('cache'), 'GifMaker'),
  downloads: app.getPath('downloads'),
});

// Electron writes its own files too, so a moved home takes them along.
if (process.env.GIFMAKER_HOME) {
  mkdirSync(folders.data, { recursive: true });
  mkdirSync(folders.cache, { recursive: true });
  app.setPath('userData', folders.data);
  app.setPath('sessionData', folders.cache);
}

function openMainWindow() {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1000,
    minHeight: 650,
    title: 'GifMaker',
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  window.loadFile(fileURLToPath(new URL('./ui/main/index.html', import.meta.url)));
}

app.whenReady().then(() => {
  openMainWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) openMainWindow();
  });
});

app.on('window-all-closed', () => app.quit());
