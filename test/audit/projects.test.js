// Projects and the preview in the real app: closed and started again as a person does it.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { makeVideo, realMedia } from '../support/realMedia.js';
import { startApp } from '../support/runningApp.js';
import { scratchFolder } from '../support/scratch.js';
import { choose, click, draw, exported, openProject, openRecording, projects, scrub, shown, tick } from '../support/steps.js';

const inDownloads = (home) => readdir(join(home, 'Downloads'), { recursive: true }).catch(() => []);
const selectClip = async (page, name) => {
  await page.run(`[...document.querySelectorAll('.clip-name')].find((each) => each.textContent === '${name}').click()`);
  await page.until(`document.querySelector('.clip-panel input').value === '${name}'`);
};

test('a project comes back after a restart, exports again, and a second one leaves it alone', async (t) => {
  const home = await scratchFolder(t);
  const { tools } = await realMedia(home);
  const video = await makeVideo(tools, join(home, 'Boss fight.mp4'), { seconds: 12, sound: false });
  const first = await startApp(home);
  t.after(first.stop);
  await openRecording(first.page, video);
  await scrub(first.page, 3);
  await draw(first.page, [0.1, 0.1], [0.7, 0.7], 'Jump');
  await tick(first.page, 'GIF', 'Anywhere');
  await click(first.page, 'Export');
  await exported(first.page, 1);
  await choose(first.page, 'Direction', 'Back and forth');
  await first.page.until("document.querySelector('.name-line + .dim').textContent.includes('plays')");
  // The last edit and the red button right after it.
  await click(first.page, '50%', 'Anywhere');
  first.page.closeWindow();
  await first.closed();

  const second = await startApp(home);
  t.after(second.stop);
  const { page } = second;
  await openProject(page, 'Boss fight');
  await selectClip(page, 'Jump');
  const before = await shown(page);
  assert.deepEqual([before.clips, before.direction, before.exports], [['Jump'], 'Back and forth', ['Jump Done']]);
  assert.match(before.times, /^0:03\.00 to 0:08\.00, 5\S* s, plays 10\S* s$/);
  assert.match(before.sizes[0], /^192×/);
  await click(page, 'Export');
  await page.until("document.querySelector('dialog[open]')");
  await click(page, 'Overwrite');
  await page.until("document.querySelector('.status-chip')?.textContent !== 'Done'");
  await exported(page, 1);
  assert.deepEqual((await inDownloads(home)).sort(), ['Boss fight', 'Boss fight/Jump-anywhere.gif']);

  await click(page, 'New project');
  await page.until("document.querySelector('.project-field').value === 'Boss fight 2'");
  const empty = await shown(page);
  assert.deepEqual([empty.clips, empty.exports], [[], []]);
  await scrub(page, 6);
  await draw(page, [0, 0], [1, 1], 'Other');
  await click(page, 'Projects');
  await page.until("document.querySelectorAll('.project-row').length === 2 && document.querySelector('.projects').offsetParent");
  assert.deepEqual(await projects(page), [['Boss fight 2', 'Boss fight.mp4', '1 clip'], ['Boss fight', 'Boss fight.mp4', '1 clip']]);
  await openProject(page, 'Boss fight');
  await selectClip(page, 'Jump');
  assert.deepEqual(await shown(page), before);
  assert.deepEqual(page.problems, [], second.log());
  page.quit();
  await second.closed();
});

test('a name still being typed when the app closes is kept', async (t) => {
  const home = await scratchFolder(t);
  const { tools } = await realMedia(home);
  const video = await makeVideo(tools, join(home, 'Run.mp4'), { sound: false });
  const type = (page, name) => page.run("(() => { const field = document.querySelector('.project-field'); field.focus(); field.select(); })()").then(() => page.type(name));
  const first = await startApp(home);
  t.after(first.stop);
  await openRecording(first.page, video);
  await type(first.page, 'By the button');
  first.page.closeWindow();
  await first.closed();
  const second = await startApp(home);
  t.after(second.stop);
  await openProject(second.page, 'By the button');
  await type(second.page, 'By the menu');
  second.page.quit();
  await second.closed();
  const third = await startApp(home);
  t.after(third.stop);
  await third.page.until("document.querySelector('.project-name')?.offsetParent");
  assert.deepEqual(await projects(third.page), [['By the menu', 'Run.mp4', '0 clips']]);
});

