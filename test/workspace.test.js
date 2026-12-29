import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Workspace } from '../src/domain/workspace/index.js';

const square = { x: 0, y: 0, width: 0.5, height: 0.5 };
const facts = { width: 1920, height: 1080, seconds: 60, framesPerSecond: 60, hasSound: true };

function setUp({ probe, encode } = {}) {
  const jobs = [];
  const placed = [];
  const workspace = new Workspace({
    encoder: {
      probe: probe ?? (async (path) => ({ path, ...facts })),
      encode: encode ?? (async (job) => { jobs.push(job); return { file: '/cache/a', bytes: 1000 }; }),
    },
    output: { place: async (file, folder, name) => { placed.push(`${folder}/${name}`); return `/d/${folder}/${name}`; } },
  });
  return { workspace, jobs, placed, sheet: () => workspace.mainSheet() };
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
  assert.deepEqual(sheet().exports, { running: false, rows: [] });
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
  assert.deepEqual(workspace.previewSheet(), { recording: null, clip: null });
  await act(workspace, { type: 'open', path: '/a.mp4' });
  assert.equal(workspace.previewSheet().clip, null);
  await act(workspace, { type: 'addClip', name: 'Jump', square, start: 2 });
  assert.deepEqual(workspace.previewSheet(), {
    recording: { id: '1', width: 1920, height: 1080, framesPerSecond: 60 },
    clip: { id: 'clip-1', name: 'Jump', square, start: 2, end: 7, loop: { plays: 0, direction: 'forward' }, tooLongToBounce: false },
  });
  await act(workspace, { type: 'removeClip', id: 'clip-1' });
  assert.equal(workspace.previewSheet().clip, null);
});
