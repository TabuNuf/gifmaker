import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { ProjectLibrary } from '../src/domain/projects/index.js';
import { SquareLibrary } from '../src/domain/squares/index.js';
import { Workspace } from '../src/domain/workspace/index.js';
import { counters, memoryGames, memoryStore } from './support/memoryStore.js';

const square = { x: 0, y: 0, width: 0.5, height: 0.5 };
const facts = { width: 1920, height: 1080, seconds: 60, framesPerSecond: 60, hasSound: true };

function setUp({ probe, encode, store = memoryStore(), saveDelay = 0, missingTools, games = memoryGames(), there = [] } = {}) {
  const jobs = [];
  const placed = [];
  const library = new ProjectLibrary({ store, ...counters() });
  const squares = new SquareLibrary({ store: games, newId: randomUUID });
  const workspace = new Workspace({
    library,
    squares,
    saveDelay,
    missingTools,
    encoder: {
      probe: probe ?? (async (path) => ({ path, ...facts })),
      encode: encode ?? (async (job) => { jobs.push(job); return { file: '/cache/a', bytes: 1000 }; }),
    },
    output: {
      taken: async (folder, names) => new Map(names.filter((name) => there.includes(`${folder}/${name}`)).map((name) => [name, `/d/${folder}/${name}`])),
      place: async (file, folder, name) => { placed.push(`${folder}/${name}`); return `/d/${folder}/${name}`; },
    },
  });
  return { workspace, store, library, squares, games, jobs, placed, sheet: () => workspace.mainSheet() };
}

const act = (workspace, ...intents) => intents.reduce((before, intent) => before.then(() => workspace.apply(intent)), Promise.resolve());

test('a recording is opened, two clips added and trimmed, and both exported', async () => {
  const { workspace, placed, sheet } = setUp();
  let changes = 0;
  workspace.onChange(() => { changes += 1; });
  assert.equal(sheet().recording, null);
  await act(workspace, { type: 'open', path: '/v/Boss fight.mp4' });
  assert.equal(sheet().recording.name, 'Boss fight.mp4');
  await act(workspace,
    { type: 'addClip', name: 'Jump', square, start: 2 },
    { type: 'setTarget', id: 'clip-1', destination: 'x', format: 'gif', on: true },
    { type: 'addClip', name: 'Hit', square, start: 10 },
    { type: 'trimClip', id: 'clip-2', start: 10, end: 14 },
    { type: 'setTarget', id: 'clip-2', destination: 'instagram', format: 'mp4', on: true });
  assert.deepEqual(sheet().clips.map(({ name, start, end }) => [name, start, end]), [['Jump', 2, 7], ['Hit', 10, 14]]);
  assert.equal(sheet().selected, 'clip-2');
  assert.equal(sheet().clips[1].targets[0].sound, true);
  await act(workspace, { type: 'startExport' });
  assert.deepEqual(placed, ['Boss fight/Jump-x.gif', 'Boss fight/Hit-instagram.mp4']);
  assert.deepEqual(sheet().exports.rows.map(({ name, state }) => [name, state]), [['Jump', 'done'], ['Hit', 'done']]);
  assert.equal(sheet().exports.running, false);
  assert.ok(changes > 7);
});

test('one clip is exported alone, also when it is left out of the full export', async () => {
  const { workspace, placed, sheet } = setUp();
  await act(workspace, { type: 'open', path: '/a.mp4' },
    ...['A', 'B'].map((name) => ({ type: 'addClip', name, square, start: 0 })),
    ...['clip-1', 'clip-2'].map((id) => ({ type: 'setTarget', id, destination: 'x', format: 'gif', on: true })),
    { type: 'includeClip', id: 'clip-2', included: false },
    { type: 'startExport', id: 'clip-2' });
  assert.deepEqual(placed, ['a/B-x.gif']);
  assert.deepEqual(sheet().exports.rows.map(({ name, state }) => [name, state]), [['B', 'done']]);
  assert.equal(sheet().clips[1].included, false);
  await act(workspace, { type: 'startExport', id: 'clip-gone' });
  assert.deepEqual(placed, ['a/B-x.gif']);
  await act(workspace, { type: 'startExport' });
  assert.deepEqual(placed, ['a/B-x.gif', 'a/A-x.gif']);
});

