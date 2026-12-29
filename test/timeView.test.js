import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fitTo, follow, inView, panBy, placeBar, reveal, tooThin, whole, zoomAt, zoomLimits } from '../src/ui/main/timeView.js';

test('zooming keeps the time under the pointer in its place', () => {
  const all = whole(1860);
  const close = zoomAt(all, 10, 930, 1860);
  assert.deepEqual(close, { from: 837, span: 186 });
  assert.equal((930 - close.from) / close.span, 930 / 1860);
  const closer = zoomAt(close, 2, 850, 1860);
  assert.ok(Math.abs((850 - closer.from) / closer.span - (850 - close.from) / close.span) < 1e-9);
});

test('a view shows from 2 seconds to the whole recording, and stays in it', () => {
  assert.equal(zoomAt(whole(1860), 1e6, 100, 1860).span, 2);
  assert.deepEqual(zoomAt({ from: 100, span: 10 }, 1e-6, 105, 1860), whole(1860));
  assert.deepEqual(zoomAt(whole(1.5), 8, 1, 1.5), whole(1.5));
  assert.deepEqual(zoomAt({ from: 0, span: 10 }, 0.5, 9, 60), { from: 0, span: 20 });
  assert.deepEqual(panBy({ from: 10, span: 4 }, 3, 60), { from: 13, span: 4 });
  assert.deepEqual(panBy({ from: 10, span: 4 }, -100, 60), { from: 0, span: 4 });
  assert.deepEqual(panBy({ from: 10, span: 4 }, 100, 60), { from: 56, span: 4 });
});

test('fitting a clip leaves a quarter of its length on each side', () => {
  assert.deepEqual(fitTo(100, 108, 1860), { from: 98, span: 12 });
  assert.deepEqual(fitTo(0, 8, 1860), { from: 0, span: 12 });
  assert.deepEqual(fitTo(100, 100.5, 1860), { from: 99.25, span: 2 });
  assert.deepEqual(fitTo(2, 60, 60), whole(60));
});

test('a bar is placed by the part of it in view', () => {
  const view = { from: 10, span: 10 };
  assert.deepEqual(placeBar({ start: 12.5, end: 15 }, view), { left: 0.25, width: 0.25, cutStart: false, cutEnd: false });
  assert.deepEqual(placeBar({ start: 5, end: 15 }, view), { left: 0, width: 0.5, cutStart: true, cutEnd: false });
  assert.deepEqual(placeBar({ start: 15, end: 30 }, view), { left: 0.5, width: 0.5, cutStart: false, cutEnd: true });
  assert.deepEqual(placeBar({ start: 0, end: 30 }, view), { left: 0, width: 1, cutStart: true, cutEnd: true });
  assert.equal(placeBar({ start: 2, end: 10 }, view), null);
  assert.equal(placeBar({ start: 20, end: 25 }, view), null);
});

test('the view follows a playhead that leaves it, a tenth in from where it came', () => {
  const view = { from: 100, span: 10 };
  assert.equal(follow(view, 105, 1860), view);
  assert.equal(follow(view, 110, 1860), view);
  assert.equal(follow(view, 99.995, 1860), view);
  assert.deepEqual(follow(view, 110.5, 1860), { from: 109.5, span: 10 });
  assert.deepEqual(follow(view, 99, 1860), { from: 90, span: 10 });
  assert.deepEqual(follow(view, 1859.9, 1860), { from: 1850, span: 10 });
  assert.equal(inView(view, 120), false);
});

test('the ends of the zoom are known', () => {
  assert.deepEqual(zoomLimits(whole(60), 60), { closest: false, widest: true });
  assert.deepEqual(zoomLimits({ from: 0, span: 2 }, 60), { closest: true, widest: false });
  assert.deepEqual(zoomLimits(whole(1.5), 1.5), { closest: true, widest: true });
});

test('a new clip on a long recording is too thin until it is fitted', () => {
  const clip = { start: 930, end: 939 };
  assert.equal(tooThin(clip, whole(1860), 444), true);
  assert.equal(tooThin(clip, fitTo(clip.start, clip.end, 1860), 444), false);
  assert.equal(tooThin({ start: 0, end: 3 }, whole(20), 444), false);
});

test('a clip out of view is brought in at the same zoom', () => {
  const view = { from: 100, span: 10 };
  assert.equal(reveal(view, { start: 95, end: 101 }, 1860), view);
  assert.deepEqual(reveal(view, { start: 500, end: 504 }, 1860), { from: 497, span: 10 });
  assert.deepEqual(reveal(view, { start: 500, end: 540 }, 1860), { from: 499, span: 10 });
  assert.deepEqual(reveal(view, { start: 0, end: 4 }, 1860), { from: 0, span: 10 });
});
