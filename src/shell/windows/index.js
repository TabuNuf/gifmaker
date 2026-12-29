// Opens the windows and keeps their pages where they are.
import { BrowserWindow } from 'electron';
import { PaneSizes } from './paneSizes.js';
import { LEAST, previewSize } from './previewSize.js';

export class Windows {
  #page;
  #previewPage;
  #preload;
  #panes;
  #main = null;
  #preview = null;

  constructor({ page, previewPage, preload, paneStore }) {
    this.#panes = new PaneSizes({ store: paneStore });
    this.#page = page;
    this.#previewPage = previewPage;
    this.#preload = preload;
  }

  // Reads the sizes kept from last time.
  load() {
    return this.#panes.load();
  }

  keepPanes(sizes) {
    this.#panes.keep(sizes);
  }

  settled() {
    return this.#panes.settled();
  }

  openMain() {
    if (this.#main) return this.#main.show();
    const window = this.#open(this.#page, { width: 1280, height: 800, minWidth: 1000, minHeight: 650, title: 'GifMaker' });
    window.on('closed', () => {
      this.#main = null;
      // Alone it would keep the app running with nothing to work in.
      this.#preview?.close();
    });
    this.#main = window;
  }

  // `shape` is the clip's width and height in pixels.
  openPreview(shape) {
    if (this.#preview) return this.#preview.show();
    const window = this.#open(this.#previewPage, {
      ...previewSize(shape), minWidth: LEAST.width, minHeight: LEAST.height, useContentSize: true,
    });
    window.on('closed', () => { this.#preview = null; });
    this.#preview = window;
  }

  main() {
    return this.#main;
  }

  sendMain(sheet) {
    this.#main?.webContents.send('sheet', { ...sheet, panes: this.#panes.sizes() });
  }

  sendPreview(sheet) {
    this.#preview?.webContents.send('sheet', sheet);
  }

  #open(page, options) {
    const window = new BrowserWindow({
      ...options,
      webPreferences: { preload: this.#preload, contextIsolation: true, sandbox: true, nodeIntegration: false },
    });
    // A file dropped beside the video would otherwise replace the page.
    window.webContents.on('will-navigate', (event) => event.preventDefault());
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.loadFile(page);
    return window;
  }
}