test('one destination of a clip is exported alone, and a question about it keeps it', async () => {
  const there = [];
  const { workspace, placed, sheet } = setUp({ there });
  await act(workspace, { type: 'open', path: '/a.mp4' },
    { type: 'addClip', name: 'A', square, start: 0 },
    ...[['x', 'gif'], ['x', 'mp4'], ['instagram', 'mp4']].map(([destination, format]) => ({ type: 'setTarget', id: 'clip-1', destination, format, on: true })),
    { type: 'includeClip', id: 'clip-1', included: false },
    { type: 'startExport', id: 'clip-1', destination: 'x' });
  assert.deepEqual([...placed].sort(), ['a/A-x.gif', 'a/A-x.mp4']);
  assert.equal(sheet().clips[0].targets.length, 3);
  await act(workspace, { type: 'startExport', id: 'clip-1', destination: 'reddit' });
  assert.equal(placed.length, 2);

  there.push('a/A-instagram.mp4');
  await act(workspace, { type: 'startExport', id: 'clip-1', destination: 'instagram' });
  assert.deepEqual(sheet().exports.question, { id: 1, clip: 'clip-1', destination: 'instagram', files: 1, total: 1 });
  await act(workspace, { type: 'startExport', id: 'clip-1', destination: 'instagram', existing: 'overwrite' });
  assert.deepEqual(placed.slice(2), ['a/A-instagram.mp4']);
});

test('files already there are asked about before any is made, and the answer decides', async () => {
  const there = ['a/A-x.gif'];
  const { workspace, placed, jobs, sheet } = setUp({ there });
  await act(workspace, { type: 'open', path: '/a.mp4' },
    ...['A', 'B'].map((name) => ({ type: 'addClip', name, square, start: 0 })),
    ...['clip-1', 'clip-2'].map((id) => ({ type: 'setTarget', id, destination: 'x', format: 'gif', on: true })),
    { type: 'startExport' });
  assert.deepEqual(sheet().exports, { running: false, question: { id: 1, clip: null, destination: null, files: 1, total: 2 }, rows: [] });
  assert.deepEqual([placed, jobs.length], [[], 0]);
  await act(workspace, { type: 'cancelExport' });
  assert.deepEqual(sheet().exports, { running: false, question: null, rows: [] });

  await act(workspace, { type: 'startExport' }, { type: 'startExport', existing: 'skip' });
  assert.deepEqual(placed, ['a/B-x.gif']);
  assert.deepEqual(sheet().exports.rows.map(({ name, state }) => [name, state]), [['A', 'skipped'], ['B', 'done']]);
  assert.equal(sheet().exports.question, null);

  await act(workspace, { type: 'startExport', id: 'clip-1' });
  assert.deepEqual(sheet().exports.question, { id: 3, clip: 'clip-1', destination: null, files: 1, total: 1 });
  await act(workspace, { type: 'startExport', id: 'clip-1', existing: 'overwrite' });
  assert.deepEqual(placed, ['a/B-x.gif', 'a/A-x.gif']);

  await act(workspace, { type: 'startExport' }, { type: 'newProject' });
  assert.equal(sheet().exports.question, null);
});

test('warnings come with the target they belong to', async () => {
  const { workspace, sheet } = setUp();
  await act(workspace, { type: 'open', path: '/a.mp4' }, { type: 'addClip', name: 'A', square, start: 0 },
    { type: 'trimClip', id: 'clip-1', start: 0, end: 30 },
    { type: 'setTarget', id: 'clip-1', destination: 'steam-store', format: 'gif', on: true },
    { type: 'setTarget', id: 'clip-1', destination: 'x', format: 'gif', on: true },
    { type: 'setTarget', id: 'clip-1', destination: 'anywhere', format: 'gif', on: true });
  assert.deepEqual(sheet().clips[0].targets.map(({ problems, narrower }) => [problems, narrower]),
    [[['tooLong'], 960 ], [['tooManyFrames'], 960], [[], null]]);
});

test('a destination takes its own width, and keeps it through other ticks', async () => {
  const { workspace, jobs, sheet } = setUp();
  const target = { type: 'setTarget', id: 'clip-1', destination: 'x', on: true };
  await act(workspace, { type: 'open', path: '/a.mp4' }, { type: 'addClip', name: 'A', square, start: 0 },
    { ...target, format: 'gif' }, { type: 'setWidth', id: 'clip-1', destination: 'x', width: 524 },
    { ...target, format: 'mp4' }, { type: 'setSound', id: 'clip-1', destination: 'x', format: 'mp4', sound: false });
  assert.deepEqual(sheet().clips[0].targets.map(({ width, size, fullWidth }) => [width, size.width, fullWidth]),
    [[524, 524, 960], [524, 524, 960]]);
  await act(workspace, { type: 'startExport' });
  assert.deepEqual([...new Set(jobs.map((job) => `${job.format} ${job.size.width}`))], ['gif 524', 'mp4 524']);
});

