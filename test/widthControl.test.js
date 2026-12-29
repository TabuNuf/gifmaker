import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readWidth, shareInUse, sizeText, widthFor } from '../src/ui/main/widthControl.js';
import { ClipList } from '../src/domain/clips/index.js';

test('shares are even, at least 64, and Full is no width', () => {
  assert.deepEqual([75, 50, 25, 100].map((percent) => widthFor(1170, percent)), [878, 586, 292, null]);
  assert.equal(widthFor(200, 25), 64);
});

test('what a share asks for is what the clip list keeps', () => {
  const list = new ClipList({ width: 1920, height: 1080, seconds: 20, hasSound: true });
  const { id } = list.add('a', { x: 0, y: 0, width: 1, height: 1 }, 0);
  list.setTargets(id, [{ destination: 'steam-store', format: 'gif' }]);
  for (const percent of [75, 50, 25]) {
    const { width } = list.setWidth(id, 'steam-store', widthFor(1170, percent)).targets[0];
    assert.equal(width, widthFor(1170, percent));
    assert.equal(shareInUse(width, 1170), percent);
  }
});

test('a typed width is a number, empty for full, or refused', () => {
  assert.deepEqual(['524', ' 524 ', '523,5', '', '  '].map(readWidth), [524, 524, 523.5, null, null]);
  for (const text of ['wide', '-3', '524px', '1e3']) assert.equal(readWidth(text), undefined, text);
});

test('only the share in use is marked', () => {
  assert.deepEqual([null, 480, 500].map((width) => shareInUse(width, 960)), [100, 50, null]);
});

test('formats that differ are named', () => {
  const at = (format, width, height) => ({ format, size: { width, height } });
  assert.equal(sizeText([at('gif', 524, 132), at('mp4', 524, 132)]), '524×132 px');
  assert.equal(sizeText([at('mp4', 1000, 1000), at('gif', 960, 960)]), 'MP4 1000×1000 px, GIF 960×960 px');
});
