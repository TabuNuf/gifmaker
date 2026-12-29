// Measures each GIF quality step: `npm run test:performance`, on a made-up video.
// On a real recording, set LADDER_VIDEO, and LADDER_START and LADDER_SECONDS in seconds,
// LADDER_SQUARE as x,y,width,height in shares of the picture, LADDER_WIDTH in pixels.
// LADDER_KEEP names a folder to copy the GIFs to, for looking at.
import assert from 'node:assert/strict';
import { copyFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { toPixels } from '../../src/domain/geometry/index.js';
import { ladder } from '../../src/domain/fit/index.js';
import { createRecording } from '../../src/domain/recording/index.js';
import { makeVideo, realMedia } from '../support/realMedia.js';
import { scratchFolder } from '../support/scratch.js';

const { LADDER_VIDEO, LADDER_START = '0', LADDER_SECONDS = '2', LADDER_SQUARE = '0,0,1,1', LADDER_WIDTH = '1170', LADDER_KEEP } = process.env;

test('every quality step gives a smaller GIF than the one before', async (t) => {
  const folder = await scratchFolder(t);
  const { tools, media } = await realMedia(folder);
  const path = LADDER_VIDEO ?? await makeVideo(tools, join(folder, 'made.mp4'), { width: 1920, height: 1080 });
  const recording = createRecording(await media.probe(path));
  const [x, y, width, height] = LADDER_SQUARE.split(',').map(Number);
  const crop = toPixels({ x, y, width, height }, recording);
  const start = Number(LADDER_START);
  const sizes = [];
  for (const [i, { framesPerSecond, quality, widthPercent }] of ladder.entries()) {
    const wide = 2 * Math.floor((Math.min(Number(LADDER_WIDTH), crop.width) * widthPercent) / 200);
    const size = { width: wide, height: 2 * Math.round((wide * crop.height) / crop.width / 2) };
    const began = performance.now();
    const { file, bytes } = await media.encode({
      recording, crop, start, end: start + Number(LADDER_SECONDS), format: 'gif', size, settings: { framesPerSecond, quality }, sound: false,
    });
    const seconds = ((performance.now() - began) / 1000).toFixed(1);
    t.diagnostic(`step ${i + 1}: ${framesPerSecond} fps, quality ${quality}, ${size.width}x${size.height}: ${(bytes / 1e6).toFixed(2)} MB in ${seconds} s`);
    if (LADDER_KEEP) {
      await mkdir(LADDER_KEEP, { recursive: true });
      await copyFile(file, join(LADDER_KEEP, `step-${i + 1}.gif`));
    }
    sizes.push(bytes);
  }
  // The search over the steps relies on this order.
  sizes.slice(1).forEach((bytes, i) => assert.ok(bytes < sizes[i], `step ${i + 2} is not smaller than step ${i + 1}`));
});