test('a quality chosen by hand makes one GIF at that step, and survives closing the project', async () => {
  const { workspace, jobs, sheet, store } = setUp();
  await act(workspace, { type: 'open', path: '/a.mp4' }, { type: 'addClip', name: 'A', square, start: 0 },
    { type: 'setTarget', id: 'clip-1', destination: 'steam-store', format: 'gif', on: true },
    { type: 'setQuality', id: 'clip-1', destination: 'steam-store', quality: 3 },
    { type: 'startExport' });
  assert.deepEqual(jobs.map((job) => job.settings), [{ framesPerSecond: 25, quality: 80 }]);
  await act(workspace, { type: 'showProjects' });
  await workspace.flush();
  const again = setUp({ store });
  await again.workspace.open('/a.mp4');
  assert.equal(again.sheet().clips[0].targets[0].quality, 3);
  assert.equal(sheet().recording, null);
});

test('a loop belongs to its clip and is checked against the doubled time', async () => {
  const { workspace, jobs, sheet } = setUp();
  await act(workspace, { type: 'open', path: '/a.mp4' },
    ...['A', 'B'].map((name) => ({ type: 'addClip', name, square, start: 0 })),
    { type: 'trimClip', id: 'clip-1', start: 0, end: 16 },
    { type: 'setTarget', id: 'clip-1', destination: 'steam-store', format: 'gif', on: true },
    { type: 'setLoop', id: 'clip-1', plays: 3, direction: 'bounce' });
  assert.deepEqual(sheet().clips.map(({ loop, playedSeconds }) => [loop.plays, loop.direction, playedSeconds]),
    [[3, 'bounce', 32], [0, 'forward', 5]]);
  assert.deepEqual(sheet().clips[0].targets[0].problems, ['tooLong', 'tooLongToBounce']);
  await act(workspace, { type: 'startExport' });
  assert.equal(sheet().exports.rows[0].reason, 'loop.tooLong');
  assert.deepEqual(jobs, []);
});

test('edits during an export do not reach it, and another recording is refused', async () => {
  let release;
  const { workspace, placed, sheet } = setUp({ encode: () => new Promise((done) => { release = () => done({ file: '/c', bytes: 1 }); }) });
  await act(workspace, { type: 'open', path: '/a.mp4' }, { type: 'addClip', name: 'Old', square, start: 0 },
    { type: 'setTarget', id: 'clip-1', destination: 'instagram', format: 'mp4', on: true });
  const exporting = workspace.apply({ type: 'startExport' });
  await act(workspace, { type: 'renameClip', id: 'clip-1', name: 'New' }, { type: 'open', path: '/b.mp4' });
  assert.equal(sheet().notice.key, 'recording.exporting');
  assert.equal(sheet().recording.name, 'a.mp4');
  release();
  await exporting;
  assert.deepEqual(placed, ['a/Old-instagram.mp4']);
});

test('a refused recording gives a reason and keeps the open one', async () => {
  const { workspace, sheet } = setUp({ probe: async (path) => {
    if (path === '/bad.mp4') throw Object.assign(new Error(), { key: 'recording.noVideo' });
    return { path, ...facts };
  } });
  await act(workspace, { type: 'open', path: '/a.MP4' }, { type: 'open', path: '/notes.txt' });
  assert.deepEqual([sheet().notice.key, sheet().recording.name], ['recording.notMp4', 'a.MP4']);
  await act(workspace, { type: 'open', path: '/bad.mp4' });
  assert.equal(sheet().notice.key, 'recording.noVideo');
  await act(workspace, { type: 'open', path: '/c.mp4' });
  assert.deepEqual([sheet().notice, sheet().recording.name], [null, 'c.mp4']);
});

test('the last recording asked for is the one opened', async () => {
  const waiting = {};
  const { workspace, sheet } = setUp({ probe: (path) => new Promise((done) => { waiting[path] = () => done({ path, ...facts }); }) });
  const opens = ['/slow.mp4', '/quick.mp4'].map((path) => workspace.open(path));
  waiting['/quick.mp4']();
  waiting['/slow.mp4']();
  await Promise.all(opens);
  assert.equal(sheet().recording.name, 'quick.mp4');
});

