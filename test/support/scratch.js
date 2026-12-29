// A temporary folder that goes when the test ends.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function scratchFolder(t) {
  const folder = await mkdtemp(join(tmpdir(), 'gifmaker-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  return folder;
}
