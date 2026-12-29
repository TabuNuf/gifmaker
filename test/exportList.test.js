import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canExport, canExportClip, canExportStill, formatSize, rowText, rowWhat } from '../src/ui/main/exportList.js';
import { limitText } from '../src/ui/main/destinationRow.js';
import { words } from '../src/ui/words.js';

const destinations = [{ id: 'x', formats: ['gif', 'mp4'] }, { id: 'itch-page', formats: ['gif'] }];
const row = { destination: 'x', format: 'gif', bytes: 6_200_000, limit: 5_000_000, reason: null };
const text = (changes) => rowText({ ...row, ...changes }, destinations);

test('sizes read in MB of a million bytes', () => {
  assert.deepEqual([400, 99_999, 320_000, 5_000_000, 6_230_000].map(formatSize), ['1 kB', '100 kB', '0.3 MB', '5 MB', '6.2 MB']);
});

test('every state has its words and a mark', () => {
  assert.deepEqual(['waiting', 'working', 'cancelled'].map((state) => text({ state }).label), ['Waiting', 'Working', 'Cancelled']);
  assert.deepEqual(text({ state: 'done' }), { kind: 'done', label: 'Done', detail: '6.2 MB' });
  assert.deepEqual(text({ state: 'skipped' }), { kind: 'info', label: 'Skipped', detail: 'Already in Downloads.' });
  assert.equal(text({ state: 'failed', reason: 'recording.gone' }).detail, words.reasons['recording.gone']);
  assert.equal(text({ state: 'failed', reason: 'odd' }).detail, words.reasons['export.failed']);
});

test('a file that does not fit says the size, the limit and what helps', () => {
  assert.equal(text({ state: 'doesNotFit' }).detail, '6.2 MB reached, the limit is 5 MB. Shorten the clip or use MP4.');
  assert.equal(text({ state: 'doesNotFit', destination: 'itch-page' }).detail, '6.2 MB reached, the limit is 5 MB. Shorten the clip.');
  assert.equal(text({ state: 'doesNotFit', format: 'mp4' }).detail, '6.2 MB reached, the limit is 5 MB. Shorten the clip.');
  assert.match(text({ state: 'doesNotFit', bytes: null }).detail, /^No setting fits the limit of 5 MB\./);
});

test('export needs a ticked destination on an included clip, and the tools', () => {
  const sheet = { missingTools: [], clips: [{ included: true, targets: [{}] }] };
  assert.equal(canExport(sheet), true);
  assert.equal(canExport({ ...sheet, missingTools: ['gifski'] }), false);
  assert.equal(canExport({ ...sheet, clips: [{ included: false, targets: [{}] }, { included: true, targets: [] }] }), false);
});

test('one clip is exported without its tick, but not without a destination, the tools or while another export runs', () => {
  const clip = { included: false, targets: [{}] };
  const sheet = { missingTools: [], exports: { running: false } };
  assert.equal(canExportClip(clip, sheet), true);
  assert.equal(canExportClip({ ...clip, targets: [] }, sheet), false);
  assert.equal(canExportClip(clip, { ...sheet, missingTools: ['gifski'] }), false);
  assert.equal(canExportClip(clip, { ...sheet, exports: { running: true } }), false);
});

test('one limit is named once, two by format', () => {
  assert.equal(limitText({ formats: ['gif', 'mp4'], bytes: { gif: 5_000_000, mp4: 5_000_000 } }), 'up to 5 MB');
  assert.equal(limitText({ formats: ['gif', 'mp4'], bytes: { gif: 15_000_000, mp4: 50_000_000 } }), 'GIF up to 15 MB, MP4 up to 50 MB');
});

test('a PNG is named by its time, and waits for the tools and a running export', () => {
  assert.equal(rowWhat({ destination: null, format: 'png', time: 65.5 }), 'PNG at 1:05.50');
  assert.equal(rowWhat({ destination: 'x', format: 'gif' }), 'X, GIF');
  const sheet = { missingTools: [], exports: { running: false } };
  assert.equal(canExportStill(sheet), true);
  assert.equal(canExportStill({ ...sheet, exports: { running: true } }), false);
  assert.equal(canExportStill({ ...sheet, missingTools: ['ffmpeg'] }), false);
});