test('only the open recording has a path, under its own id', async () => {
  const { workspace, sheet } = setUp();
  assert.equal(workspace.recordingPath('0'), null);
  await workspace.open('/a.mp4');
  const { id } = sheet().recording;
  await workspace.open('/b.mp4');
  assert.deepEqual([workspace.recordingPath(id), workspace.recordingPath(sheet().recording.id)], [null, '/b.mp4']);
});

test('deleting moves the selection on, and a clip that is gone is ignored', async () => {
  const { workspace, sheet } = setUp();
  await act(workspace, { type: 'open', path: '/a.mp4' }, ...['A', 'B', 'C'].map((name) => ({ type: 'addClip', name, square, start: 0 })),
    { type: 'selectClip', id: 'clip-2' }, { type: 'removeClip', id: 'clip-2' });
  assert.equal(sheet().selected, 'clip-3');
  await act(workspace, { type: 'removeClip', id: 'clip-3' }, { type: 'moveClip', id: 'clip-3', start: 4 });
  assert.equal(sheet().selected, 'clip-1');
});

test('an export with nothing ticked does not start', async () => {
  const { workspace, sheet } = setUp();
  await act(workspace, { type: 'open', path: '/a.mp4' }, { type: 'addClip', name: 'A', square, start: 0 }, { type: 'startExport' });
  assert.deepEqual(sheet().exports, { running: false, question: null, rows: [] });
});

test('a chosen width replaces the note that the square is narrow', async () => {
  const { workspace, sheet } = setUp();
  await act(workspace,
    { type: 'open', path: '/v/a.mp4' },
    { type: 'addClip', name: 'Jump', square, start: 0 },
    { type: 'setTarget', id: 'clip-1', destination: 'x', format: 'gif', on: true });
  assert.equal(sheet().clips[0].targets[0].narrower, 960);
  await act(workspace, { type: 'setWidth', id: 'clip-1', destination: 'x', width: 480 });
  assert.equal(sheet().clips[0].targets[0].narrower, null);
});

test('the preview gets the recording and the selected clip, or no clip', async () => {
  const { workspace } = setUp();
  assert.deepEqual(workspace.previewSheet(), { recording: null, clip: null, results: [] });
  await act(workspace, { type: 'open', path: '/a.mp4' });
  assert.equal(workspace.previewSheet().clip, null);
  await act(workspace, { type: 'addClip', name: 'Jump', square, start: 2 });
  assert.deepEqual(workspace.previewSheet(), {
    recording: { id: '1', width: 1920, height: 1080, framesPerSecond: 60 },
    results: [],
    clip: { id: 'clip-1', name: 'Jump', square, shape: { width: 960, height: 540 }, start: 2, end: 7, loop: { plays: 0, direction: 'forward' }, tooLongToBounce: false },
  });
  await act(workspace, { type: 'removeClip', id: 'clip-1' });
  assert.equal(workspace.previewSheet().clip, null);
});

const ticked = [
  { type: 'addClip', name: 'Jump', square, start: 2 },
  { type: 'setTarget', id: 'clip-1', destination: 'x', format: 'gif', on: true },
];
const names = (sheet) => sheet().clips.map(({ name }) => name);

test('a new app on the same store brings back the clips and the export list', async () => {
  const first = setUp();
  await first.workspace.open('/v/Boss fight.mp4');
  await act(first.workspace, ...ticked, { type: 'startExport' });
  await first.workspace.flush();
  const second = setUp({ store: first.store });
  await second.workspace.loadProjects();
  assert.deepEqual(second.sheet().projects.map(({ name, recording, clips }) => [name, recording, clips]), [['Boss fight', 'Boss fight.mp4', 1]]);
  assert.equal(second.sheet().project, null);
  await second.workspace.open('/v/Boss fight.mp4');
  // What is made in the background is not saved, and only the selected clip's files are wanted.
  const saved = (clips) => clips.map((clip) => ({ ...clip, targets: clip.targets.map(({ result, ...target }) => target) }));
  assert.deepEqual(saved(second.sheet().clips), saved(first.sheet().clips));
  assert.deepEqual(second.sheet().exports, first.sheet().exports);
  assert.equal(second.sheet().exports.rows[0].path, '/d/Boss fight/Jump-x.gif');
  assert.equal(second.store.files.size, 1);
});

