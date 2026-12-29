// Adapter: puts a finished file in Downloads under a name that is free, or over the old file when asked to.
import { randomUUID } from 'node:crypto';
import { constants, copyFile, link, lstat, mkdir, rename, rm } from 'node:fs/promises';
import { join, parse } from 'node:path';

export class DownloadsOutput {
  #downloads;

  constructor({ downloads }) {
    this.#downloads = downloads;
  }

  // A name that cannot be looked at counts as free: placing never replaces a file by itself, and says what is wrong.
  async taken(folder, names) {
    const paths = names.map((name) => [name, join(this.#downloads, folder, name)]);
    const there = await Promise.all(paths.map(([, path]) => lstat(path).then(() => true, () => false)));
    return new Map(paths.filter((each, i) => there[i]));
  }

  // Copies under a hidden temporary name first, so a half file is never seen.
  async place(file, folder, name, { overwrite = false } = {}) {
    const target = join(this.#downloads, folder);
    await mkdir(target, { recursive: true });
    const working = join(target, `.gifmaker-${randomUUID()}`);
    try {
      await copyFile(file, working, constants.COPYFILE_FICLONE);
      if (overwrite) {
        const path = join(target, name);
        await rename(working, path);
        return path;
      }
      return await this.#takeFreeName(working, target, name);
    } finally {
      await rm(working, { force: true });
    }
  }

  // A link fails on a taken name, so even a file that appears meanwhile is never replaced.
  async #takeFreeName(working, target, name) {
    const { name: stem, ext } = parse(name);
    for (let n = 1; ; n += 1) {
      const path = join(target, n === 1 ? name : `${stem} ${n}${ext}`);
      try {
        await link(working, path);
        return path;
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
      }
    }
  }
}
