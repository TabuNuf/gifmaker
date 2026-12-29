// Opens the windows and keeps their pages where they are.
import { BrowserWindow } from 'electron';

export class Windows {
  #page;
  #preload;
  #main = null;

  constructor({ page, preload }) {
    this.#page = page;
    this.#preload = preload;
  }

  openMain() {
    if (this.#main) return this.#main.show();
    const window = new BrowserWindow({
      width: 1280,
      height: 800,
      minWidth: 1000,
      minHeight: 650,
      title: 'GifMaker',
      webPreferences: { preload: this.#preload, contextIsolation: true, sandbox: true, nodeIntegration: false },
    });
    // A file dropped beside the video would otherwise replace the page.
    window.webContents.on('will-navigate', (event) => event.preventDefault());
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.on('closed', () => { this.#main = null; });
    window.loadFile(this.#page);
    this.#main = window;
  }

  main() {
    return this.#main;
  }

  sendMain(sheet) {
    this.#main?.webContents.send('sheet', sheet);
  }
}