test('two projects share a recording, each with its own clips and a new recording id', async () => {
  const { workspace, sheet } = setUp();
  await act(workspace, { type: 'open', path: '/v/a.mp4' }, ticked[0]);
  const [first, id] = [sheet().project.id, sheet().recording.id];
  await act(workspace, { type: 'newProject' });
  assert.deepEqual([sheet().project.name, sheet().clips, sheet().recording.id === id], ['a 2', [], false]);
  await act(workspace, { type: 'addClip', name: 'Hit', square, start: 0 }, { type: 'openProject', id: first });
  assert.deepEqual(names(sheet), ['Jump']);
  await act(workspace, { type: 'showProjects' });
  assert.deepEqual([sheet().recording, sheet().project, sheet().clips, workspace.previewSheet().clip], [null, null, [], null]);
  assert.deepEqual(sheet().projects.map(({ name, clips }) => [name, clips]), [['a 2', 1], ['a', 1]]);
  // The one changed last is the one a dropped recording opens.
  await act(workspace, { type: 'open', path: '/v/a.mp4' });
  assert.deepEqual(names(sheet), ['Hit']);
});

test('edits are saved half a second after the last one', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { workspace, store } = setUp({ saveDelay: 500 });
  await act(workspace, { type: 'open', path: '/a.mp4' });
  const before = store.saved;
  await act(workspace, ticked[0]);
  t.mock.timers.tick(400);
  await act(workspace, ticked[1]);
  t.mock.timers.tick(400);
  assert.equal(store.saved, before);
  t.mock.timers.tick(100);
  await workspace.flush();
  assert.equal(store.saved, before + 1);
});

test('a save that fails keeps the clips, says so, holds the project open and tries again', async () => {
  const { workspace, store, sheet } = setUp();
  await act(workspace, { type: 'open', path: '/a.mp4' });
  store.failing = true;
  await act(workspace, ticked[0]);
  await workspace.flush();
  assert.deepEqual([sheet().notice.key, names(sheet)], ['project.notSaved', ['Jump']]);
  for (const intent of [{ type: 'showProjects' }, { type: 'newProject' }, { type: 'open', path: '/b.mp4' }]) {
    await act(workspace, intent);
    assert.deepEqual([sheet().notice.key, names(sheet), sheet().recording.name], ['project.notSaved', ['Jump'], 'a.mp4']);
  }
  store.failing = false;
  await act(workspace, { type: 'renameClip', id: 'clip-1', name: 'Kept' });
  await workspace.flush();
  assert.equal(sheet().notice, null);
  assert.equal(JSON.parse(store.files.get('p1')).clips[0].name, 'Kept');
});

test('a missing or changed recording opens nothing and names the project', async () => {
  const here = { '/a.mp4': facts };
  const { workspace, sheet } = setUp({ probe: async (path) => {
    if (!here[path]) throw Object.assign(new Error(), { key: 'recording.missing' });
    return { path, ...here[path] };
  } });
  await act(workspace, { type: 'open', path: '/a.mp4' }, ticked[0], { type: 'showProjects' });
  delete here['/a.mp4'];
  await act(workspace, { type: 'openProject', id: 'p1' });
  assert.deepEqual([sheet().notice, sheet().recording], [{ key: 'recording.moved', id: 'p1', name: 'a.mp4' }, null]);
  here['/a.mp4'] = { ...facts, seconds: 3 };
  await act(workspace, { type: 'openProject', id: 'p1' });
  assert.equal(sheet().notice.key, 'recording.different');
  // Dropped, the other video gets a project of its own and the old clips stay whole.
  await act(workspace, { type: 'open', path: '/a.mp4' });
  assert.deepEqual([sheet().project.name, sheet().clips], ['a 2', []]);
});

test('rename and delete, and the open project stays during an export', async () => {
  let release;
  const held = new Promise((done) => { release = done; });
  const { workspace, store, placed, sheet } = setUp({ encode: async () => { await held; return { file: '/c', bytes: 1 }; } });
  await act(workspace, { type: 'open', path: '/a.mp4' }, ...ticked, { type: 'renameProject', id: 'p1', name: ' Trailer/1 ' });
  assert.equal(sheet().project.name, 'Trailer/1');
  const exporting = workspace.apply({ type: 'startExport' });
  for (const intent of [{ type: 'showProjects' }, { type: 'newProject' }, { type: 'openProject', id: 'p1' }, { type: 'removeProject', id: 'p1' }]) {
    await act(workspace, intent);
    assert.deepEqual([sheet().notice.key, sheet().project.id], ['recording.exporting', 'p1']);
  }
  await act(workspace, { type: 'renameProject', id: 'p1', name: 'Later' });
  release();
  await exporting;
  assert.deepEqual(placed, ['Trailer-1/Jump-x.gif']);
  await act(workspace, ticked[0], { type: 'removeProject', id: 'p1' });
  await workspace.flush();
  assert.deepEqual([sheet().project, sheet().projects, store.files.size], [null, [], 0]);
});

