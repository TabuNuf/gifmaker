import test from 'node:test';
import assert from 'node:assert/strict';
import { ClipList, QUALITY_STEPS, playedSeconds, tooLongToBounce } from '../src/domain/clips/index.js';

const recording = { path: '/r/boss.mp4', width: 1920, height: 1080, seconds: 20, framesPerSecond: 60, hasSound: true };
const square = { x: 0.1, y: 0.1, width: 0.5, height: 0.5 };
const times = ({ start, end }) => [start, end];

function listWithOne(facts = recording) {
  const list = new ClipList(facts);
  return [list, list.add('boss', square, 2).id];
}

test('a new clip lasts 5 seconds or to the end', () => {
  const list = new ClipList(recording);
  assert.deepEqual(times(list.add('a', square, 2)), [2, 7]);
  assert.deepEqual(times(list.add('b', square, 18)), [18, 20]);
  assert.deepEqual(times(list.add('c', square, 30)), [19.5, 20]);
  assert.deepEqual(times(list.add('d', square, -3)), [0, 5]);
  assert.deepEqual(list.clips().map((clip) => clip.name), ['a', 'b', 'c', 'd']);
  assert.equal(new Set(list.clips().map((clip) => clip.id)).size, 4);
  assert.ok(list.clips()[0].included);
});

test('rename, move and include', () => {
  const [list, id] = listWithOne();
  assert.equal(list.rename(id, 'end').name, 'end');
  assert.deepEqual(times(list.move(id, 10)), [10, 15]);
  assert.deepEqual(times(list.move(id, 99)), [15, 20]);
  assert.deepEqual(times(list.move(id, -1)), [0, 5]);
  assert.equal(list.include(id, false).included, false);
});

test('trim keeps at least half a second inside the recording', () => {
  const [list, id] = listWithOne();
  assert.deepEqual(times(list.trim(id, 9, 8)), [9, 9.5]);
  assert.deepEqual(times(list.trim(id, -5, 40)), [0, 20]);
  assert.deepEqual(times(list.trim(id, 25, 20)), [19.5, 20]);
  list.trim(id, 2, 7);
  assert.deepEqual(times(list.trim(id, 8, 7)), [6.5, 7]);
  assert.deepEqual(times(list.trim(id, 6.5, 1)), [6.5, 7]);
  assert.throws(() => list.trim(id, NaN, 3), { key: 'clips.time' });
});

test('reshape keeps the square inside the picture', () => {
  const [list, id] = listWithOne();
  const reshaped = list.reshape(id, { x: 0.9, y: -1, width: 0.5, height: 0.001 });
  assert.deepEqual(reshaped.square, { x: 0.5, y: 0, width: 0.5, height: 64 / 1080 });
});

test('duplicate copies everything under a new id, remove deletes', () => {
  const [list, id] = listWithOne();
  list.setTargets(id, [{ destination: 'x', format: 'gif' }]);
  const second = list.duplicate(id);
  assert.notEqual(second.id, id);
  assert.deepEqual({ ...second, id }, list.clips()[0]);
  list.remove(id);
  assert.deepEqual(list.clips().map((clip) => clip.id), [second.id]);
});

test('targets take formats and sound ticks from the row', () => {
  const [list, id] = listWithOne();
  const { targets } = list.setTargets(id, [
    { destination: 'mastodon', format: 'mp4' },
    { destination: 'x', format: 'gif', sound: true },
    { destination: 'x', format: 'mp4' },
    { destination: 'x', format: 'mp4', sound: false },
  ]);
  assert.deepEqual(targets, [
    { destination: 'x', format: 'gif', sound: false, width: null, quality: null },
    { destination: 'x', format: 'mp4', sound: false, width: null, quality: null },
    { destination: 'mastodon', format: 'mp4', sound: false, width: null, quality: null },
  ]);
  assert.equal(list.setTargets(id, [{ destination: 'x', format: 'mp4' }]).targets[0].sound, true);
  assert.throws(() => list.setTargets(id, [{ destination: 'instagram', format: 'gif' }]), { key: 'clips.format' });
  const [silent, other] = listWithOne({ ...recording, hasSound: false });
  assert.equal(silent.setTargets(other, [{ destination: 'x', format: 'mp4', sound: true }]).targets[0].sound, false);
});

