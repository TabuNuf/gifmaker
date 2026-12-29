import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bridge } from '../src/shell/bridge/index.js';

function setUp({ chosen = null, clip = null } = {}) {
  const seen = { applied: [], sent: [], previewed: [], shown: [], opened: [], panes: [] };
  let changed;
  const workspace = {
    onChange: (listener) => { changed = listener; },
    apply: (intent) => seen.applied.push(intent),
    mainSheet: () => ({ exports: { rows: [{ id: 'r1', path: '/d/a.gif' }, { id: 'r2', path: null }] } }),
    previewSheet: () => ({ clip }),
  };
  const bridge = new Bridge({
    workspace,
    windows: {
      sendMain: (sheet) => seen.sent.push(sheet),
      sendPreview: (sheet) => seen.previewed.push(sheet),
      openPreview: (shape) => seen.opened.push(shape),
      keepPanes: (sizes) => seen.panes.push(sizes),
    },
    chooseFile: async () => chosen, showFile: (path) => seen.shown.push(path),
  });
  return { bridge, seen, change: () => changed() };
}

test('a known intent reaches the workspace, and each change sends a sheet', async () => {
  const { bridge, seen, change } = setUp();
  const intent = { type: 'addClip', name: 'Jump', square: { x: 0, y: 0, width: 0.5, height: 0.5 }, start: 2 };
  assert.equal(await bridge.receive(intent), true);
  assert.deepEqual(seen.applied, [intent]);
  change();
  await bridge.receive({ type: 'ready' });
  assert.equal(seen.sent.length, 2);
  assert.deepEqual(seen.previewed, [{ clip: null, plays: 0 }, { clip: null, plays: 0 }]);
});

test('opening the preview selects the clip first, and gives its shape', async () => {
  const { bridge, seen } = setUp({ clip: { shape: { width: 200, height: 400 } } });
  assert.equal(await bridge.receive({ type: 'openPreview', id: 'clip-2' }), true);
  assert.deepEqual(seen.applied, [{ type: 'selectClip', id: 'clip-2' }]);
  assert.deepEqual(seen.opened, [{ width: 200, height: 400 }]);
  assert.equal(await bridge.receive({ type: 'openPreview' }), false);
  await bridge.receive({ type: 'openPreview', id: 'clip-2' });
  // Each press is told apart, so that a finished preview starts again.
  assert.deepEqual(seen.previewed.map(({ plays }) => plays), [1, 2]);
});

test('play on a clip that is gone opens nothing', async () => {
  const { bridge, seen } = setUp();
  await bridge.receive({ type: 'openPreview', id: 'clip-2' });
  assert.deepEqual(seen.opened, []);
});

test('unknown intents and wrong values are refused', async () => {
  const { bridge, seen } = setUp();
  const refused = [
    null, 'open', {}, { type: 'quit' }, { type: 'toString' }, { type: '__proto__' },
    { type: 'startExport', existing: 'delete' }, { type: 'exportStill', id: 'a' }, { type: 'exportStill', id: 'a', time: NaN }, { type: 'startExport', id: 'a', destination: 4 }, { type: 'selectClip' }, { type: 'selectClip', id: 4 }, { type: 'selectClip', id: 'a', more: 1 },
    { type: 'moveClip', id: 'a', start: NaN }, { type: 'includeClip', id: 'a', included: 'yes' },
    { type: 'reshapeClip', id: 'a', square: { x: 0, y: 0, width: 1 } }, { type: 'reshapeClip', id: 'a', square: null },
    { type: 'setTarget', id: 'a', destination: 'x', format: 'exe', on: true },
  ];
  for (const message of refused) assert.equal(await bridge.receive(message), false, JSON.stringify(message));
  assert.deepEqual(seen.applied, []);
});

test('a width is a number or null', async () => {
  const { bridge } = setUp();
  const intent = { type: 'setWidth', id: 'a', destination: 'x' };
  for (const width of [524, null]) assert.equal(await bridge.receive({ ...intent, width }), true);
  for (const width of ['524', NaN, undefined]) assert.equal(await bridge.receive({ ...intent, width }), false);
});

test('a quality is null or a whole step from 1 to 12', async () => {
  const { bridge } = setUp();
  const intent = { type: 'setQuality', id: 'a', destination: 'x' };
  for (const quality of [1, 12, null]) assert.equal(await bridge.receive({ ...intent, quality }), true);
  for (const quality of [0, 13, 2.5, '3', undefined]) assert.equal(await bridge.receive({ ...intent, quality }), false);
});

