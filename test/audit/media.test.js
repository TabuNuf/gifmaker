import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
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

// The repeat count of the NETSCAPE2.0 block, or null when the file has none.
const loopCount = (gif) => {
  const at = gif.indexOf('NETSCAPE2.0');
  return at < 0 ? null : gif.readUInt16LE(at + 'NETSCAPE2.0'.length + 2);
};

test('a GIF carries how often it plays, and back and forth makes it twice as long', async (t) => {
  const folder = await scratchFolder(t);
  const { tools, media } = await realMedia(folder);
  const recording = await media.probe(await makeVideo(tools, join(folder, 'game.mp4'), { seconds: 2, sound: false }));
  const job = {
    recording, crop: { x: 0, y: 0, width: 640, height: 360 }, start: 0.5, end: 1.5, format: 'gif',
    size: { width: 160, height: 90 }, settings: { framesPerSecond: 20, quality: 80 }, sound: false,
  };
  const made = async (plays, direction) => {
    const { file } = await media.encode({ ...job, loop: { plays, direction } });
    return { count: loopCount(await readFile(file)), ...(await describe(tools, file)) };
  };
  const [forever, once, thrice, turned] = [
    await made(0, 'forward'), await made(1, 'forward'), await made(3, 'forward'), await made(3, 'bounce'),
  ];
  assert.deepEqual([forever.count, once.count, thrice.count, turned.count], [0, null, 2, 2]);
  assert.ok(Math.abs(Number(forever.format.duration) - 1) < 0.06, forever.format.duration);
  assert.ok(Math.abs(Number(turned.format.duration) - 2) < 0.15, turned.format.duration);
});
