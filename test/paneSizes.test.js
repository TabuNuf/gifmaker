import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PaneSizes } from '../src/shell/windows/paneSizes.js';

const none = { side: null, timeline: null, exports: null };

function setUp(load = async () => null) {
  const saved = [];
  return { saved, panes: new PaneSizes({ store: { load, save: async (data) => { saved.push(data); } } }) };
}

test('sizes are kept, and are back when they are loaded', async () => {
  const { panes, saved } = setUp();
  await panes.load();
  assert.deepEqual(panes.sizes(), none);
  panes.keep({ side: 400, timeline: 200, exports: null });
  await panes.settled();
  assert.deepEqual(saved, [{ version: 1, side: 400, timeline: 200, exports: null }]);
  const next = setUp(async () => saved[0]);
  await next.panes.load();
  assert.deepEqual(next.panes.sizes(), { side: 400, timeline: 200, exports: null });
});

test('a size that is no size leaves the area as usual', async () => {
  const { panes } = setUp(async () => ({ version: 1, side: '400', timeline: -5, exports: 1e9, more: 3 }));
  await panes.load();
  assert.deepEqual(panes.sizes(), none);
});

test('a file that cannot be read opens the window as usual', async () => {
  const { panes } = setUp(async () => { throw new Error('unreadable'); });
  await panes.load();
  assert.deepEqual(panes.sizes(), none);
});
