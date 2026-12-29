import assert from 'node:assert/strict';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { GamesFile, JsonStore } from '../src/adapters/store/index.js';
import { ProjectLibrary } from '../src/domain/projects/index.js';
import { counters } from './support/memoryStore.js';
import { scratchFolder } from './support/scratch.js';

const recording = { path: '/v/a.mp4', width: 640, height: 360, seconds: 9, framesPerSecond: 30, hasSound: false };
const clip = { id: 'clip-1', name: 'Jump', square: { x: 0, y: 0, width: 1, height: 1 }, shape: null, start: 1, end: 4, targets: [], loop: { plays: 0, direction: 'forward' }, included: true };

async function setUp(t) {
  const data = await scratchFolder(t);
  const store = new JsonStore({ folder: data });
  return { store, folder: join(data, 'projects'), library: new ProjectLibrary({ store, ...counters() }) };
}

test('a project saved and opened again gives the same clips, one file each', async (t) => {
  const { library, folder } = await setUp(t);
  assert.deepEqual(await library.list(), []);
  const project = await library.create(recording);
  await library.save({ ...project, clips: [clip] });
  await library.save({ ...project, clips: [clip] });
  assert.deepEqual((await library.open(project.id)).clips, [clip]);
  assert.deepEqual(await readdir(folder), ['p1.json']);
});

test('a broken or newer file is skipped, left in place and never written or deleted', async (t) => {
  const { library, store, folder } = await setUp(t);
  await library.save(await library.create(recording));
  await mkdir(folder, { recursive: true });
  const files = { 'broken.json': '{ not', 'newer.json': JSON.stringify({ version: 2, id: 'newer' }), 'list.json': '[]' };
  for (const [name, text] of Object.entries(files)) await writeFile(join(folder, name), text);
  assert.deepEqual((await library.list()).map(({ id }) => id), ['p1']);
  for (const [name, text] of Object.entries(files)) {
    const id = name.slice(0, -5);
    await assert.rejects(store.saveProject({ version: 1, id }), { key: 'project.foreign' });
    await assert.rejects(store.removeProject(id), { key: 'project.foreign' });
    assert.equal(await readFile(join(folder, name), 'utf8'), text);
  }
  assert.equal((await readdir(folder)).length, 4);
});

test('an id that could leave the folder is refused', async (t) => {
  const { store } = await setUp(t);
  for (const id of ['../a', 'a/b', '', '.', 7]) {
    await assert.rejects(store.saveProject({ version: 1, id }), RangeError);
    await assert.rejects(store.loadProject(id), RangeError);
    await assert.rejects(store.removeProject(id), RangeError);
  }
});

test('the games file is written whole, and one that cannot be read or is newer is left as it is', async (t) => {
  const data = await scratchFolder(t);
  const games = new GamesFile({ folder: data });
  assert.equal(await games.load(), null);
  await games.save({ version: 1, last: null, games: [] });
  assert.deepEqual(await games.load(), { version: 1, last: null, games: [] });
  assert.deepEqual(await readdir(data), ['games.json']);
  for (const text of ['{ not', JSON.stringify({ version: 2, games: [] })]) {
    await writeFile(join(data, 'games.json'), text);
    await assert.rejects(games.load());
    await assert.rejects(games.save({ version: 1, last: null, games: [] }));
    assert.equal(await readFile(join(data, 'games.json'), 'utf8'), text);
  }
});
