import assert from 'node:assert/strict';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { DownloadsOutput } from '../src/adapters/output/index.js';
import { scratchFolder } from './support/scratch.js';

test('a file lands in the recording\'s folder, and a taken name gets a number', async (t) => {
  const folder = await scratchFolder(t);
  const downloads = join(folder, 'Downloads');
  const output = new DownloadsOutput({ downloads });
  const file = join(folder, 'made.gif');
  const paths = [];
  for (const text of ['one', 'two', 'three']) {
    await writeFile(file, text);
    paths.push(await output.place(file, 'Boss fight', 'jump-x.gif'));
  }
  const target = join(downloads, 'Boss fight');
  assert.deepEqual(paths, ['jump-x.gif', 'jump-x 2.gif', 'jump-x 3.gif'].map((name) => join(target, name)));
  assert.deepEqual(await Promise.all(paths.map((path) => readFile(path, 'utf8'))), ['one', 'two', 'three']);
  assert.equal((await readdir(target)).length, 3);
});

test('files placed at once never take each other\'s name', async (t) => {
  const folder = await scratchFolder(t);
  const output = new DownloadsOutput({ downloads: folder });
  const file = join(folder, 'made.gif');
  await writeFile(file, 'x');
  const paths = await Promise.all([1, 2, 3, 4].map(() => output.place(file, 'a', 'b.gif')));
  assert.equal(new Set(paths).size, 4);
});

test('a missing file leaves nothing behind', async (t) => {
  const folder = await scratchFolder(t);
  const output = new DownloadsOutput({ downloads: folder });
  await assert.rejects(output.place(join(folder, 'none.gif'), 'a', 'b.gif'));
  assert.deepEqual(await readdir(join(folder, 'a')), []);
});
