import test from 'node:test';
import assert from 'node:assert/strict';
import { ExportRun } from '../src/domain/export/index.js';

const recording = { path: '/videos/boss fight.v2.mp4' };
const gif = (destination) => ({ destination, format: 'gif', sound: false });
const clip = (id, name, targets, included = true) => ({ id, name, targets, included });
const states = (run) => run.rows().map((row) => row.state);

// `answer(call)` gives the result of one search; it may throw.
function setup(clips, answer = () => ({ fits: true, file: 'f', bytes: 10 }), there = []) {
  const searched = [];
  const placed = [];
  const changes = [];
  const fitSearch = {
    async run(job) {
      searched.push(`${job.clip.id} ${job.target.destination}`);
      return answer(searched.length, job);
    },
  };
  const output = {
    async taken(folder, names) {
      return new Map(names.filter((name) => there.includes(name)).map((name) => [name, `/there/${name}`]));
    },
    async place(file, folder, name, { overwrite }) {
      placed.push([folder, name, overwrite]);
      return `/Downloads/${folder}/${name}`;
    },
  };
  const run = new ExportRun({ recording, folder: 'boss fight.v2', clips, fitSearch, output, onChange: (rows) => changes.push(rows) });
  return { run, searched, placed, changes };
}

test('files are made in clip then destination order, skipping clips left out', async () => {
  const clips = [
    clip('1', 'boss', [gif('x'), { destination: 'x', format: 'mp4', sound: true }, gif('reddit')]),
    clip('2', 'skipped', [gif('x')], false),
    clip('3', 'win', [gif('anywhere')]),
  ];
  const { run, searched, placed, changes } = setup(clips);
  assert.deepEqual(states(run), ['waiting', 'waiting', 'waiting', 'waiting']);
  clips[0].name = 'changed later';
  await run.start();
  assert.deepEqual(searched, ['1 x', '1 x', '1 reddit', '3 anywhere']);
  assert.deepEqual(placed.map(([, name]) => name), ['boss-x.gif', 'boss-x.mp4', 'boss-reddit.gif', 'win-anywhere.gif']);
  assert.equal(placed[0][0], 'boss fight.v2');
  assert.deepEqual(run.rows()[0], {
    id: '1 x gif', clip: '1', name: 'boss', destination: 'x', format: 'gif', state: 'done',
    bytes: 10, limit: 15_000_000, path: '/Downloads/boss fight.v2/boss-x.gif', reason: null,
  });
  assert.equal(changes.length, 8);
  assert.deepEqual(changes[0].map((row) => row.state), ['working', 'waiting', 'waiting', 'waiting']);
});

test('names are safe for a Mac', async () => {
  const names = ['a/b:c\\d\ne', '  ..hidden ', ' ./ ', '...', 'x'.repeat(100)];
  const { run, placed } = setup(names.map((name, at) => clip(String(at), name, [gif('x')])));
  await run.start();
  assert.deepEqual(placed.map(([, name]) => name), [
    'a-b-c-d-e-x.gif', 'hidden-x.gif', '--x.gif', 'clip-x.gif', `${'x'.repeat(80)}-x.gif`,
  ]);
});

test('clips with one name get a number, also when only capitals differ', async () => {
  const { run, placed } = setup(['boss', 'Boss', 'boss'].map((name, at) => clip(String(at), name, [gif('x')])));
  await run.start();
  assert.deepEqual(placed.map(([, name]) => name), ['boss-x.gif', 'Boss-x 2.gif', 'boss-x 3.gif']);
});

test('files already there are skipped without an encode, or overwritten, and only those', async () => {
  const clips = ['a', 'b'].map((id) => clip(id, id, [gif('x')]));
  const skipping = setup(clips, undefined, ['a-x.gif']);
  assert.equal(await skipping.run.countTaken(), 1);
  await skipping.run.start({ existing: 'skip' });
  assert.deepEqual(skipping.run.rows().map(({ state, path }) => [state, path]),
    [['skipped', '/there/a-x.gif'], ['done', '/Downloads/boss fight.v2/b-x.gif']]);
  assert.deepEqual(skipping.searched, ['b x']);
  const over = setup(clips, undefined, ['a-x.gif']);
  await over.run.countTaken();
  await over.run.start({ existing: 'overwrite' });
  assert.deepEqual(over.placed.map(([, name, overwrite]) => [name, overwrite]), [['a-x.gif', true], ['b-x.gif', false]]);
});

test('one failure or bad fit does not stop the rest', async () => {
  const { run, placed } = setup(['a', 'b', 'c', 'd'].map((id) => clip(id, id, [gif('x')])), (call) => {
    if (call === 1) throw Object.assign(new Error('media.failed'), { key: 'media.failed' });
    if (call === 2) throw new Error('boom');
    if (call === 3) return { fits: false, bytes: 99, limit: 15_000_000 };
    return { fits: true, file: 'f', bytes: 10 };
  });
  await run.start();
  assert.deepEqual(run.rows().map(({ state, reason, bytes }) => [state, reason, bytes]), [
    ['failed', 'media.failed', null], ['failed', 'export.failed', null], ['doesNotFit', null, 99], ['done', null, 10],
  ]);
  assert.equal(placed.length, 1);
});

test('a clip too long to play back and forth fails before any encode, and the rest go on', async () => {
  const long = { ...clip('a', 'a', [gif('x'), gif('reddit')]), start: 0, end: 16, loop: { plays: 0, direction: 'bounce' } };
  const { run, searched } = setup([long, clip('b', 'b', [gif('x')])]);
  await run.start();
  assert.deepEqual(run.rows().map(({ state, reason }) => [state, reason]),
    [['failed', 'loop.tooLong'], ['failed', 'loop.tooLong'], ['done', null]]);
  assert.deepEqual(searched, ['b x']);
});

test('cancel keeps finished files, aborts the running one and cancels the waiting', async () => {
  const clips = ['a', 'b', 'c'].map((id) => clip(id, id, [gif('x')]));
  let run;
  const made = setup(clips, (call, { signal }) => {
    if (call === 1) return { fits: true, file: 'f', bytes: 10 };
    run.cancel();
    assert.ok(signal.aborted);
    throw Object.assign(new Error('stopped'), { name: 'AbortError' });
  });
  ({ run } = made);
  await run.start();
  assert.deepEqual(states(run), ['done', 'cancelled', 'cancelled']);
  assert.equal(made.searched.length, 2);
  assert.equal(made.placed.length, 1);
});

test('cancel before start makes nothing', async () => {
  const { run, searched } = setup([clip('a', 'a', [gif('x')])]);
  run.cancel();
  await run.start();
  assert.deepEqual(states(run), ['cancelled']);
  assert.equal(searched.length, 0);
});