test('an edit made while another project is read is saved first', async () => {
  let release;
  const { workspace, store, sheet } = setUp({ probe: async (path) => {
    if (path === '/b.mp4') await new Promise((done) => { release = done; });
    return { path, ...facts };
  } });
  await workspace.open('/a.mp4');
  const opening = workspace.open('/b.mp4');
  await act(workspace, ticked[0]);
  release();
  await opening;
  assert.equal(sheet().recording.name, 'b.mp4');
  assert.equal(JSON.parse(store.files.get('p1')).clips.length, 1);
});

test('a project from the list gets another one on its recording', async () => {
  const { workspace, sheet } = setUp();
  await act(workspace, { type: 'open', path: '/v/a.mp4' }, ticked[0], { type: 'showProjects' }, { type: 'newProject', id: 'p1' });
  assert.deepEqual([sheet().project.name, sheet().recording.path, sheet().clips], ['a 2', '/v/a.mp4', []]);
  await workspace.flush();
  assert.deepEqual(sheet().projects.map(({ name }) => name), ['a 2', 'a']);
});

// A recording folder where only what is listed exists.
function disk(there) {
  return async (path) => {
    if (!there[path]) throw Object.assign(new Error(), { key: 'recording.missing' });
    return { path, ...there[path] };
  };
}

test('a moved recording is found again and the project opens with its clips', async () => {
  const there = { '/a.mp4': facts };
  const { workspace, store, sheet } = setUp({ probe: disk(there) });
  await act(workspace, { type: 'open', path: '/a.mp4' }, ticked[0], { type: 'newProject' }, { type: 'showProjects' });
  delete there['/a.mp4'];
  there['/short.mp4'] = { ...facts, seconds: 59.8 };
  there['/moved.mp4'] = { ...facts, seconds: 60.05 };
  await act(workspace, { type: 'openProject', id: 'p1' });
  assert.equal(sheet().notice.key, 'recording.moved');
  await act(workspace, { type: 'relinkProject', id: 'p1', path: '/short.mp4' });
  assert.deepEqual([sheet().notice, sheet().recording], [{ key: 'recording.different', id: 'p1', name: 'a.mp4' }, null]);
  await act(workspace, { type: 'relinkProject', id: 'p1', path: '/moved.mp4' });
  await workspace.flush();
  assert.deepEqual([sheet().notice, sheet().recording.path, names(sheet)], [null, '/moved.mp4', ['Jump']]);
  assert.deepEqual([...store.files.values()].map((text) => JSON.parse(text).recording.path), ['/moved.mp4', '/moved.mp4']);
});

test('the open project keeps the new place when another one of its recording is found', async () => {
  const there = { '/a.mp4': facts };
  const { workspace, store, sheet } = setUp({ probe: disk(there) });
  await act(workspace, { type: 'open', path: '/a.mp4' }, { type: 'newProject' });
  delete there['/a.mp4'];
  there['/b.mp4'] = facts;
  await act(workspace, ticked[0], { type: 'relinkProject', id: 'p1', path: '/b.mp4' });
  await workspace.flush();
  assert.equal(sheet().project.id, 'p1');
  assert.deepEqual([...store.files.values()].map((text) => JSON.parse(text)).map(({ recording, clips }) => [recording.path, clips.length]),
    [['/b.mp4', 0], ['/b.mp4', 1]]);
});

const settle = () => new Promise(setImmediate);

// Encodes of the background that end when the test says, and reject when aborted.
function background(t, options = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const calls = [];
  const encode = (job, signal) => new Promise((resolve, reject) => {
    const bytes = 1000 * (calls.length + 1);
    calls.push({ job, signal, finish: () => resolve({ file: `/cache/${bytes}`, bytes }) });
    signal.addEventListener('abort', () => reject(Object.assign(new Error(), { name: 'AbortError' })));
  });
  const made = setUp({ encode, ...options });
  const pass = async () => {
    await settle();
    t.mock.timers.tick(500);
    await settle();
  };
  return { ...made, calls, pass };
}

