// Adapter: one JSON file per project, one for the games and one for the window's sizes, written whole or not at all.
import { readdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { writeWhole } from './writeWhole.js';

export { GamesFile } from './gamesFile.js';
export { PanesFile } from './panesFile.js';

const ID = /^[A-Za-z0-9-]+$/;
const VERSION = 1;

const parse = (text) => {
  try {
    const value = JSON.parse(text);
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
};

export class JsonStore {
  #folder;

  constructor({ folder }) {
    this.#folder = join(folder, 'projects');
  }

  async listProjects() {
    const names = await readdir(this.#folder).catch((error) => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
    const ids = names.filter((name) => name.endsWith('.json')).map((name) => name.slice(0, -5)).filter((id) => ID.test(id));
    return (await Promise.all(ids.map((id) => this.loadProject(id)))).filter(Boolean);
  }

  // Null for a file that is missing, cannot be read or belongs to another id. It stays where it is.
  async loadProject(id) {
    const file = this.#file(id);
    const data = parse(await readFile(file, 'utf8').catch(() => ''));
    return data?.id === id ? data : null;
  }

  async saveProject(project) {
    const file = this.#file(project.id);
    await this.#guard(file);
    await writeWhole(file, JSON.stringify(project, null, 2));
  }

  async removeProject(id) {
    const file = this.#file(id);
    await this.#guard(file);
    await rm(file, { force: true });
  }

  #file(id) {
    if (typeof id !== 'string' || !ID.test(id)) throw new RangeError('store.id');
    return join(this.#folder, `${id}.json`);
  }

  // A file that cannot be read, or from a newer version, is never replaced or deleted.
  async #guard(file) {
    const text = await readFile(file, 'utf8').catch((error) => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
    if (text !== null && parse(text)?.version !== VERSION) {
      throw Object.assign(new Error('project.foreign'), { key: 'project.foreign' });
    }
  }
}
