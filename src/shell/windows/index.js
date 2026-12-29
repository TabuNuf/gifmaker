// Opens the windows and keeps their pages where they are.
import { BrowserWindow } from 'electron';

export class Windows {
  #page;
  #previewPage;
  #preload;
  #main = null;
  #preview = null;

  constructor({ page, previewPage, preload }) {
    this.#page = page;
    this.#previewPage = previewPage;
    this.#preload = preload;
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

  openPreview() {
    if (this.#preview) return this.#preview.show();
    const window = this.#open(this.#previewPage, { width: 640, height: 360, minWidth: 320, minHeight: 240, useContentSize: true });
    window.on('closed', () => { this.#preview = null; });
    this.#preview = window;
  }

  main() {
    return this.#main;
  }

  sendMain(sheet) {
    this.#main?.webContents.send('sheet', sheet);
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
