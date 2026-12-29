// A PNG of a clip at the slider's position: the right frame from the real tools, then the button in the real app.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { describe, makeVideo, realMedia } from '../support/realMedia.js';
import { startApp } from '../support/runningApp.js';
import { scratchFolder } from '../support/scratch.js';
import { click, draw, exported, openRecording, scrub, shown } from '../support/steps.js';

const run = promisify(execFile);

// The number of the frame a picture shows. Its brightness goes up by 2 with each, on the video's scale of 219 steps.
async function frameIn(tools, file) {
  const { stdout } = await run(tools.ffmpeg, ['-v', 'error', '-i', file, '-vf', 'crop=2:2,format=rgb24', '-f', 'rawvideo', '-'], { encoding: 'buffer' });
  return Math.round((stdout[0] * 219) / 255 / 2);
}

test('the frame is the one a player shows, also where frames were skipped and after the last one', async (t) => {
  const home = await scratchFolder(t);
  const { tools, media } = await realMedia(home);
  const path = join(home, 'gaps.mp4');
  // 30 frames per second. Frames 31 to 59 are left out, and all after 100.
  await run(tools.ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', "color=black:s=320x240:r=30:d=4,format=yuv420p,geq=lum='16+2*N':cb=128:cr=128",
    '-vf', "select='not(between(n,31,59))*not(gt(n,100))'", '-fps_mode', 'vfr', '-c:v', 'libx264', '-crf', '1', '-g', '250', '-bf', '3', '-pix_fmt', 'yuv420p', path]);
  const crop = { x: 20, y: 10, width: 100, height: 60 };
  for (const [time, frame] of [[0, 0], [0.516, 15], [1.5, 30], [1.99, 30], [2.01, 60], [3.3, 99], [3.36, 100], [3.9, 100]]) {
    const { file } = await media.encode({ recording: { path }, crop, start: time, end: time, format: 'png' });
    assert.equal(await frameIn(tools, file), frame, `at ${time}`);
    const { video } = await describe(tools, file);
    assert.deepEqual([video.codec_name, video.width, video.height], ['png', 100, 60]);
  }
});

test('Export PNG saves the square at the slider, outside the clip and without a destination', async (t) => {
  const home = await scratchFolder(t);
  const { tools } = await realMedia(home);
  const path = await makeVideo(tools, join(home, 'Boss.mp4'), { seconds: 8 });
  const app = await startApp(home);
  t.after(app.stop);
  const { page } = app;
  const folder = join(home, 'Downloads', 'Boss');
  await openRecording(page, path);
  await draw(page, [0.1, 0.1], [0.5, 0.5], 'Jump');
  await scrub(page, 7);
  await click(page, 'Export PNG');
  await exported(page, 1);
  assert.deepEqual((await shown(page)).exports, ['Jump Done']);
  assert.deepEqual(await readdir(folder), ['Jump-0m07.00s.png']);
  const { video } = await describe(tools, join(folder, 'Jump-0m07.00s.png'));
  assert.ok(Math.abs(video.width - 256) <= 4 && Math.abs(video.height - 144) <= 4, `${video.width}x${video.height}`);

  // The same moment again gets a number, and nothing is asked.
  await click(page, 'Export PNG');
  for (let tries = 0; tries < 200 && (await readdir(folder)).filter((name) => name.endsWith('.png')).length < 2; tries += 1) await new Promise((next) => { setTimeout(next, 50); });
  assert.deepEqual((await readdir(folder)).filter((name) => !name.startsWith('.')).sort(), ['Jump-0m07.00s 2.png', 'Jump-0m07.00s.png']);

  // For a look at the screen: a folder to put the pictures in.
  if (process.env.GIFMAKER_PICTURES) {
    for (const [width, height] of [[1000, 650], [1280, 800], [1920, 1080], [2560, 1440]]) {
      await page.size(width, height);
      await new Promise((next) => { setTimeout(next, 400); });
      await writeFile(join(process.env.GIFMAKER_PICTURES, `still-${width}.png`), await page.picture());
    }
  }
  assert.deepEqual(page.problems, []);
});
