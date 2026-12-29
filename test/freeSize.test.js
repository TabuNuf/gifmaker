import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toPixels, withRatio } from '../src/domain/geometry/index.js';
import { ratioText, readRatio } from '../src/ui/main/freeSize.js';

const text = (width, height) => ratioText({ width, height });

test('pixels are named by the ratio they round to', () => {
  assert.deepEqual([[1280, 800], [1920, 1080], [1366, 768], [500, 500], [864, 1080], [608, 1080], [800, 1280], [1260, 540]].map((size) => text(...size)),
    ['16:10', '16:9', '16:9', '1:1', '4:5', '9:16', '10:16', '21:9']);
});

test('pixels with no simple ratio are given in decimals, the longer side first or last', () => {
  assert.deepEqual([text(1480, 800), text(800, 1480), text(1002, 1000)], ['1.85:1', '1:1.85', '1.002:1']);
});

test('a ratio is read however it is written, or refused', () => {
  for (const typed of ['16:10', ' 16 : 10 ', '16/10', '16x10', '16×10', '1.6', '1,6', '1.6:1']) assert.equal(readRatio(typed), 1.6, typed);
  for (const typed of ['', 'wide', '16:', ':10', '0:1', '16:0', '-1', '1:2:3']) assert.equal(readRatio(typed), undefined, typed);
});

test('a typed ratio is the one shown afterwards', () => {
  const picture = { width: 1920, height: 1080 };
  for (const typed of ['16:10', '16:9', '4:3', '1:1', '4:5', '9:16', '21:9', '7:5']) {
    for (const width of [0.2, 0.37, 0.5, 1]) {
      const made = withRatio({ x: 0, y: 0, width, height: 0.5 }, readRatio(typed), picture);
      assert.equal(ratioText(toPixels(made, picture)), typed, `${typed} at ${width}`);
    }
  }
});
