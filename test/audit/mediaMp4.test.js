import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { describe, makeVideo, realMedia } from '../support/realMedia.js';
import { scratchFolder } from '../support/scratch.js';

test('an MP4 keeps the sound in step when asked, and two passes stay under the size', async (t) => {
  const folder = await scratchFolder(t);
  const { tools, media } = await realMedia(folder);
  const recording = await media.probe(await makeVideo(tools, join(folder, 'game.mp4'), { seconds: 6 }));
  const job = {
    recording, crop: { x: 0, y: 0, width: 640, height: 360 }, start: 1, end: 5, format: 'mp4',
    size: { width: 640, height: 360 }, settings: { mode: 'quality', framesPerSecond: 60 }, sound: true,
  };
  const loud = await describe(tools, (await media.encode(job)).file);
  assert.deepEqual([loud.video.codec_name, loud.video.pix_fmt, loud.audio.codec_name], ['h264', 'yuv420p', 'aac']);
  assert.ok(Math.abs(loud.video.duration - 4) < 0.05 && Math.abs(loud.audio.duration - loud.video.duration) < 0.05);

  const videoBitrate = 600000;
  const small = await media.encode({ ...job, sound: false, settings: { mode: 'size', videoBitrate, framesPerSecond: 60 } });
  assert.equal((await describe(tools, small.file)).audio, undefined);
  assert.ok(small.bytes < (videoBitrate * 4 / 8) * 1.1, String(small.bytes));
  assert.equal((await readdir(join(folder, 'cache', 'results'))).length, 2);
});
