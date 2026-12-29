// Composition root: creates the modules and passes in what they need.
import { app, dialog, ipcMain, Menu, protocol, shell } from 'electron';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findTools, MediaTools } from './adapters/media/index.js';
import { DownloadsOutput } from './adapters/output/index.js';
import { Workspace } from './domain/workspace/index.js';
import { Bridge } from './shell/bridge/index.js';
import { chooseFolders } from './shell/folders/index.js';
import { PRIVILEGES, RecordingProtocol, SCHEME } from './shell/recordingProtocol/index.js';
import { Windows } from './shell/windows/index.js';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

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

protocol.registerSchemesAsPrivileged([PRIVILEGES]);

async function chooseFile(windows) {
  const { filePaths } = await dialog.showOpenDialog(windows.main(), {
    properties: ['openFile'],
    filters: [{ name: 'MP4', extensions: ['mp4'] }],
  });
  return filePaths[0] ?? null;
}

async function start() {
  const media = new MediaTools({ tools: await findTools(process.env.PATH), cacheFolder: folders.cache, startProcess: spawn });
  // Results of the last session are of no use without its clips.
  await media.clearCache();
  const output = new DownloadsOutput({ downloads: folders.downloads });
  const workspace = new Workspace({ encoder: media, output, missingTools: media.missingTools() });
  const windows = new Windows({
    page: here('./ui/main/index.html'),
    previewPage: here('./ui/preview/index.html'),
    preload: here('./shell/preload.cjs'),
  });
  const bridge = new Bridge({
    workspace,
    windows,
    chooseFile: () => chooseFile(windows),
    showFile: (path) => shell.showItemInFolder(path),
  });
  const recordings = new RecordingProtocol({ fileFor: (id) => workspace.recordingPath(id) });

  protocol.handle(SCHEME, (request) => recordings.answer(request));
  ipcMain.on('intent', (event, message) => {
    bridge.receive(message).catch((error) => console.error(error));
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' },
  ]));
  windows.openMain();
  app.on('activate', () => windows.openMain());
  // An encode would otherwise go on after the window is gone.
  app.on('before-quit', () => workspace.cancelExport());
}

app.whenReady().then(start);
app.on('window-all-closed', () => app.quit());
