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

test('an MP4 played back and forth is twice as long without sound, in both ways of making it', async (t) => {
  const folder = await scratchFolder(t);
  const { tools, media } = await realMedia(folder);
  const recording = await media.probe(await makeVideo(tools, join(folder, 'game.mp4'), { seconds: 3 }));
  const job = {
    recording, crop: { x: 0, y: 0, width: 640, height: 360 }, start: 0.5, end: 2.5, format: 'mp4',
    size: { width: 320, height: 180 }, sound: true, loop: { plays: 0, direction: 'bounce' },
  };
  for (const settings of [{ mode: 'quality', framesPerSecond: 60 }, { mode: 'size', videoBitrate: 600000, framesPerSecond: 60 }]) {
    const { video, audio } = await describe(tools, (await media.encode({ ...job, settings })).file);
    assert.equal(audio, undefined);
    // 120 frames out and 119 back: the turning frame shows once.
    assert.equal(Number(video.nb_read_frames), 239);
  }
});
