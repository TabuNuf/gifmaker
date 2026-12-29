// The games and their saved squares, all in one file.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { writeWhole } from './writeWhole.js';

const VERSION = 1;

export class GamesFile {
  #file;

  constructor({ folder }) {
    this.#file = join(folder, 'games.json');
  }

  // Null when there is none. A file that cannot be read, or from a newer version, is an error.
  async load() {
    const text = await readFile(this.#file, 'utf8').catch((error) => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
    if (text === null) return null;
    const data = JSON.parse(text);
    if (data?.version !== VERSION) throw Object.assign(new Error('games.foreign'), { key: 'games.foreign' });
    return data;
  }

  // A file that load would refuse is never replaced.
  async save(data) {
    await this.load();
    await writeWhole(this.#file, JSON.stringify(data, null, 2));
  }
}
