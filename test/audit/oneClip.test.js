// One clip exported on its own, in the real app.
import assert from 'node:assert/strict';
import { readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { makeVideo, realMedia } from '../support/realMedia.js';
import { startApp } from '../support/runningApp.js';
import { scratchFolder } from '../support/scratch.js';
import { click, draw, exported, openRecording, shown, tick } from '../support/steps.js';

const BUTTON = "[...document.querySelectorAll('.clip-panel button')].find((each) => each.textContent === 'Export clip')";

test('Export clip makes the selected clip alone, though it is left out of the full export', async (t) => {
  const home = await scratchFolder(t);
  const { tools } = await realMedia(home);
  const path = await makeVideo(tools, join(home, 'Boss.mp4'));
  const app = await startApp(home);
  t.after(app.stop);
  const { page } = app;
  await openRecording(page, path);
  await draw(page, [0.1, 0.1], [0.5, 0.5], 'Jump');
  await page.until(`${BUTTON}.disabled`);
  await tick(page, 'GIF', 'X');
  await page.until(`!${BUTTON}.disabled`);
  await click(page, 'New clip');
  await draw(page, [0.4, 0.4], [0.9, 0.9], 'Hit');
  await tick(page, 'GIF', 'X');
  await click(page, 'Include in Export');
  await page.until(`!${BUTTON}.disabled`);

  // For a look at the screen: a folder to put the pictures in.
  if (process.env.GIFMAKER_PICTURES) {
    for (const [width, height] of [[1000, 650], [1280, 800], [1920, 1080], [2560, 1440]]) {
      await page.size(width, height);
      await new Promise((next) => { setTimeout(next, 400); });
      await writeFile(join(process.env.GIFMAKER_PICTURES, `one-clip-${width}.png`), await page.picture());
    }
  }

  await click(page, 'Export clip');
  await exported(page, 1);
  assert.deepEqual((await shown(page)).exports, ['Hit Done']);
  assert.deepEqual(await readdir(join(home, 'Downloads', 'Boss')), ['Hit-x.gif']);
  assert.deepEqual(page.problems, []);
});
