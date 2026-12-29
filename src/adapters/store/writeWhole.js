// Writes a file whole under a temporary name and then renames it, so no half of it is ever read.
import { randomUUID } from 'node:crypto';
import { mkdir, open, rename, rm } from 'node:fs/promises';
import { dirname } from 'node:path';

export async function writeWhole(file, text) {
  await mkdir(dirname(file), { recursive: true });
  const working = `${file}.${randomUUID()}.tmp`;
  try {
    const handle = await open(working, 'wx');
    try {
      await handle.writeFile(text);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(working, file);
  } finally {
    await rm(working, { force: true });
  }
}
