// Composition root: creates the modules and passes in what they need.
import { app, dialog, ipcMain, Menu, protocol, shell } from 'electron';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { setPriority } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findTools, MediaTools } from './adapters/media/index.js';
import { DownloadsOutput } from './adapters/output/index.js';
import { GamesFile, JsonStore, PanesFile } from './adapters/store/index.js';
import { ProjectLibrary } from './domain/projects/index.js';
import { SquareLibrary } from './domain/squares/index.js';
import { Workspace } from './domain/workspace/index.js';
import { Bridge } from './shell/bridge/index.js';
import { chooseFolders } from './shell/folders/index.js';
import { PRIVILEGES, RecordingProtocol, SCHEME } from './shell/recordingProtocol/index.js';
import { Windows } from './shell/windows/index.js';

// A quit waits this long for the last save, and no longer.
const SAVE_LIMIT = 2000;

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
  const media = new MediaTools({ tools: await findTools(process.env.PATH), cacheFolder: folders.cache, startProcess: spawn, setPriority });
  // Results of the last session are of no use without its clips.
  await media.clearCache();
  const output = new DownloadsOutput({ downloads: folders.downloads });
  const store = new JsonStore({ folder: folders.data });
  const library = new ProjectLibrary({ store, now: Date.now, newId: randomUUID });
  const squares = new SquareLibrary({ store: new GamesFile({ folder: folders.data }), newId: randomUUID });
  await squares.load();
  const workspace = new Workspace({ encoder: media, output, library, squares, missingTools: media.missingTools() });
  await workspace.loadProjects();
  const windows = new Windows({
    page: here('./ui/main/index.html'),
    previewPage: here('./ui/preview/index.html'),
    preload: here('./shell/preload.cjs'),
    paneStore: new PanesFile({ folder: folders.data }),
  });
  await windows.load();
  const bridge = new Bridge({
    workspace,
    windows,
    chooseFile: () => chooseFile(windows),
    showFile: (path) => shell.showItemInFolder(path),
  });
  const recordings = new RecordingProtocol({
    fileFor: (id) => workspace.recordingPath(id),
    resultFor: (id) => workspace.resultFor(id),
  });

  protocol.handle(SCHEME, (request) => recordings.answer(request));
  ipcMain.on('intent', (event, message) => {
    bridge.receive(message).catch((error) => console.error(error));
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' },
  ]));
  windows.openMain();
  app.on('activate', () => windows.openMain());
  app.on('second-instance', () => {
    windows.openMain();
    app.focus({ steal: true });
  });
  let saved = false;
  app.on('before-quit', (event) => {
    // An encode would otherwise go on after the window is gone.
    workspace.stopBackground();
    workspace.cancelExport();
    if (saved) return;
    event.preventDefault();
    // The window goes first, since it can hold a last edit. Without windows the app quits again.
    if (windows.main()) {
      windows.main().close();
      return;
    }
    const limit = new Promise((resolve) => { setTimeout(resolve, SAVE_LIMIT); });
    Promise.race([Promise.all([workspace.flush(), windows.settled()]), limit]).finally(() => {
      saved = true;
      app.quit();
    });
  });
}

// Two at once would save over each other's projects. The second shows the first and leaves.
if (app.requestSingleInstanceLock()) app.whenReady().then(start);
else app.quit();
app.on('window-all-closed', () => app.quit());
