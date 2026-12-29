import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dragBar, formatLength, share, tickStep, ticks, timeAt } from '../src/ui/main/timeScale.js';

test('time and place are two readings of one scale', () => {
  const all = { from: 0, span: 20 };
  const part = { from: 10, span: 4 };
  assert.equal(share(5, all), 0.25);
  assert.equal(timeAt(250, 1000, all), 5);
  assert.deepEqual([timeAt(-5, 1000, all), timeAt(1200, 1000, all)], [0, 20]);
  assert.deepEqual([share(11, part), share(9, part), share(16, part)], [0.25, -0.25, 1.5]);
  assert.deepEqual([timeAt(250, 1000, part), timeAt(-5, 1000, part), timeAt(1200, 1000, part)], [11, 10, 14]);
  assert.equal(formatLength(4.96), '5.0 s');
});

test('the marks leave room for their labels', () => {
  assert.deepEqual(ticks({ from: 0, span: 20 }, 800), [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20]);
  assert.deepEqual(ticks({ from: 0, span: 600 }, 800), [0, 60, 120, 180, 240, 300, 360, 420, 480, 540, 600]);
  assert.ok(ticks({ from: 0, span: 7200 }, 500).length <= 8);
});

test('a zoomed timeline marks only what it shows, down to twentieths', () => {
  assert.deepEqual(ticks({ from: 61, span: 10 }, 800), [61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71]);
  assert.deepEqual(ticks({ from: 1800.55, span: 2 }, 800).map((each) => each.toFixed(1)),
    ['1800.6', '1800.8', '1801.0', '1801.2', '1801.4', '1801.6', '1801.8', '1802.0', '1802.2', '1802.4']);
  assert.equal(tickStep(2, 800), 0.2);
  assert.equal(tickStep(2, 1600), 0.1);
  assert.equal(tickStep(2, 3000), 0.05);
});

test('a moved bar keeps its length and stays in the recording', () => {
  const clip = { start: 2, end: 6 };
  assert.deepEqual(dragBar(clip, 'move', 3, 20), { start: 5, end: 9 });
  assert.deepEqual(dragBar(clip, 'move', -10, 20), { start: 0, end: 4 });
  assert.deepEqual(dragBar(clip, 'move', 100, 20), { start: 16, end: 20 });
});

test('a dragged end stops half a second short of the other, and at the recording ends', () => {
  const clip = { start: 2, end: 6 };
  assert.deepEqual(dragBar(clip, 'start', 10, 20), { start: 5.5, end: 6 });
  assert.deepEqual(dragBar(clip, 'start', -10, 20), { start: 0, end: 6 });
  assert.deepEqual(dragBar(clip, 'end', -10, 20), { start: 2, end: 2.5 });
  assert.deepEqual(dragBar(clip, 'end', 100, 20), { start: 2, end: 20 });
});
