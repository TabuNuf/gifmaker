// The lines between the window's areas, dragged in the real app.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { makeVideo, realMedia } from '../support/realMedia.js';
import { startApp } from '../support/runningApp.js';
import { scratchFolder } from '../support/scratch.js';
import { click, draw, exported, openProject, openRecording, rect, tick } from '../support/steps.js';

const near = (actual, wanted, what) => assert.ok(Math.abs(actual - wanted) <= 1, `${what}: ${actual} is not ${wanted}`);

test('the lines between the areas resize them, within the window, and the sizes are back at the next start', async (t) => {
  const home = await scratchFolder(t);
  const { tools } = await realMedia(home);
  const path = await makeVideo(tools, join(home, 'Boss.mp4'), { width: 1920, height: 1080 });
  const first = await startApp(home);
  t.after(first.stop);
  const { page } = first;
  await page.size(1280, 800);
  await openRecording(page, path);
  await draw(page, [0.2, 0.2], [0.5, 0.5], 'Boss');

  const pull = async (name, dx, dy) => {
    const { x, y, width, height } = await rect(page, `.splitter-${name}`);
    const from = [x + width / 2, y + height / 2];
    await page.drag(from, [from[0] + dx / 2, from[1] + dy / 2], [from[0] + dx, from[1] + dy]);
  };
  const picture = async (name) => process.env.PICTURES && writeFile(join(process.env.PICTURES, `${name}.png`), await page.picture());
  // Nothing may be wider than the area that holds it.
  const fits = async (what) => {
    const wide = await page.run(`['.clip-panel', '.export-list', '.app'].filter((each) => {
      const element = document.querySelector(each);
      return element.scrollWidth > element.clientWidth;
    })`);
    assert.deepEqual(wide, [], what);
  };
  assert.equal(await page.run("document.querySelector('.splitter-exports').offsetParent"), null);

  const usual = (await rect(page, '.timeline-area')).height;
  await pull('side', -100, 0);
  near((await rect(page, '.side')).width, 400, 'side');
  await pull('timeline', 0, -80);
  near((await rect(page, '.timeline-area')).height, usual + 80, 'timeline');

  await tick(page, 'GIF', 'Anywhere');
  await click(page, 'Export clip');
  await exported(page, 1);
  const before = (await rect(page, '.export-list')).height;
  await pull('exports', 0, -100);
  near((await rect(page, '.export-list')).height, before + 100, 'exports');
  await fits('1280x800');
  await picture('dragged-1280');

  // Far past every end, at the smallest window.
  await page.size(1000, 622);
  await pull('side', -900, 0);
  await pull('timeline', 0, -900);
  await pull('exports', 0, -900);
  const video = await rect(page, '.video-area');
  assert.ok(video.width >= 519 && video.height >= 150, JSON.stringify(video));
  assert.ok((await rect(page, '.clip-panel')).height >= 119);
  await fits('largest at 1000');
  await picture('largest-1000');
  await pull('side', 900, 0);
  await pull('timeline', 0, 900);
  await pull('exports', 0, 900);
  await fits('smallest at 1000');
  await picture('smallest-1000');
  assert.ok((await rect(page, '.export-list')).height >= 79);
  assert.ok((await rect(page, '.timeline-area')).height >= 85);

  // A double click puts one back; the arrow keys move one, and not the video.
  await page.size(1280, 800);
  await page.run("document.querySelector('.splitter-timeline').dispatchEvent(new MouseEvent('dblclick'))");
  near((await rect(page, '.timeline-area')).height, usual, 'usual timeline');
  const time = await page.run("document.querySelector('video').currentTime");
  await page.run("document.querySelector('.splitter-side').focus()");
  const { width } = await rect(page, '.side');
  await page.key('ArrowLeft');
  near((await rect(page, '.side')).width, width + 16, 'side by key');
  assert.equal(await page.run("document.querySelector('video').currentTime"), time);
  await pull('side', -60, 0);
  const kept = (await rect(page, '.side')).width;
  assert.deepEqual(page.problems, []);
  page.quit();
  await first.closed();

  const second = await startApp(home);
  t.after(second.stop);
  await second.page.size(1280, 800);
  await openProject(second.page, 'Boss');
  near((await rect(second.page, '.side')).width, kept, 'side after a new start');
  near((await rect(second.page, '.timeline-area')).height, usual, 'timeline after a new start');
  assert.deepEqual(second.page.problems, []);
});