test('play opens the preview in the shape of the clip, and starts it again when it has finished', async (t) => {
  const home = await scratchFolder(t);
  const { tools } = await realMedia(home);
  const video = await makeVideo(tools, join(home, 'Run.mp4'), { seconds: 6, sound: false });
  const { page, pageAt, stop, closed, log } = await startApp(home);
  t.after(stop);
  await openRecording(page, video);
  await scrub(page, 4);
  await draw(page, [0, 0], [0.5, 1], 'Tall');
  await click(page, 'Play clip');
  const preview = await pageAt('/ui/preview/');
  await preview.until("document.querySelector('canvas')?.width === 320");
  assert.deepEqual(await preview.run('[innerWidth, innerHeight]'), [320, 360]);
  const pictures = new Set();
  await preview.until("!document.querySelector('video').paused");
  for (let i = 0; i < 3; i += 1) {
    pictures.add((await preview.picture()).toString('base64'));
    await preview.run('new Promise((next) => setTimeout(next, 200))');
  }
  assert.equal(pictures.size, 3);

  // Paused by hand, play starts it again too.
  await preview.key(' ', { code: 'Space' });
  await preview.until("document.querySelector('video').paused");
  await click(page, 'Play clip');
  await preview.until("!document.querySelector('video').paused", 3000);

  await choose(page, 'Plays', 'Once');
  const finished = "[...document.querySelectorAll('button')].some((each) => each.textContent === 'Play again' && each.offsetParent)";
  await preview.until(finished);
  await click(page, 'Play clip');
  await preview.until(`!(${finished}) && !document.querySelector('video').paused`, 1500);
  await preview.until(finished);
  assert.deepEqual([page.problems, preview.problems], [[], []], log());
  // The preview does not keep the app open.
  page.closeWindow();
  await closed();
});

test('quitting while an export runs closes the app and leaves nothing half made', async (t) => {
  const home = await scratchFolder(t);
  const { tools } = await realMedia(home);
  const video = await makeVideo(tools, join(home, 'Big.mp4'), { seconds: 15, width: 1920, height: 1080 });
  const first = await startApp(home);
  t.after(first.stop);
  await openRecording(first.page, video);
  await draw(first.page, [0, 0], [1, 1], 'All');
  // Long enough that the first file is still being made when the window closes.
  await scrub(first.page, 14);
  await first.page.key('o', { code: 'KeyO' });
  await first.page.until("document.querySelector('.name-line + .dim').textContent.includes('to 0:14')");
  await tick(first.page, 'MP4', 'X');
  await tick(first.page, 'GIF', 'X');
  await click(first.page, 'Export');
  const running = () => promisify(execFile)('pgrep', ['-f', home]).then(({ stdout }) => stdout.trim().split('\n'), () => []);
  const started = async () => (await readdir(join(home, 'cache', 'results')).catch(() => [])).some((name) => name.startsWith('working-'));
  const end = Date.now() + 10000;
  while (!(await started()) && Date.now() < end) await new Promise((next) => { setTimeout(next, 20); });
  assert.ok(await started(), 'no file was being made');
  first.page.closeWindow();
  await first.closed();
  assert.deepEqual((await inDownloads(home)).filter((name) => name.includes('.')), []);
  assert.deepEqual(await running(), []);

  const second = await startApp(home);
  t.after(second.stop);
  await openProject(second.page, 'Big');
  assert.deepEqual((await shown(second.page)).exports, ['All Cancelled', 'All Cancelled']);
  second.page.quit();
  await second.closed();
});
