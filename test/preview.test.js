import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cropBox, keptSize } from '../src/ui/preview/cropBox.js';
import { createFrames, keptRate, slotAt } from '../src/ui/preview/frames.js';
import { passAt } from '../src/ui/preview/passes.js';
import { previewSize } from '../src/shell/windows/previewSize.js';

test('the preview window opens in the shape of the clip, between 320x240 and 960x720', () => {
  const size = (width, height) => Object.values(previewSize({ width, height }));
  assert.deepEqual(size(1920, 1080), [960, 540]);
  assert.deepEqual(size(1080, 1920), [405, 720]);
  assert.deepEqual(size(640, 480), [640, 480]);
  assert.deepEqual(size(64, 64), [320, 320]);
  assert.deepEqual(size(1920, 64), [960, 240]);
  assert.deepEqual(size(64, 1080), [320, 720]);
});

test('the preview shows the same pixels a file is cut from', () => {
  const recording = { width: 1920, height: 1080 };
  assert.deepEqual(cropBox({ x: 0.25, y: 0.5, width: 0.5, height: 0.5 }, recording), { x: 480, y: 540, width: 960, height: 540 });
  assert.deepEqual(cropBox({ x: 0, y: 0, width: 1, height: 1 }, recording), { x: 0, y: 0, width: 1920, height: 1080 });
});

const order = (loop, turns) => {
  const passes = [];
  for (let at = 0; at < 20 && passAt(at, loop, turns); at += 1) passes.push(passAt(at, loop, turns));
  return passes;
};

test('plays and direction give the order of passes, and forever never ends', () => {
  assert.deepEqual(order({ plays: 1, direction: 'forward' }), ['forward']);
  assert.deepEqual(order({ plays: 3, direction: 'forward' }), ['forward', 'forward', 'forward']);
  assert.deepEqual(order({ plays: 2, direction: 'bounce' }), ['forward', 'backward', 'forward', 'backward']);
  assert.equal(order({ plays: 0, direction: 'forward' }).length, 20);
  assert.equal(passAt(1e6 + 1, { plays: 0, direction: 'bounce' }), 'backward');
});

test('a clip too long to turn back only goes forward', () => {
  assert.deepEqual(order({ plays: 2, direction: 'bounce' }, false), ['forward', 'forward']);
});

test('kept frames are at most 640 pixels on a side and 25 a second', () => {
  assert.deepEqual(keptSize({ width: 1920, height: 1080 }), { width: 640, height: 360 });
  assert.deepEqual(keptSize({ width: 600, height: 1200 }), { width: 320, height: 640 });
  assert.deepEqual(keptSize({ width: 200, height: 100 }), { width: 200, height: 100 });
  assert.equal(keptRate(60), 25);
  assert.equal(keptRate(24), 24);
  assert.equal(slotAt(15 - 0.001, 25), 374);
  assert.equal(slotAt(-0.01, 25), 0);
});

test('one frame is kept for a slot, and every dropped one is closed', async () => {
  const closed = [];
  const bitmap = (name) => ({ name, close: () => closed.push(name) });
  const frames = createFrames();
  frames.keep(0, async () => bitmap('a'));
  frames.keep(0, async () => bitmap('twice'));
  frames.keep(5, async () => bitmap('b'));
  await null;
  assert.equal(frames.near(0).name, 'a');
  assert.equal(frames.near(2).name, 'a');
  assert.equal(frames.near(3), null);
  frames.keep(6, async () => bitmap('late'));
  frames.clear();
  await null;
  assert.deepEqual(closed.sort(), ['a', 'b', 'late']);
  assert.equal(frames.near(0), null);
});
