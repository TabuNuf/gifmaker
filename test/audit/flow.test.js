// The whole app, driven as a person would: drop, draw, trim, tick, export.
import assert from 'node:assert/strict';
import { readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { describe, makeVideo, realMedia } from '../support/realMedia.js';
import { startApp } from '../support/runningApp.js';
import { scratchFolder } from '../support/scratch.js';

// Clicks what has these words, in the row of `within` when given.
const click = (page, words, within) => page.run(`(() => {
  const rows = ${JSON.stringify(within ?? null)} ? [...document.querySelectorAll('.destination')].filter((row) => row.querySelector('.destination-name').textContent === ${JSON.stringify(within)}) : [document];
  const found = rows.flatMap((row) => [...row.querySelectorAll('button, label')]).find((each) => each.textContent.trim() === ${JSON.stringify(words)} && each.offsetParent);
  if (!found) throw new Error('nothing says ${words}');
  found.click();
})()`);

async function draw(page, from, to, name) {
  const box = await page.run("(() => { const { x, y, width, height } = document.querySelector('.picture-box').getBoundingClientRect(); return { x, y, width, height }; })()");
  const at = ([x, y]) => [box.x + x * box.width, box.y + y * box.height];
  await page.drag(at(from), at([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]), at(to));
  await page.until("document.querySelector('.naming input') === document.activeElement");
  await page.type(name);
  await page.key('Enter');
  await page.until(`!document.querySelector('.naming') && document.querySelector('.clip-panel input').value === '${name}'`);
}

const scrub = (page, seconds) => page.run(`(async () => {
  const slider = document.querySelector('.transport input');
  slider.value = ${seconds};
  slider.dispatchEvent(new Event('input', { bubbles: true }));
  const video = document.querySelector('video');
  while (video.seeking || Math.abs(video.currentTime - ${seconds}) > 0.1) await new Promise((next) => setTimeout(next, 20));
  document.activeElement?.blur();
})()`);

test('one recording becomes a GIF and MP4s, with and without sound, inside their limits', async (t) => {
  const home = await scratchFolder(t);
  const { tools } = await realMedia(home);
  const video = await makeVideo(tools, join(home, 'Boss fight.mp4'), { seconds: 12, width: 1280, height: 720 });
  const { page, stop, log } = await startApp(home);
  t.after(stop);

  await page.until("document.querySelector('.projects')?.offsetParent");
  await writeFile(join(home, 'notes.txt'), 'x');
  await page.drop(join(home, 'notes.txt'));
  await page.until("document.querySelector('.notes').textContent.includes('not an MP4')");
  await page.drop(video);
  await page.until("document.querySelector('video')?.readyState >= 2");

  await scrub(page, 2);
  await draw(page, [0, 0], [1, 1], 'All');
  await scrub(page, 4);
  await page.key('o', { code: 'KeyO' });
  await page.until("document.querySelector('.clip-panel').textContent.includes('2.00 s') || document.querySelector('.clip-panel').textContent.includes('2.0 s')");
  await click(page, 'GIF', 'Steam store page');
  await click(page, 'MP4', 'Mastodon');

  // The first square covers the picture, so the next one needs New clip.
  await scrub(page, 6);
  await click(page, 'New clip');
  await draw(page, [0.3, 0.1], [0.6, 0.9], 'Boss');
  await click(page, 'MP4', 'Instagram Reel');

  await click(page, 'Export');
  await page.until("[...document.querySelectorAll('.status-chip')].filter((chip) => chip.textContent === 'Done').length === 3", 60000);
  const folder = join(home, 'Downloads', 'Boss fight');
  assert.deepEqual((await readdir(folder)).sort(), ['All-mastodon.mp4', 'All-steam-store.gif', 'Boss-instagram.mp4']);

  const [silent, gif, loud] = await Promise.all(['All-mastodon.mp4', 'All-steam-store.gif', 'Boss-instagram.mp4'].map((name) => describe(tools, join(folder, name))));
  assert.equal(silent.audio, undefined);
  assert.ok(loud.audio);
  assert.equal(gif.video.width, 1170);
  assert.ok(Math.abs(gif.format.duration - 2) < 0.1, gif.format.duration);
  assert.ok(Math.abs(loud.format.duration - 5) < 0.1, loud.format.duration);
  assert.ok(loud.video.height > loud.video.width);
  assert.ok((await stat(join(folder, 'All-steam-store.gif'))).size <= 5e6 * 0.95);
  assert.deepEqual(page.problems, [], log());
});
