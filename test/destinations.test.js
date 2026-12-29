import test from 'node:test';
import assert from 'node:assert/strict';
import { checkAgainst, destinations, findDestination, fitsShape, outputSize } from '../src/domain/destinations/index.js';

// id, width, MB per format, first format, sound starts on
const EXPECTED = [
  ['steam-store', 1170, { gif: 5, mp4: 5 }, 'gif', false],
  ['steam-event', 800, { gif: 5 }, 'gif', false],
  ['itch-cover', 630, { gif: 3 }, 'gif', false],
  ['itch-page', 960, { gif: 3 }, 'gif', false],
  ['x', 1280, { gif: 15, mp4: 50 }, 'gif', true],
  ['bluesky', 1280, { mp4: 20, gif: 20 }, 'mp4', true],
  ['mastodon', 1280, { mp4: 16, gif: 16 }, 'mp4', false],
  ['instagram', 1080, { mp4: 50 }, 'mp4', true],
  ['facebook', 1080, { mp4: 50, gif: 10 }, 'mp4', true],
  ['reddit', 1080, { gif: 20, mp4: 50 }, 'gif', true],
  ['anywhere', 800, { gif: 10, mp4: 10 }, 'gif', true],
];

test('every row has its numbers, formats and sound tick', () => {
  assert.deepEqual(destinations.map((row) => row.id), EXPECTED.map(([id]) => id));
  for (const [id, width, megabytes, first, sound] of EXPECTED) {
    const row = findDestination(id);
    assert.equal(row.width, width, id);
    assert.deepEqual(row.bytes, Object.fromEntries(Object.entries(megabytes).map(([f, n]) => [f, n * 1_000_000])), id);
    assert.deepEqual([...row.formats].sort(), Object.keys(megabytes).sort(), id);
    assert.equal(row.firstFormat, first, id);
    assert.equal(row.formats[0], first, id);
    assert.equal(row.soundStartsOn, sound, id);
    assert.equal(row.checked, '2026-12-29', id);
    assert.ok(row.source, id);
    assert.ok(Object.isFrozen(row) && Object.isFrozen(row.bytes), id);
  }
  assert.throws(() => findDestination('nowhere'), { key: 'destinations.unknown' });
});

test('only the Steam store counts a whole page', () => {
  assert.deepEqual(destinations.filter((row) => row.pageBytes).map((row) => [row.id, row.pageBytes]), [['steam-store', 15_000_000]]);
});

test('the output size is even, inside every limit and never larger than the crop', () => {
  const hd = { width: 1920, height: 1080 };
  assert.deepEqual(outputSize('steam-store', 'gif', hd), { width: 1170, height: 658 });
  assert.deepEqual(outputSize('x', 'gif', hd), { width: 1280, height: 720 });
  assert.deepEqual(outputSize('x', 'gif', { width: 1000, height: 1500 }), { width: 720, height: 1080 });
  assert.deepEqual(outputSize('mastodon', 'gif', { width: 1000, height: 1000 }), { width: 960, height: 960 });
  assert.deepEqual(outputSize('mastodon', 'mp4', { width: 1000, height: 1000 }), { width: 1000, height: 1000 });
  assert.deepEqual(outputSize('instagram', 'mp4', { width: 1080, height: 2400 }), { width: 864, height: 1920 });
  assert.deepEqual(outputSize('x', 'mp4', { width: 301, height: 201 }), { width: 300, height: 200 });
});

test('a chosen width lowers the row\'s and never enlarges or passes another limit', () => {
  const hd = { width: 1920, height: 1080 };
  assert.deepEqual(outputSize('x', 'gif', { width: 1048, height: 264 }, 524), { width: 524, height: 132 });
  assert.deepEqual(outputSize('x', 'gif', hd, 4000), { width: 1280, height: 720 });
  assert.deepEqual(outputSize('x', 'gif', { width: 300, height: 200 }, 600), { width: 300, height: 200 });
  assert.deepEqual(outputSize('mastodon', 'gif', { width: 1000, height: 1000 }, 980), { width: 960, height: 960 });
  assert.deepEqual(outputSize('instagram', 'mp4', { width: 1080, height: 2400 }, 1000), { width: 864, height: 1920 });
});

test('X refuses too many frames or pixels in a GIF only', () => {
  const clip = { seconds: 14, width: 800, height: 600, framesPerSecond: 25 };
  assert.deepEqual(checkAgainst('x', 'gif', clip), []);
  assert.deepEqual(checkAgainst('x', 'gif', { ...clip, seconds: 14.1 }), ['tooManyFrames']);
  assert.deepEqual(checkAgainst('x', 'gif', { ...clip, width: 1280, height: 720 }), ['tooManyPixels']);
  assert.deepEqual(checkAgainst('x', 'mp4', { ...clip, seconds: 60, width: 1920, height: 1080 }), []);
});

test('Mastodon limits one frame, Instagram the length and frame rate', () => {
  const clip = { seconds: 5, width: 1280, height: 720, framesPerSecond: 25 };
  assert.deepEqual(checkAgainst('mastodon', 'gif', clip), []);
  assert.deepEqual(checkAgainst('mastodon', 'gif', { ...clip, height: 722 }), ['tooManyPixels']);
  assert.deepEqual(checkAgainst('instagram', 'mp4', { ...clip, seconds: 3, framesPerSecond: 23 }), []);
  assert.deepEqual(checkAgainst('instagram', 'mp4', { ...clip, seconds: 2.9, framesPerSecond: 20 }), ['tooShort', 'tooSlow']);
  assert.deepEqual(checkAgainst('steam-store', 'gif', { ...clip, seconds: 12.5 }), ['tooLong']);
});

test('the shapes each site offers are those of the design table', () => {
  assert.deepEqual(Object.fromEntries(destinations.filter((row) => row.offers.length).map((row) => [row.id, row.offers])), {
    'steam-store': ['landscape'], 'steam-event': ['landscape'], 'itch-cover': ['itch-cover'], bluesky: ['landscape'],
    mastodon: ['landscape'], instagram: ['vertical'], facebook: ['portrait'],
  });
});

test('the itch.io cover is exactly 630 by 500, scaled as a whole, from a square within 1% of its shape', () => {
  const size = (width, height, chosen) => outputSize('itch-cover', 'gif', { width, height }, chosen);
  assert.deepEqual(size(1360, 1080), { width: 630, height: 500 });
  assert.deepEqual(size(630, 500), { width: 630, height: 500 });
  assert.deepEqual(size(1360, 1080, 315), { width: 314, height: 250 });
  assert.deepEqual(size(504, 400), { width: 504, height: 400 });
  assert.deepEqual(size(1920, 1080), { width: 630, height: 354 });
  for (const [width, height, broken] of [[1360, 1080, []], [636, 500, []], [638, 500, ['wrongShape']], [1920, 1080, ['wrongShape']]]) {
    const facts = { seconds: 3, width: 630, height: 500, framesPerSecond: 25, crop: { width, height } };
    assert.deepEqual(checkAgainst('itch-cover', 'gif', facts), broken, `${width} by ${height}`);
  }
  assert.equal(fitsShape('x', { width: 10, height: 1000 }), true);
});
