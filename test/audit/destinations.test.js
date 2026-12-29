// The clip panel shows the sites a clip goes to, and only those, in the real app.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { makeVideo, realMedia } from '../support/realMedia.js';
import { startApp } from '../support/runningApp.js';
import { scratchFolder } from '../support/scratch.js';
import { addDestination, click, draw, openProject, openRecording, tick } from '../support/steps.js';

const SITES = "[...document.querySelectorAll('.destination')].filter((each) => each.offsetParent).map((each) => each.querySelector('.destination-name').textContent).join()";
const LIST = "[...document.querySelectorAll('.add-destination option')].map((each) => each.textContent)";
const TICKS = "[...document.querySelectorAll('.destination-ticks input')].filter((each) => each.offsetParent).map((each) => [each.parentElement.textContent, each.checked, each.disabled])";

test('destinations are added to a clip one by one, removed, and still there in a saved project', async (t) => {
  const home = await scratchFolder(t);
  const { tools } = await realMedia(home);
  const path = await makeVideo(tools, join(home, 'Boss.mp4'));
  const first = await startApp(home);
  t.after(first.stop);
  const { page } = first;
  await openRecording(page, path);
  await draw(page, [0.1, 0.1], [0.5, 0.5], 'Jump');
  assert.equal(await page.run(SITES), '');
  const all = await page.run(LIST);
  assert.equal(all.length, 12);

  await addDestination(page, 'Steam store page');
  await page.until(`${SITES} === 'Steam store page'`);
  assert.deepEqual(await page.run(TICKS), [['GIF', true, true], ['MP4', false, false]]);
  assert.deepEqual(await page.run(LIST), all.filter((each) => each !== 'Steam store page'));
  await tick(page, 'MP4', 'Steam store page');
  await click(page, 'GIF', 'Steam store page');
  await page.until(`${TICKS}.some(([name, on, held]) => name === 'MP4' && on && held)`);

  await addDestination(page, 'X');
  await page.until(`${SITES} === 'Steam store page,X'`);

  // For a look at the screen: a folder to put the pictures in.
  if (process.env.GIFMAKER_PICTURES) {
    for (const [width, height] of [[1000, 650], [1280, 800], [1920, 1080], [2560, 1440]]) {
      await page.size(width, height);
      await page.run("document.querySelector('.add-destination').scrollIntoView({ block: 'end' })");
      await new Promise((next) => { setTimeout(next, 400); });
      await writeFile(join(process.env.GIFMAKER_PICTURES, `destinations-${width}.png`), await page.picture());
    }
  }

  await tick(page, 'MP4', 'X');
  await click(page, 'Remove', 'X');
  await page.until(`${SITES} === 'Steam store page'`);
  assert.ok((await page.run(LIST)).includes('X'));

  // Another clip has its own.
  await click(page, 'New clip');
  await draw(page, [0.55, 0.55], [0.9, 0.9], 'Hit');
  await page.until(`${SITES} === ''`);
  await addDestination(page, 'Mastodon');
  await page.until(`${SITES} === 'Mastodon'`);
  assert.deepEqual(page.problems, []);
  await first.stop();

  const second = await startApp(home);
  t.after(second.stop);
  await openProject(second.page, 'Boss');
  await second.page.run("[...document.querySelectorAll('.clip-name')].find((each) => each.textContent === 'Jump').click()");
  await second.page.until(`${SITES} === 'Steam store page'`);
  assert.deepEqual(second.page.problems, []);
});