test('a loop takes only its own values', async () => {
  const { bridge } = setUp();
  const intent = { type: 'setLoop', id: 'a', plays: 3, direction: 'bounce' };
  assert.equal(await bridge.receive(intent), true);
  for (const changes of [{ plays: 4 }, { plays: '3' }, { direction: 'back' }]) {
    assert.equal(await bridge.receive({ ...intent, ...changes }), false);
  }
});

test('choosing a file opens it, and choosing none does nothing', async () => {
  const some = setUp({ chosen: '/a.mp4' });
  await some.bridge.receive({ type: 'chooseRecording' });
  assert.deepEqual(some.seen.applied, [{ type: 'open', path: '/a.mp4' }]);
  const none = setUp();
  await none.bridge.receive({ type: 'chooseRecording' });
  assert.deepEqual(none.seen.applied, []);
});

test('Finder shows only a file the export list made', async () => {
  const { bridge, seen } = setUp();
  for (const row of ['r1', 'r2', '/etc/passwd']) await bridge.receive({ type: 'showExport', row });
  assert.deepEqual(seen.shown, ['/d/a.gif']);
});

test('the project intents take an id and a name, and nothing else', async () => {
  const { bridge, seen } = setUp();
  const known = [{ type: 'openProject', id: 'a' }, { type: 'newProject' }, { type: 'newProject', id: 'a' }, { type: 'renameProject', id: 'a', name: 'B' },
    { type: 'removeProject', id: 'a' }, { type: 'showProjects' }];
  for (const message of known) assert.equal(await bridge.receive(message), true, message.type);
  assert.deepEqual(seen.applied, known);
  for (const message of [{ type: 'openProject' }, { type: 'renameProject', id: 'a', name: '' }, { type: 'showProjects', path: '/a' },
    { type: 'newProject', id: 4 }, { type: 'relinkProject', id: 'a', path: '/a.mp4' }]) {
    assert.equal(await bridge.receive(message), false);
  }
});

test('a moved recording is chosen in the file picker, and a page cannot name it itself', async () => {
  const some = setUp({ chosen: '/b.mp4' });
  assert.equal(await some.bridge.receive({ type: 'findRecording', id: 'a' }), true);
  assert.deepEqual(some.seen.applied, [{ type: 'relinkProject', id: 'a', path: '/b.mp4' }]);
  assert.equal(await some.bridge.receive({ type: 'findRecording', id: 'a', path: '/x.mp4' }), false);
  const none = setUp();
  await none.bridge.receive({ type: 'findRecording', id: 'a' });
  assert.deepEqual(none.seen.applied, []);
});

test('a shape is one of the ready-made ones, or null to unlock', async () => {
  const { bridge } = setUp();
  const intent = { type: 'setShape', id: 'a' };
  for (const shape of ['vertical', 'itch-cover', null]) assert.equal(await bridge.receive({ ...intent, shape }), true);
  for (const shape of ['oval', 4, undefined]) assert.equal(await bridge.receive({ ...intent, shape }), false);
  const add = { type: 'addClip', name: 'A', square: { x: 0, y: 0, width: 1, height: 1 }, start: 0 };
  assert.equal(await bridge.receive({ ...add, shape: 'square' }), true);
  assert.equal(await bridge.receive({ ...add, shape: 'oval' }), false);
});

test('the game and saved square intents take their own values only', async () => {
  const { bridge } = setUp();
  const known = [{ type: 'setGame', name: 'Tower' }, { type: 'saveSquare', id: 'clip-1' }, { type: 'removeSquare', square: 'a' },
    { type: 'addSaved', square: 'a', start: 2 }];
  for (const message of known) assert.equal(await bridge.receive(message), true, message.type);
  for (const message of [{ type: 'setGame', name: '' }, { type: 'saveSquare' }, { type: 'removeSquare', square: 4 }, { type: 'addSaved', square: 'a' }]) {
    assert.equal(await bridge.receive(message), false);
  }
});

test('sizes of the window areas go to the windows, not the workspace', async () => {
  const { bridge, seen } = setUp();
  const sizes = { side: 400, timeline: null, exports: 120.5 };
  assert.equal(await bridge.receive({ type: 'setPanes', ...sizes }), true);
  assert.deepEqual(seen.panes, [sizes]);
  for (const side of [0, '400', NaN, undefined]) assert.equal(await bridge.receive({ type: 'setPanes', ...sizes, side }), false);
  assert.deepEqual(seen.applied, []);
});
