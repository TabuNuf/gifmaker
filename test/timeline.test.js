import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dragBar, formatLength, share, ticks, timeAt } from '../src/ui/main/timeScale.js';

test('time and place are two readings of one scale', () => {
  assert.equal(share(5, 20), 0.25);
  assert.equal(timeAt(250, 1000, 20), 5);
  assert.deepEqual([timeAt(-5, 1000, 20), timeAt(1200, 1000, 20)], [0, 20]);
  assert.equal(formatLength(4.96), '5.0 s');
});

test('the marks leave room for their labels', () => {
  assert.deepEqual(ticks(20, 800), [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20]);
  assert.deepEqual(ticks(600, 800), [0, 60, 120, 180, 240, 300, 360, 420, 480, 540, 600]);
  assert.ok(ticks(7200, 500).length <= 8);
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
