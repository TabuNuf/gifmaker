// Draws scripts/GifMaker.icns from icon.svg: `npx electron scripts/icon.js`, after the drawing changes.
import { app, BrowserWindow } from 'electron';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = (name) => fileURLToPath(new URL(name, import.meta.url));
const SIZES = [16, 32, 128, 256, 512];

async function draw() {
  const window = new BrowserWindow({ width: 1024, height: 1024, show: false, webPreferences: { offscreen: true } });
  await window.loadURL('data:text/html,<body></body>');
  const svg = `data:image/svg+xml;base64,${readFileSync(here('icon.svg')).toString('base64')}`;
  const png = await window.webContents.executeJavaScript(`(async () => {
    const image = new Image();
    image.src = ${JSON.stringify(svg)};
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: 1024, height: 1024 });
    canvas.getContext('2d').drawImage(image, 0, 0, 1024, 1024);
    return canvas.toDataURL('image/png').split(',')[1];
  })()`);
  const folder = mkdtempSync(join(tmpdir(), 'gifmaker-icon-'));
  try {
    const whole = join(folder, 'whole.png');
    const set = join(folder, 'GifMaker.iconset');
    writeFileSync(whole, Buffer.from(png, 'base64'));
    mkdirSync(set);
    for (const size of SIZES) {
      for (const [scale, suffix] of [[1, ''], [2, '@2x']]) {
        const side = String(size * scale);
        execFileSync('sips', ['-z', side, side, whole, '--out', join(set, `icon_${size}x${size}${suffix}.png`)], { stdio: 'ignore' });
      }
    }
    execFileSync('iconutil', ['-c', 'icns', set, '-o', here('GifMaker.icns')]);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

app.whenReady().then(draw).then(() => app.exit(0), (error) => {
  console.error(error);
  app.exit(1);
});
