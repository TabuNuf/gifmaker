import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shapes } from '../src/domain/geometry/index.js';
import { destinations } from '../src/domain/destinations/index.js';
import { shapeOptions } from '../src/ui/main/shapeControl.js';
import { words } from '../src/ui/words.js';

const values = (ids) => shapeOptions(ids.map((destination) => ({ destination })), destinations).map(({ value }) => value);

test('the list is Free, then what the ticked destinations offer, then the rest', () => {
  assert.deepEqual(values([]), ['', 'landscape', 'square', 'portrait', 'vertical', 'itch-cover']);
  assert.deepEqual(values(['instagram', 'x']), ['', 'vertical', 'landscape', 'square', 'portrait', 'itch-cover']);
  assert.deepEqual(values(['facebook', 'itch-cover']), ['', 'itch-cover', 'portrait', 'landscape', 'square', 'vertical']);
});

test('every shape has its words', () => {
  for (const { id } of shapes) assert.ok(words.squares.labels[id] && words.squares.names[id], id);
  assert.deepEqual(shapes.map(({ id }) => words.squares.labels[id]),
    ['Landscape 16:9', 'Square 1:1', 'Portrait 4:5', 'Vertical 9:16', 'itch.io cover']);
});
