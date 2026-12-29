// One JSON file with a version number. One that cannot be read, or from a newer version, is never replaced.
import { readFile } from 'node:fs/promises';
import { writeWhole } from './writeWhole.js';

const VERSION = 1;

export class VersionedFile {
  #file;
  #foreign;

  // `foreign` is the error's key for a file of another version.
  constructor({ file, foreign }) {
    this.#file = file;
    this.#foreign = foreign;
  }

  // Null when there is none. A file that cannot be read, or from a newer version, is an error.
  async load() {
    const text = await readFile(this.#file, 'utf8').catch((error) => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
    if (text === null) return null;
    const data = JSON.parse(text);
    if (data?.version !== VERSION) throw Object.assign(new Error(this.#foreign), { key: this.#foreign });
    return data;
  }

  // A file that load would refuse is never replaced.
  async save(data) {
    await this.load();
    await writeWhole(this.#file, JSON.stringify(data, null, 2));
  }
}
