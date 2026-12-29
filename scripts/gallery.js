// Opens the component gallery in its own window: npm run gallery.
import { app, BrowserWindow } from 'electron';
import { fileURLToPath } from 'node:url';

app.whenReady().then(() => {
  const window = new BrowserWindow({ width: 1000, height: 800, title: 'GifMaker controls' });
  window.loadFile(fileURLToPath(new URL('../src/ui/gallery/index.html', import.meta.url)));
});
app.on('window-all-closed', () => app.quit());
