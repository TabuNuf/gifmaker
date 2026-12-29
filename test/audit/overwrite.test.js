// Exporting files that are already there, in the real app: cancelled, skipped and overwritten.
import assert from 'node:assert/strict';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { makeVideo, realMedia } from '../support/realMedia.js';
import { startApp } from '../support/runningApp.js';
import { scratchFolder } from '../support/scratch.js';
import { click, draw, exported, openRecording, shown, tick } from '../support/steps.js';

const QUESTION = "document.querySelector('dialog[open] p')?.textContent";

test('files already in Downloads are asked about, then left, skipped or overwritten', async (t) => {
  const home = await scratchFolder(t);
  const { tools } = await realMedia(home);
  const path = await makeVideo(tools, join(home, 'Boss.mp4'));
  const app = await startApp(home);
  t.after(app.stop);
  const { page } = app;
  const folder = join(home, 'Downloads', 'Boss');
  const jump = join(folder, 'Jump-x.gif');
  await openRecording(page, path);
  await draw(page, [0.1, 0.1], [0.5, 0.5], 'Jump');
  await tick(page, 'GIF', 'X');
  await click(page, 'Export');
  await exported(page, 1);
  await writeFile(jump, 'old');

  await click(page, 'New clip');
  await draw(page, [0.4, 0.4], [0.9, 0.9], 'Hit');
  await tick(page, 'GIF', 'X');
  await click(page, 'Export');
  await page.until(`${QUESTION} === '1 of 2 files is already in Downloads. Overwrite it, or skip it?'`);

  // For a look at the screen: a folder to put the pictures in.
  if (process.env.GIFMAKER_PICTURES) {
    for (const [width, height] of [[1000, 650], [1280, 800], [1920, 1080], [2560, 1440]]) {
      await page.size(width, height);
      await new Promise((next) => { setTimeout(next, 400); });
      await writeFile(join(process.env.GIFMAKER_PICTURES, `overwrite-${width}.png`), await page.picture());
    }
  }

  await page.key('Escape');
  await page.until("!document.querySelector('dialog')");
  assert.deepEqual([await readdir(folder), (await shown(page)).exports], [['Jump-x.gif'], ['Jump Done']]);

  await click(page, 'Export');
  await page.until(QUESTION);
  await click(page, 'Skip');
  await page.until("document.querySelector('.export-row .status-chip').textContent === 'Skipped'");
  await exported(page, 1);
  assert.deepEqual((await shown(page)).exports, ['Jump Skipped', 'Hit Done']);
  assert.equal(await readFile(jump, 'utf8'), 'old');

  await click(page, 'Export');
  await page.until(`${QUESTION} === 'Both files are already in Downloads. Overwrite them, or skip them?'`);
  await click(page, 'Overwrite');
  await exported(page, 2);
  assert.equal((await readFile(jump)).subarray(0, 3).toString(), 'GIF');
  assert.deepEqual((await readdir(folder)).sort(), ['Hit-x.gif', 'Jump-x.gif']);
  assert.deepEqual(page.problems, []);
});
