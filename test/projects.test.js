import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ClipList } from '../src/domain/clips/index.js';
import { ProjectLibrary } from '../src/domain/projects/index.js';
import { counters, memoryStore } from './support/memoryStore.js';

const recording = { path: '/v/Boss fight.mp4', width: 1920, height: 1080, seconds: 60, framesPerSecond: 60, hasSound: true };
const square = { x: 0, y: 0, width: 0.5, height: 0.5 };

function setUp() {
  const store = memoryStore();
  const library = new ProjectLibrary({ store, ...counters() });
  const make = async (facts = recording) => {
    const project = await library.create(facts);
    await library.save(project);
    return project;
  };
  return { store, library, make };
}

test('a project is named after its recording, with a number when that is taken', async () => {
  const { library, make } = setUp();
  const names = [];
  for (let n = 0; n < 3; n += 1) names.push((await make()).name);
  assert.deepEqual(names, ['Boss fight', 'Boss fight 2', 'Boss fight 3']);
  assert.equal((await library.create({ ...recording, path: '/v/.hidden' })).name, '.hidden');
});

test('a saved project opens with the same clips, the latest first', async () => {
  const { library, make } = setUp();
  const project = await make();
  await make();
  const clips = new ClipList(recording);
  clips.add('Jump', square, 2);
  await library.save({ ...project, clips: clips.clips() });
  assert.deepEqual((await library.open(project.id)).clips, clips.clips());
  assert.deepEqual((await library.list()).map(({ name }) => name), ['Boss fight', 'Boss fight 2']);
  assert.equal((await library.latestFor(recording.path)).id, project.id);
  assert.equal(await library.latestFor('/v/other.mp4'), null);
});

test('rename and remove', async () => {
  const { library, make } = setUp();
  const { id } = await make();
  await library.rename(id, 'Trailer');
  assert.equal((await library.open(id)).name, 'Trailer');
  await library.remove(id);
  assert.deepEqual(await library.list(), []);
});

test('a file of a newer version or with broken facts is left out and left alone', async () => {
  const { store, library, make } = setUp();
  const old = await make();
  const newer = await make();
  const text = JSON.stringify({ ...JSON.parse(store.files.get(newer.id)), version: 2 });
  store.files.set(newer.id, text);
  store.files.set('p9', JSON.stringify({ version: 1, id: 'p9', name: 'no facts', changed: 99, clips: [] }));
  assert.deepEqual((await library.list()).map(({ id }) => id), [old.id]);
  assert.equal(await library.open(newer.id), null);
  // The latest of the recording cannot be read, so the answer is none: a new one goes beside it.
  assert.equal(await library.latestFor(recording.path), null);
  await assert.rejects(library.rename(newer.id, 'x'), { key: 'project.unreadable' });
  assert.equal(store.files.get(newer.id), text);
});

test('export rows are checked, and unfinished ones come back cancelled', async () => {
  const { library, make } = setUp();
  const project = await make();
  const row = { id: 'clip-1 x gif', clip: 'clip-1', name: 'Jump', destination: 'x', format: 'gif', state: 'done', bytes: 1, limit: 2, path: '/d/a.gif', reason: null };
  const exports = [row, { ...row, state: 'working' }, { ...row, state: 'waiting' }, { ...row, state: 'odd' },
    { ...row, destination: 'gone' }, { ...row, path: 5 }, null];
  await library.save({ ...project, exports });
  assert.deepEqual((await library.open(project.id)).exports.map(({ state }) => state), ['done', 'cancelled', 'cancelled']);
});

test('saves of one project run one at a time, and the newest wins', async () => {
  let running = 0;
  const written = [];
  const slow = [20, 0];
  const library = new ProjectLibrary({
    store: { async saveProject(project) {
      running += 1;
      assert.equal(running, 1);
      await new Promise((done) => { setTimeout(done, slow.shift()); });
      written.push(project.name);
      running -= 1;
    } },
    ...counters(),
  });
  const project = { id: 'a', name: 'first' };
  await Promise.all([library.save(project), library.save({ ...project, name: 'second' })]);
  assert.deepEqual(written, ['first', 'second']);
});

test('a moved recording is pointed to in every project made of it, and their dates stay', async () => {
  const { library, make } = setUp();
  const first = await make();
  await make();
  const other = await make({ ...recording, path: '/v/other.mp4' });
  const before = (await library.list()).map(({ changed }) => changed);
  await library.relink(recording.path, '/w/Boss fight.mp4');
  const after = await library.list();
  assert.deepEqual(after.map(({ changed }) => changed), before);
  assert.deepEqual(after.map(({ recording: { path } }) => path), ['/v/other.mp4', '/w/Boss fight.mp4', '/w/Boss fight.mp4']);
  assert.deepEqual([(await library.open(first.id)).name, (await library.open(other.id)).name], ['Boss fight', 'other']);
});

test('a project saved before clips had a shape opens as it was', async () => {
  const { store, library } = setUp();
  const saved = {
    version: 1, id: 'old', name: 'Boss fight', recording, changed: 5, exports: [],
    clips: [{
      id: 'clip-1', name: 'Jump', square: { x: 0.1, y: 0.2, width: 0.3, height: 0.4 }, start: 2, end: 7,
      targets: [{ destination: 'x', format: 'gif', sound: false, width: null, quality: null }],
      loop: { plays: 0, direction: 'forward' }, included: true,
    }],
  };
  store.files.set(saved.id, JSON.stringify(saved));
  const opened = await library.open('old');
  assert.deepEqual(opened.clips, [{ ...saved.clips[0], shape: null }]);
  assert.equal(opened.game, null);
  await library.save({ ...opened, game: 'g1' });
  await library.rename('old', 'Trailer');
  assert.equal((await library.open('old')).game, 'g1');
});

test('a PNG row is kept with its time, and dropped without one', async () => {
  const library = new ProjectLibrary({ store: memoryStore(), ...counters() });
  const project = await library.create(recording);
  const still = { id: 'clip-1 png', clip: 'clip-1', name: 'Jump', destination: null, format: 'png', time: 12.3, state: 'done', bytes: 9, limit: null, path: '/d/a.png', reason: null };
  await library.save({ ...project, exports: [still, { ...still, time: undefined }, { ...still, destination: 'x' }] });
  assert.deepEqual((await library.open(project.id)).exports, [still]);
});