test('a width is even, at least 64, shared by a destination and dropped at the full size', () => {
  const [list, id] = listWithOne();
  const widths = () => list.clips()[0].targets.map(({ width }) => width);
  list.setTargets(id, [{ destination: 'x', format: 'gif' }, { destination: 'anywhere', format: 'gif' }]);
  const set = (width) => { list.setWidth(id, 'x', width); return widths()[0]; };
  assert.deepEqual([set(523.4), set(525), set(10), set(960), set(2000), set(300), set(null)], [524, 526, 64, null, null, 300, null]);
  set(524);
  assert.deepEqual(widths(), [524, null]);
  list.setTargets(id, [...list.clips()[0].targets, { destination: 'x', format: 'mp4' }]);
  assert.deepEqual(widths(), [524, 524, null]);
  list.setWidth(id, 'x', 300);
  assert.deepEqual(widths(), [300, 300, null]);
  const second = list.duplicate(id);
  list.setWidth(second.id, 'x', 100);
  assert.deepEqual(widths(), [300, 300, null]);
  assert.throws(() => list.setWidth(id, 'x', NaN), { key: 'clips.width' });
});

test('a quality is a step chosen for a GIF, kept through other ticks, copies and saving', () => {
  const [list, id] = listWithOne();
  const qualities = (clip = list.clips()[0]) => clip.targets.map(({ quality }) => quality);
  list.setTargets(id, [{ destination: 'x', format: 'gif' }, { destination: 'x', format: 'mp4' }, { destination: 'anywhere', format: 'gif' }]);
  assert.deepEqual(qualities(list.setQuality(id, 'x', 3)), [3, null, null]);
  list.setTargets(id, [...list.clips()[0].targets, { destination: 'mastodon', format: 'gif' }]);
  assert.deepEqual(qualities(), [3, null, null, null]);
  assert.deepEqual(qualities(list.duplicate(id)), [3, null, null, null]);
  const again = new ClipList(recording);
  again.restore(JSON.parse(JSON.stringify(list.clips())));
  assert.deepEqual(qualities(again.clips()[0]), [3, null, null, null]);
  assert.equal(list.setQuality(id, 'x', QUALITY_STEPS).targets[0].quality, 12);
  assert.equal(list.setQuality(id, 'x', null).targets[0].quality, null);
  for (const quality of [0, 13, 1.5, '3', undefined]) {
    assert.throws(() => list.setQuality(id, 'x', quality), { key: 'clips.quality' }, String(quality));
  }
});

test('a bad saved quality, and any on an MP4, is Automatic', () => {
  const [list, id] = listWithOne();
  const [good] = list.clips();
  const again = new ClipList(recording);
  again.restore([{ ...good, targets: [{ destination: 'x', format: 'gif', quality: 99 },
    { destination: 'x', format: 'mp4', quality: 3 }, { destination: 'anywhere', format: 'gif', quality: 'best' }] }]);
  assert.deepEqual(again.clips()[0].targets.map(({ quality }) => quality), [null, null, null]);
});

test('a loop starts at forever and forward, takes only its own values and is copied', () => {
  const [list, id] = listWithOne();
  assert.deepEqual(list.clips()[0].loop, { plays: 0, direction: 'forward' });
  const set = list.setLoop(id, { plays: 3, direction: 'bounce' });
  assert.deepEqual(set.loop, { plays: 3, direction: 'bounce' });
  assert.equal(playedSeconds(set), 10);
  assert.equal(playedSeconds({ ...set, loop: { plays: 0, direction: 'forward' } }), 5);
  assert.deepEqual([15, 15.1].map((end) => tooLongToBounce({ ...set, start: 0, end })), [false, true]);
  for (const loop of [{ plays: 4, direction: 'bounce' }, { plays: 1, direction: 'back' }, {}]) {
    assert.throws(() => list.setLoop(id, loop), { key: 'clips.loop' });
  }
  const second = list.duplicate(id);
  list.setLoop(second.id, { plays: 1, direction: 'forward' });
  set.loop.plays = 5;
  assert.deepEqual(list.clips()[0].loop, { plays: 3, direction: 'bounce' });
});

test('unknown ids are refused and callers cannot change the list', () => {
  const [list, id] = listWithOne();
  for (const command of ['rename', 'move', 'trim', 'reshape', 'duplicate', 'remove', 'setTargets', 'setWidth', 'setQuality', 'setLoop', 'include']) {
    assert.throws(() => list[command]('nothing', 1, 2), { name: 'RangeError', key: 'clips.unknown' }, command);
  }
  const clip = list.clips()[0];
  clip.loop.plays = 1;
  assert.equal(list.clips()[0].loop.plays, 0);
  clip.square.x = 0.9;
  clip.targets.push({});
  clip.name = 'changed';
  assert.deepEqual([list.clips()[0].square.x, list.clips()[0].targets, list.clips()[0].name], [0.1, [], 'boss']);
  assert.equal(list.clips()[0].id, id);
});