const steam = { type: 'setTarget', id: 'clip-1', destination: 'steam-store', format: 'gif', on: true };
const byHand = { type: 'setQuality', id: 'clip-1', destination: 'steam-store', quality: 3 };
const one = [{ type: 'open', path: '/a.mp4' }, { type: 'addClip', name: 'A', square, start: 0 }, steam, byHand];

test('the sheets carry the results and the Steam page total, and a made file is found by its id', async (t) => {
  const { workspace, sheet, calls, pass } = background(t);
  let changes = 0;
  workspace.onChange(() => { changes += 1; });
  await act(workspace, ...one.slice(0, 2));
  assert.equal(sheet().steamPage, null);
  assert.equal(sheet().ladder.length, 12);
  await act(workspace, ...one.slice(2));
  assert.equal(sheet().clips[0].targets[0].result.state, 'waiting');
  assert.deepEqual(sheet().steamPage, { bytes: 0, limit: 15_000_000, files: 1, pending: 1, over: false });
  assert.deepEqual(workspace.previewSheet().results,
    [{ id: null, destination: 'steam-store', format: 'gif', state: 'waiting', bytes: null, limit: 5_000_000, step: null }]);
  await pass();
  assert.equal(calls[0].job.background, true);
  const before = changes;
  calls[0].finish();
  await settle();
  assert.ok(changes > before);
  assert.deepEqual(sheet().clips[0].targets[0].result, { id: 'r1', state: 'done', bytes: 1000, limit: 5_000_000, step: 3, reason: null });
  assert.deepEqual(sheet().steamPage, { bytes: 1000, limit: 15_000_000, files: 1, pending: 0, over: false });
  assert.equal(workspace.previewSheet().results[0].id, 'r1');
  assert.deepEqual(workspace.resultFor('r1'), { path: '/cache/1000', format: 'gif' });
  await act(workspace, { type: 'includeClip', id: 'clip-1', included: false });
  assert.equal(sheet().steamPage, null);
});

test('another project or none forgets the results', async (t) => {
  for (const leave of [{ type: 'showProjects' }, { type: 'newProject' }, { type: 'open', path: '/b.mp4' }, { type: 'removeProject', id: 'p1' }]) {
    const { workspace, calls, pass } = background(t);
    await act(workspace, ...one);
    await pass();
    calls[0].finish();
    await settle();
    await act(workspace, leave);
    assert.equal(workspace.resultFor('r1'), null, leave.type);
    await pass();
    assert.equal(calls.length, 1, leave.type);
    t.mock.timers.reset();
  }
});

test('an export stops the work in the background, which goes on when it ends', async (t) => {
  const { workspace, calls, pass } = background(t);
  await act(workspace, ...one);
  await pass();
  const exporting = workspace.apply({ type: 'startExport' });
  await pass();
  assert.equal(calls[0].signal.aborted, true);
  assert.deepEqual(calls.map(({ job }) => Boolean(job.background)), [true, false]);
  calls[1].finish();
  await exporting;
  await settle();
  assert.deepEqual(calls.map(({ job }) => Boolean(job.background)), [true, false, true]);
});

test('a quit stops the work in the background for good', async (t) => {
  const { workspace, calls, pass, sheet } = background(t);
  await act(workspace, ...one);
  await pass();
  const exporting = workspace.apply({ type: 'startExport' });
  await pass();
  workspace.stopBackground();
  workspace.cancelExport();
  calls[1].finish();
  await exporting;
  await act(workspace, { type: 'renameClip', id: 'clip-1', name: 'B' });
  await pass();
  assert.equal(calls.length, 2);
  assert.equal(sheet().clips[0].targets[0].result, null);
});

test('without ffmpeg or gifski nothing is made in the background', async (t) => {
  for (const tool of ['ffmpeg', 'gifski']) {
    const { workspace, sheet, calls, pass } = background(t, { missingTools: [tool] });
    await act(workspace, ...one);
    await pass();
    assert.deepEqual([calls.length, sheet().clips[0].targets[0].result], [0, null]);
    assert.deepEqual(sheet().steamPage, { bytes: 0, limit: 15_000_000, files: 1, pending: 1, over: false });
    assert.equal(workspace.previewSheet().results[0].state, null);
    t.mock.timers.reset();
  }
});

