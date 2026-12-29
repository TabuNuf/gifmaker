import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { describe, makeVideo, realMedia } from '../support/realMedia.js';
import { scratchFolder } from '../support/scratch.js';

test('a GIF has the asked width, length and frame rate, and cancel leaves no file', async (t) => {
  const folder = await scratchFolder(t);
  const { tools, media } = await realMedia(folder);
  const path = await makeVideo(tools, join(folder, 'game.mp4'));
  const recording = await media.probe(path);
  assert.deepEqual({ ...recording, seconds: Math.round(recording.seconds) },
    { path, width: 640, height: 360, seconds: 3, framesPerSecond: 60, hasSound: true });
  const job = {
    recording, crop: { x: 100, y: 40, width: 400, height: 300 }, start: 0.5, end: 2.5, format: 'gif',
    size: { width: 320, height: 240 }, settings: { framesPerSecond: 25, quality: 80 }, sound: false,
  };
  const { file, bytes } = await media.encode(job);
  const { video, format } = await describe(tools, file);
  assert.deepEqual([video.width, video.height, Number(video.nb_read_frames)], [320, 240, 50]);
  assert.ok(Math.abs(Number(format.duration) - 2) < 0.05, format.duration);
  assert.equal(Number(format.size), bytes);

  const control = new AbortController();
  setTimeout(() => control.abort(), 50);
  await assert.rejects(media.encode({ ...job, settings: { framesPerSecond: 25, quality: 100 } }, control.signal), { name: 'AbortError' });
  assert.equal((await readdir(join(folder, 'cache', 'results'))).length, 1);
});