test('saved clips come back as they were, and numbering goes on after the highest id', () => {
  const [list, id] = listWithOne();
  list.setTargets(id, [{ destination: 'x', format: 'gif' }, { destination: 'x', format: 'mp4', sound: false }]);
  list.setWidth(id, 'x', 524);
  list.setLoop(id, { plays: 3, direction: 'bounce' });
  list.include(id, false);
  list.add('second', square, 9);
  list.remove(id);
  list.duplicate('clip-2');
  const saved = JSON.parse(JSON.stringify(list.clips()));
  const again = new ClipList(recording);
  again.restore(saved);
  assert.deepEqual(again.clips(), list.clips());
  assert.equal(again.add('next', square, 0).id, 'clip-4');
});

test('a broken saved clip is left out alone, and a broken target or loop leaves its clip', () => {
  const [list, id] = listWithOne();
  const [good] = list.clips();
  const bad = [null, 7, { ...good, id: 'x' }, { ...good, id: 'clip-9', name: '' }, { ...good, id: 'clip-3', square: {} },
    { ...good, id: 'clip-4', start: 'soon' }, { ...good }];
  const odd = { ...good, id: 'clip-5', end: 99, loop: { plays: 4 }, included: 'yes', targets: [null,
    { destination: 'gone', format: 'gif' }, { destination: 'instagram', format: 'gif' },
    { destination: 'x', format: 'gif', width: 'wide' }] };
  const again = new ClipList(recording);
  again.restore([good, ...bad, odd]);
  assert.deepEqual(again.clips().map((clip) => clip.id), [id, 'clip-5']);
  const [, kept] = again.clips();
  assert.deepEqual([kept.end, kept.loop, kept.included], [20, { plays: 0, direction: 'forward' }, true]);
  assert.deepEqual(kept.targets, [{ destination: 'x', format: 'gif', sound: false, width: null, quality: null }]);
  assert.equal(again.add('next', square, 0).id, 'clip-10');
});

const pixelRatio = ({ square }) => (square.width * recording.width) / (square.height * recording.height);

test('a clip locks to a shape and stays locked through reshape, duplicate and restore', () => {
  const [list, id] = listWithOne();
  assert.equal(list.clips()[0].shape, null);
  const locked = list.setShape(id, 'vertical');
  assert.equal(locked.shape, 'vertical');
  assert.ok(Math.abs(pixelRatio(locked) - 9 / 16) < 1e-9);
  const areaOf = (clip) => clip.square.width * clip.square.height;
  // Trying shapes one after another never wears the square down.
  for (const shape of ['landscape', 'itch-cover', 'vertical', 'square']) list.setShape(id, shape);
  assert.ok(Math.abs(areaOf(list.setShape(id, 'vertical')) - areaOf(locked)) < 1e-9);
  assert.ok(Math.abs(pixelRatio(list.reshape(id, { x: 0.9, y: 0.9, width: 0.5, height: 0.5 })) - 9 / 16) < 1e-9);
  const moved = list.clips()[0].square;
  assert.ok(moved.x + moved.width <= 1 + 1e-9 && moved.y + moved.height <= 1 + 1e-9);
  assert.equal(list.duplicate(id).shape, 'vertical');
  const again = new ClipList(recording);
  again.restore(list.clips());
  assert.deepEqual(again.clips(), list.clips());
  assert.deepEqual(list.setShape(id, null).square, moved);
  assert.throws(() => list.setShape(id, 'oval'), { key: 'clips.shape' });
  assert.throws(() => list.add('a', square, 0, 'oval'), { key: 'clips.shape' });
});

test('a new clip can come locked, a small square grows to 64 pixels, and a bad saved shape is dropped', () => {
  const list = new ClipList(recording);
  assert.ok(Math.abs(pixelRatio(list.add('a', square, 0, 'landscape')) - 16 / 9) < 1e-9);
  const tiny = list.add('b', { x: 0, y: 0, width: 0.001, height: 0.001 }, 0);
  const grown = list.setShape(tiny.id, 'vertical').square;
  assert.ok(Math.abs(grown.width * 1920 - 64) < 1e-9 && Math.abs(grown.height * 1080 - 64 * 16 / 9) < 1e-9);
  // As a project of an earlier version saved it, without a shape.
  const { shape, ...old } = list.clips()[0];
  const restored = new ClipList(recording);
  restored.restore([old, { ...old, id: 'clip-7', shape: 'oval' }]);
  assert.deepEqual(restored.clips().map((clip) => clip.shape), [null, null]);
  assert.deepEqual(restored.clips()[0].square, old.square);
});