test('a cover of the wrong shape warns and fails alone, and the right shape makes it', async () => {
  const { workspace, placed, sheet } = setUp();
  const tick = (destination) => ({ type: 'setTarget', id: 'clip-1', destination, format: 'gif', on: true });
  await act(workspace, { type: 'open', path: '/a.mp4' }, { type: 'addClip', name: 'A', square, start: 0 },
    tick('itch-cover'), tick('anywhere'));
  assert.deepEqual(sheet().clips[0].targets.map(({ problems }) => problems), [['wrongShape'], []]);
  await act(workspace, { type: 'startExport' });
  assert.deepEqual(sheet().exports.rows.map(({ state, reason }) => [state, reason]), [['failed', 'wrongShape'], ['done', null]]);
  assert.deepEqual(placed, ['a/A-anywhere.gif']);
  await act(workspace, { type: 'setShape', id: 'clip-1', shape: 'itch-cover' });
  assert.equal(sheet().clips[0].shape, 'itch-cover');
  assert.deepEqual(sheet().clips[0].targets.map(({ problems }) => problems), [[], []]);
  assert.deepEqual(sheet().clips[0].targets[0].size, { width: 630, height: 500 });
});

test('a square saved for a game is offered in another project of the game after a restart', async () => {
  const first = setUp();
  // The first id goes to a project that the second app, counting anew, may write over.
  await first.workspace.open('/x.mp4');
  await act(first.workspace, { type: 'open', path: '/a.mp4' }, { type: 'addClip', name: 'Face', square, start: 0, shape: 'square' });
  await act(first.workspace, { type: 'saveSquare', id: 'clip-1' });
  assert.deepEqual([first.sheet().game, first.sheet().savedSquares], [null, []]);
  await act(first.workspace, { type: 'setGame', name: 'Tower' }, { type: 'saveSquare', id: 'clip-1' });
  assert.deepEqual(first.sheet().savedSquares.map(({ name }) => name), ['Face']);
  await first.workspace.flush();

  const second = setUp({ store: first.store, games: first.games });
  await second.squares.load();
  await act(second.workspace, { type: 'open', path: '/b.mp4' });
  const { game, savedSquares } = second.sheet();
  assert.equal(game.name, 'Tower');
  await act(second.workspace, { type: 'addSaved', square: savedSquares[0].id, start: 3 });
  const [clip] = second.sheet().clips;
  assert.deepEqual([clip.name, clip.shape, clip.start, second.sheet().selected], ['Face', 'square', 3, clip.id]);
  await act(second.workspace, { type: 'reshapeClip', id: clip.id, square: { x: 0.5, y: 0.5, width: 0.1, height: 0.1 } },
    { type: 'removeSquare', square: savedSquares[0].id });
  assert.deepEqual(second.sheet().savedSquares, []);

  // A project of before keeps its own game, and another game has its own squares.
  await act(second.workspace, { type: 'setGame', name: 'Other' }, { type: 'openProject', id: first.sheet().project.id });
  assert.equal(second.sheet().game.name, 'Tower');
});

test('a games file that cannot be written says so, and the clips carry on', async () => {
  const games = memoryGames();
  games.failing = true;
  const { workspace, sheet } = setUp({ games });
  await act(workspace, { type: 'open', path: '/a.mp4' }, { type: 'setGame', name: 'Tower' });
  assert.deepEqual([sheet().notice.key, sheet().game.name], ['games.notSaved', 'Tower']);
  games.failing = false;
  await act(workspace, { type: 'setGame', name: 'Keep' });
  assert.equal(sheet().notice, null);
});

test('a PNG is made at the time asked for, without a destination and with nothing asked', async () => {
  const { workspace, jobs, placed, sheet } = setUp({ there: ['Boss fight/Jump-0m30.00s.png'] });
  await act(workspace,
    { type: 'open', path: '/v/Boss fight.mp4' },
    { type: 'addClip', name: 'Jump', square, start: 2 },
    { type: 'exportStill', id: 'clip-1', time: 30 });
  assert.deepEqual(jobs.map(({ format, start, crop }) => [format, start, crop.width]), [['png', 30, 960]]);
  assert.deepEqual(placed, ['Boss fight/Jump-0m30.00s.png']);
  assert.deepEqual(sheet().exports.rows.map(({ format, state, time }) => [format, state, time]), [['png', 'done', 30]]);
  assert.deepEqual([sheet().exports.running, sheet().exports.question], [false, null]);
  await act(workspace, { type: 'exportStill', id: 'gone', time: 1 });
  assert.equal(placed.length, 1);
  assert.equal(sheet().exports.running, false);
});
