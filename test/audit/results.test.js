// Shapes, saved squares, real sizes and results in the real app, over two projects and a restart.
import assert from 'node:assert/strict';
import { mkdir, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { describe, makeVideo, realMedia } from '../support/realMedia.js';
import { startApp } from '../support/runningApp.js';
import { scratchFolder } from '../support/scratch.js';
import { choose, click, exported, openRecording, scrub, shown, tick } from '../support/steps.js';

// What the row of a destination says of its file, once it is made.
const sizeOf = async (page, destination) => {
  const line = `[...document.querySelectorAll('.destination')].find((row) => row.querySelector('.destination-name').textContent === '${destination}').querySelector('.size-line:not([hidden])')?.textContent`;
  await page.until(`/ of /.test(${line} ?? '')`, 30000);
  return page.run(line);
};
const chooseQuality = (page, destination, step) => page.run(`(() => {
  const list = [...document.querySelectorAll('.destination')].find((row) => row.querySelector('.destination-name').textContent === '${destination}').querySelector('select');
  list.value = '${step}';
  list.dispatchEvent(new Event('change', { bubbles: true }));
})()`);
const clipCount = (page, count) => page.until(`document.querySelectorAll('.clip-name').length === ${count}`);

test('a shape becomes a cover whose real size and file are seen first, and its square is there for the next recording', async (t) => {
  const home = await scratchFolder(t);
  const { tools } = await realMedia(home);
  await mkdir(join(home, 'in'));
  const [one, two] = await Promise.all(['Boss.mp4', 'Swamp.mp4'].map((name) => (
    makeVideo(tools, join(home, 'in', name), { seconds: 8, width: 1280, height: 720 }))));
  const first = await startApp(home);
  t.after(first.stop);
  const { page } = first;
  await openRecording(page, one);
  await scrub(page, 1);

  await click(page, 'Squares');
  await click(page, 'itch.io cover');
  await clipCount(page, 1);
  assert.equal((await shown(page)).clip, 'itch.io cover');
  await tick(page, 'GIF', 'itch.io cover');
  const automatic = await sizeOf(page, 'itch.io cover');
  assert.match(automatic, /^[\d.]+( kB)? of 3 MB, \d+ fps, quality \d+$/);
  await chooseQuality(page, 'itch.io cover', 12);
  await page.until("[...document.querySelectorAll('.size-line')].some((line) => line.textContent.endsWith('15 fps, quality 40'))", 30000);

  // The file itself, in the preview.
  await click(page, 'Play clip');
  const preview = await first.pageAt('/ui/preview/');
  await preview.until("[...document.querySelectorAll('option')].some((each) => each.textContent === 'itch.io cover, GIF' && !each.disabled)");
  await choose(preview, 'View', 'itch.io cover, GIF');
  // The last step of the ladder is half as wide.
  await preview.until("document.querySelector('img.result').naturalWidth === 314 && !document.querySelector('img.result').hidden");
  await chooseQuality(page, 'itch.io cover', '');
  await preview.until("document.querySelector('img.result').hidden && document.querySelector('select').value === 'live'");

  await click(page, 'Save square');
  await page.until("document.activeElement.closest('.shape-line')");
  await page.type('Tower Defence');
  await page.key('Enter');
  await page.until("[...document.querySelectorAll('.saved-use')].some((each) => each.textContent === 'itch.io cover')");

  await sizeOf(page, 'itch.io cover');
  await click(page, 'Export');
  await exported(page, 1);
  const folder = join(home, 'Downloads', 'Boss');
  assert.deepEqual(await readdir(folder), ['itch.io cover-itch-cover.gif']);
  const file = join(folder, 'itch.io cover-itch-cover.gif');
  const { video } = await describe(tools, file);
  assert.deepEqual([video.width, video.height], [630, 500]);
  assert.ok((await stat(file)).size <= 3e6);
  assert.deepEqual([page.problems, preview.problems], [[], []], first.log());
  first.page.quit();
  await first.closed();

  const second = await startApp(home);
  t.after(second.stop);
  await openRecording(second.page, two);
  await click(second.page, 'Squares');
  await click(second.page, 'itch.io cover');
  await clipCount(second.page, 1);
  await click(second.page, 'Squares');
  await second.page.run("document.querySelector('.saved-use').click()");
  await clipCount(second.page, 2);
  assert.equal(await second.page.run("document.querySelector('.shape-line select').value"), 'itch-cover');
  assert.equal(await second.page.run("document.querySelector('.squares-menu select').selectedOptions[0].textContent"), 'Tower Defence');
  assert.deepEqual(second.page.problems, [], second.log());
});
