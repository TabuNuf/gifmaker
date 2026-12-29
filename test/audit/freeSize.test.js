// The ratio and pixels of a free square, typed in the real app.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { makeVideo, realMedia } from '../support/realMedia.js';
import { startApp } from '../support/runningApp.js';
import { scratchFolder } from '../support/scratch.js';
import { choose, draw, openRecording } from '../support/steps.js';

const field = (label) => `document.querySelector('.clip-panel [aria-label="${label}"]')`;
const RATIO = field('Ratio');
const WIDTH = field('Square width in pixels');
const HEIGHT = field('Square height in pixels');
const values = `[${RATIO}, ${WIDTH}, ${HEIGHT}].map((each) => each.value).join(' ')`;

async function enter(page, target, typed) {
  await page.run(`${target}.focus(); ${target}.select()`);
  await page.type(typed);
  await page.key('Enter');
}

test('a typed ratio gives the pixels, typed pixels give the ratio, and a shape hides both', async (t) => {
  const home = await scratchFolder(t);
  const { tools } = await realMedia(home);
  const path = await makeVideo(tools, join(home, 'Boss.mp4'), { width: 1920, height: 1080 });
  const app = await startApp(home);
  t.after(app.stop);
  const { page } = app;
  await openRecording(page, path);
  await draw(page, [0.2, 0.2], [0.7, 0.6], 'Boss');

  await enter(page, WIDTH, '1280');
  await page.until(`${WIDTH}.value === '1280' && ${RATIO}.value !== ''`);
  await enter(page, RATIO, '16:10');
  await page.until(`${values} === '16:10 1280 800'`);
  await enter(page, HEIGHT, '720');
  await page.until(`${values} === '16:9 1280 720'`);
  await enter(page, RATIO, 'wide');
  await page.until(`${values} === '16:9 1280 720'`);

  // For a look at the screen: a folder to put the pictures in.
  if (process.env.GIFMAKER_PICTURES) {
    for (const [width, height] of [[1000, 650], [1920, 1080]]) {
      await page.size(width, height);
      await new Promise((next) => { setTimeout(next, 400); });
      await writeFile(join(process.env.GIFMAKER_PICTURES, `free-${width}.png`), await page.picture());
    }
  }

  await choose(page, 'Shape', 'Square 1:1');
  await page.until(`!${RATIO}.offsetParent`);
  await choose(page, 'Shape', 'Free');
  await page.until(`${RATIO}.offsetParent && ${RATIO}.value === '1:1' && ${WIDTH}.value === ${HEIGHT}.value`);
  assert.deepEqual(page.problems, []);
});
