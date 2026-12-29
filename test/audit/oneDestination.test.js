// One destination of a clip exported on its own, in the real app.
import assert from 'node:assert/strict';
import { readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { makeVideo, realMedia } from '../support/realMedia.js';
import { startApp } from '../support/runningApp.js';
import { scratchFolder } from '../support/scratch.js';
import { click, draw, exported, openRecording, shown, tick } from '../support/steps.js';

const BUTTONS = "[...document.querySelectorAll('.destination-ticks button')].filter((each) => each.offsetParent)";
const QUESTION = "document.querySelector('dialog[open] p')";

test('Export on a destination makes its files alone, and asks before it replaces them', async (t) => {
  const home = await scratchFolder(t);
  const { tools } = await realMedia(home);
  const path = await makeVideo(tools, join(home, 'Boss.mp4'));
  const app = await startApp(home);
  t.after(app.stop);
  const { page } = app;
  const folder = join(home, 'Downloads', 'Boss');
  await openRecording(page, path);
  await draw(page, [0.1, 0.1], [0.5, 0.5], 'Jump');
  assert.equal(await page.run(`${BUTTONS}.length`), 0);
  await tick(page, 'GIF', 'Steam event');
  await tick(page, 'GIF', 'X');
  await tick(page, 'MP4', 'X');
  await page.until(`${BUTTONS}.length === 2 && ${BUTTONS}.every((each) => !each.disabled)`);

  // For a look at the screen: a folder to put the pictures in.
  if (process.env.GIFMAKER_PICTURES) {
    for (const [width, height] of [[1000, 650], [1280, 800], [1920, 1080], [2560, 1440]]) {
      await page.size(width, height);
      await page.run(`${BUTTONS}.at(-1).scrollIntoView({ block: 'center' })`);
      await new Promise((next) => { setTimeout(next, 400); });
      await writeFile(join(process.env.GIFMAKER_PICTURES, `one-destination-${width}.png`), await page.picture());
    }
  }

  await click(page, 'Export', 'X');
  await exported(page, 2);
  assert.deepEqual((await shown(page)).exports, ['Jump Done', 'Jump Done']);
  assert.deepEqual((await readdir(folder)).sort(), ['Jump-x.gif', 'Jump-x.mp4']);

  // The answer is for the same destination, not for the whole clip.
  await writeFile(join(folder, 'Jump-x.gif'), 'old');
  await click(page, 'Export', 'X');
  await page.until(QUESTION);
  await click(page, 'Overwrite');
  // The list still shows the first export until the second starts, so the file itself is waited for.
  const replaced = async () => (await stat(join(folder, 'Jump-x.gif'))).size > 3;
  for (let tries = 0; tries < 200 && !(await replaced()); tries += 1) await new Promise((next) => { setTimeout(next, 50); });
  assert.ok(await replaced());
  await exported(page, 2);
  assert.deepEqual((await readdir(folder)).sort(), ['Jump-x.gif', 'Jump-x.mp4']);
  assert.deepEqual(page.problems, []);
});
