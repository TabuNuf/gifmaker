import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { readRange, RecordingProtocol } from '../src/shell/recordingProtocol/index.js';
import { scratchFolder } from './support/scratch.js';

async function setUp(t) {
  const path = join(await scratchFolder(t), 'a.mp4');
  await writeFile(path, '0123456789');
  const protocol = new RecordingProtocol({
    fileFor: (id) => (id === '7' ? path : null),
    resultFor: (id) => ({ r1: { path, format: 'gif' }, r2: { path, format: 'mp4' }, r3: { path: `${path}.gone`, format: 'gif' } })[id] ?? null,
  });
  return (url, range) => protocol.answer(new Request(url, { headers: range ? { range } : {} }));
}

test('the open recording is served whole or in a range', async (t) => {
  const ask = await setUp(t);
  const whole = await ask('recording://open/7');
  assert.deepEqual([whole.status, await whole.text()], [200, '0123456789']);
  const part = await ask('recording://open/7', 'bytes=2-4');
  assert.deepEqual([part.status, part.headers.get('content-range'), await part.text()], [206, 'bytes 2-4/10', '234']);
  assert.equal(await (await ask('recording://open/7', 'bytes=8-')).text(), '89');
  assert.equal((await ask('recording://open/7', 'bytes=10-')).status, 416);
});

test('a result is served by its id, with its type, whole or in a range', async (t) => {
  const ask = await setUp(t);
  const gif = await ask('recording://result/r1');
  assert.deepEqual([gif.status, gif.headers.get('content-type'), await gif.text()], [200, 'image/gif', '0123456789']);
  const part = await ask('recording://result/r2', 'bytes=2-4');
  assert.deepEqual([part.status, part.headers.get('content-type'), await part.text()], [206, 'video/mp4', '234']);
  for (const url of ['recording://result/r3', 'recording://result/r4', 'recording://result/7', 'recording://result/', 'recording://open/r1']) {
    assert.equal((await ask(url)).status, 404, url);
  }
});

test('any other file is refused', async (t) => {
  const ask = await setUp(t);
  for (const url of ['recording://open/6', 'recording://open/etc/passwd', 'recording://open/..%2F..%2Fetc%2Fpasswd', 'recording://other/7', 'recording://open/']) {
    assert.equal((await ask(url)).status, 404, url);
  }
});

test('ranges are read as browsers send them', () => {
  assert.equal(readRange(null, 10), undefined);
  assert.deepEqual(readRange('bytes=-3', 10), { first: 7, last: 9 });
  assert.deepEqual(readRange('bytes=0-99', 10), { first: 0, last: 9 });
  assert.equal(readRange('bytes=-', 10), null);
  assert.equal(readRange('bytes=5-2', 10), null);
});
