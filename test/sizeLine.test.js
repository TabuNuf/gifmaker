import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ladder } from '../src/domain/fit/index.js';
import { pageLine, sizeLine, stepOptions } from '../src/ui/main/sizeLine.js';
import { ofLimit } from '../src/ui/words.js';

const destination = { id: 'steam-store', formats: ['gif', 'mp4'] };
const said = (format, result) => sizeLine({ destination: destination.id, format, result: result && { limit: 5_000_000, step: null, reason: null, bytes: null, ...result } }, { destination, ladder });

test('a size says its unit once when the limit shares it', () => {
  assert.equal(ofLimit(3_200_000, 5_000_000), '3.2 of 5 MB');
  assert.equal(ofLimit(40_000, 5_000_000), '40 kB of 5 MB');
  assert.equal(ofLimit(0, 15_000_000), '0 of 15 MB');
});

test('a file says its size, a GIF its settings too', () => {
  assert.deepEqual(said('gif', { state: 'done', bytes: 3_200_000, step: 3 }), { text: '3.2 of 5 MB, 25 fps, quality 80', warning: false });
  assert.deepEqual(said('mp4', { state: 'done', bytes: 3_200_000 }), { text: '3.2 of 5 MB', warning: false });
});

test('a file not made yet says it is being worked out, and none says nothing', () => {
  for (const state of ['waiting', 'working']) assert.equal(said('gif', { state }).text, 'Working out the size...');
  assert.equal(said('gif', null), null);
});

test('a chosen step over the limit and a file that nothing fits are warnings', () => {
  assert.deepEqual(said('gif', { state: 'doesNotFit', bytes: 6_100_000, step: 1 }), { text: '6.1 MB, over the limit of 5 MB.', warning: true });
  assert.deepEqual(said('gif', { state: 'doesNotFit', bytes: 6_100_000 }),
    { text: '6.1 MB reached, the limit is 5 MB. Shorten the clip or use MP4.', warning: true });
  assert.equal(said('mp4', { state: 'doesNotFit' }).text, 'No setting fits the limit of 5 MB. Shorten the clip.');
  assert.match(said('gif', { state: 'failed', reason: 'encoder.failed' }).text, /video tool stopped/);
});

test('the quality list holds Automatic and every step, with its width when narrowed', () => {
  const options = stepOptions(ladder);
  assert.equal(options.length, 13);
  assert.deepEqual([options[0].label, options[1].label, options[12].label],
    ['Automatic', '1: 25 fps, quality 95', '12: 15 fps, quality 40, 50% wide']);
});

test('the Steam page total counts what is not ready and warns over the limit', () => {
  const page = { bytes: 9_800_000, limit: 15_000_000, files: 3, pending: 1, over: false };
  assert.deepEqual(pageLine(page), { text: 'Page total 9.8 of 15 MB, 1 file not ready. Screenshots count too.', warning: false });
  assert.equal(pageLine({ ...page, bytes: 16_000_000, pending: 0, over: true }).text, 'Page total 16 of 15 MB. Screenshots count too.');
  assert.equal(pageLine({ ...page, over: true }).warning, true);
  assert.equal(pageLine(null), null);
});
