import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cropBox } from '../src/ui/preview/cropBox.js';

test('the preview shows the same pixels a file is cut from', () => {
  const recording = { width: 1920, height: 1080 };
  assert.deepEqual(cropBox({ x: 0.25, y: 0.5, width: 0.5, height: 0.5 }, recording), { x: 480, y: 540, width: 960, height: 540 });
  assert.deepEqual(cropBox({ x: 0, y: 0, width: 1, height: 1 }, recording), { x: 0, y: 0, width: 1920, height: 1080 });
});
