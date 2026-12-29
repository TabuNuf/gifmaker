import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pictureRect, toBox, toShare } from '../src/ui/main/pictureArea.js';

const picture = { width: 1920, height: 1080 };

test('the picture sits centred between black bars', () => {
  assert.deepEqual(pictureRect({ width: 960, height: 640 }, picture), { x: 0, y: 50, width: 960, height: 540 });
  assert.deepEqual(pictureRect({ width: 1100, height: 540 }, picture), { x: 70, y: 0, width: 960, height: 540 });
});

test('positions count from the picture, not from the bars', () => {
  const rect = pictureRect({ width: 960, height: 640 }, picture);
  assert.deepEqual(toShare({ x: 480, y: 320 }, rect), { x: 0.5, y: 0.5 });
  assert.deepEqual(toShare({ x: 0, y: 50 }, rect), { x: 0, y: 0 });
  assert.ok(toShare({ x: 0, y: 0 }, rect).y < 0);
});

test('a square covers the same part of the picture at any size', () => {
  const square = { x: 0.25, y: 0.5, width: 0.5, height: 0.25 };
  for (const box of [{ width: 700, height: 500 }, { width: 1600, height: 700 }]) {
    const rect = pictureRect(box, picture);
    const placed = toBox(square, rect);
    assert.deepEqual(toShare(placed, rect), { x: 0.25, y: 0.5 });
    assert.equal(placed.width / rect.width, 0.5);
  }
});
