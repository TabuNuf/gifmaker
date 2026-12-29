// The whole app, driven as a person would: drop, draw, trim, tick, export.
import assert from 'node:assert/strict';
import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { describe, loopCount, makeVideo, realMedia } from '../support/realMedia.js';
import { startApp } from '../support/runningApp.js';
import { scratchFolder } from '../support/scratch.js';
import { choose, click, draw, exported, openRecording, rect, scrub, shown, tick } from '../support/steps.js';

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
  await tick(page, 'GIF', 'Steam store page');
  await tick(page, 'MP4', 'Mastodon');

  // The first square covers the picture, so the next one needs New clip.
  await scrub(page, 6);
  await click(page, 'New clip');
  await draw(page, [0.3, 0.1], [0.6, 0.9], 'Boss');
  await tick(page, 'MP4', 'Instagram Reel');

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

test('a clip is trimmed on a zoomed timeline, narrowed, played back and forth and exported just so', async (t) => {
  const home = await scratchFolder(t);
  const { tools } = await realMedia(home);
  const video = await makeVideo(tools, join(home, 'Long run.mp4'), { seconds: 60, width: 1280, height: 720, rate: 30 });
  const { page, stop, log } = await startApp(home);
  t.after(stop);
  await openRecording(page, video);
  await scrub(page, 40);
  await draw(page, [0.1, 0.1], [0.6, 0.6], 'Jump');

  await click(page, 'Whole');
  const whole = await rect(page, '.bar');
  await page.run("[...document.querySelectorAll('.zoom button')].find((each) => each.textContent === 'Clip').click()");
  const near = await rect(page, '.bar');
  assert.ok(near.width > 4 * whole.width, `${whole.width} to ${near.width}`);

  // Empty space under the row pulls the timeline along and leaves the playhead. A click there moves it.
  const time = "document.querySelector('.transport .time').textContent";
  const before = await page.run(time);
  const empty = near.y + near.height + 20;
  const x = near.x + near.width / 2;
  await page.drag([x, empty], [x + 40, empty], [x + 80, empty]);
  const pulled = await rect(page, '.bar');
  assert.ok(Math.abs(pulled.x - near.x - 80) < 2, `${near.x} to ${pulled.x}`);
  assert.equal(await page.run(time), before);
  await page.drag([x + 80, empty], [x + 40, empty], [x, empty]);
  assert.ok(Math.abs((await rect(page, '.bar')).x - near.x) < 2);
  // The ruler does the same with Cmd or the right button, and a click with them moves nothing.
  const ruler = await rect(page, '.ruler');
  const top = ruler.y + ruler.height / 2;
  for (const hold of [{ modifiers: 4 }, { button: 'right' }]) {
    await page.dragWith(hold, [x, top], [x - 30, top], [x - 60, top]);
    assert.ok(Math.abs((await rect(page, '.bar')).x - near.x + 60) < 2, JSON.stringify(hold));
    await page.dragWith(hold, [x - 60, top], [x - 30, top], [x, top]);
    await page.dragWith(hold, [x, top]);
    assert.ok(Math.abs((await rect(page, '.bar')).x - near.x) < 2);
    assert.equal(await page.run(time), before);
  }
  await page.drag([x, empty]);
  await page.until(`${time} !== ${JSON.stringify(before)}`);

  // 5 seconds long, so three fifths of the bar is 3 seconds.
  const grip = await rect(page, '.grip-end');
  const at = (x) => [x, grip.y + grip.height / 2];
  const from = grip.x + grip.width / 2;
  await page.drag(at(from), at(from - near.width / 5), at(from - (near.width * 2) / 5));
  await page.until("/, [23]\\.\\d+ s/.test(document.querySelector('.name-line + .dim').textContent)");

  await tick(page, 'GIF', 'Anywhere');
  await tick(page, 'MP4', 'Anywhere');
  await page.until("[...document.querySelectorAll('.width-size')].some((each) => each.offsetParent)");
  const { sizes: [full] } = await shown(page);
  await click(page, '50%', 'Anywhere');
  await page.until(`[...document.querySelectorAll('.width-size')].find((each) => each.offsetParent).textContent !== ${JSON.stringify(full)}`);
  await choose(page, 'Plays', '3 times');
  await page.until("document.querySelector('.loop select').value === '3'");
  await choose(page, 'Direction', 'Back and forth');
  await page.until("document.querySelector('.name-line + .dim').textContent.includes('plays')");

  const { sizes, times } = await shown(page);
  const [width, height] = sizes[0].match(/\d+/g).map(Number);
  assert.ok(Math.abs(width - Number(full.match(/\d+/)[0]) / 2) <= 1, `${full} to ${sizes[0]}`);
  const played = Number(times.match(/plays ([\d.]+) s/)[1]);
  assert.ok(Math.abs(played - 6) < 0.3, times);

  await click(page, 'Export');
  await exported(page, 2);
  const folder = join(home, 'Downloads', 'Long run');
  const [gif, mp4] = await Promise.all(['gif', 'mp4'].map((format) => describe(tools, join(folder, `Jump-anywhere.${format}`))));
  for (const file of [gif, mp4]) {
    assert.deepEqual([file.video.width, file.video.height], [width, height]);
    assert.ok(Math.abs(file.format.duration - played) < 0.15, `${file.format.duration} for ${played}`);
  }
  // Played once and twice more.
  assert.equal(loopCount(await readFile(join(folder, 'Jump-anywhere.gif'))), 2);
  assert.deepEqual(page.problems, [], log());
});
