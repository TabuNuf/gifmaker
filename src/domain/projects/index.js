// The saved projects: make, list, open, rename and delete them. What is read is checked before use.
//
// Store, given to ProjectLibrary:
//   listProjects() -> Promise<object[]>: the content of every file that parses, whatever its version.
//   loadProject(id) -> Promise<object|null>
//   saveProject(project), removeProject(id) -> Promise; both refuse to touch a file they cannot
//   read or one of a newer version.
import { ClipList } from '../clips/index.js';
import { destinations } from '../destinations/index.js';
import { createRecording } from '../recording/index.js';

export const VERSION = 1;
const ID = /^[A-Za-z0-9-]+$/;
const STATES = ['waiting', 'working', 'done', 'doesNotFit', 'failed', 'cancelled', 'skipped'];

const isText = (value) => typeof value === 'string' && value !== '';
const textOrNull = (value) => value === null || isText(value);

// One row of a saved export list, or null. A run does not outlive the app, so its unfinished rows were cancelled.
function exportRow(row) {
  const { id, clip, name, destination, format, time, state, bytes, limit, path, reason } = row ?? {};
  const known = destinations.find((each) => each.id === destination);
  // A PNG goes to no site and has no limit, but it has its time in the recording.
  const still = format === 'png';
  const place = still ? destination === null && limit === null && Number.isFinite(time)
    : known?.formats.includes(format) && Number.isFinite(limit);
  const fine = [id, clip, name].every(isText) && place && STATES.includes(state)
    && (bytes === null || Number.isFinite(bytes)) && textOrNull(path) && textOrNull(reason);
  if (!fine) return null;
  const settled = state === 'waiting' || state === 'working' ? 'cancelled' : state;
  return { id, clip, name, destination, format, ...(still && { time }), state: settled, bytes, limit, path, reason };
}

// The project as this version understands it, or null when it is not one.
function checked(data) {
  if (data?.version !== VERSION || !ID.test(data.id) || !isText(data.name) || !Number.isFinite(data.changed)) return null;
  if (!Array.isArray(data.clips)) return null;
  let recording;
  try {
    recording = createRecording(data.recording);
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
  const clips = new ClipList(recording);
  clips.restore(data.clips);
  const exports = (Array.isArray(data.exports) ? data.exports : []).map(exportRow).filter(Boolean);
  const { id, name, changed } = data;
  const game = isText(data.game) ? data.game : null;
  return { version: VERSION, id, name, recording, game, clips: clips.clips(), exports, changed };
}

const latestFirst = (a, b) => (Number(b.changed) || 0) - (Number(a.changed) || 0);

export class ProjectLibrary {
  #store;
  #now;
  #newId;
  // The last write of each project that has one under way.
  #writes = new Map();

  constructor({ store, now, newId }) {
    this.#store = store;
    this.#now = now;
    this.#newId = newId;
  }

  // The latest changed first.
  async list() {
    await this.settled();
    return (await this.#store.listProjects()).map(checked).filter(Boolean).sort(latestFirst);
  }

  // A new project, not yet saved: `changed` is null until it is.
  async create(recording) {
    const taken = new Set((await this.list()).map(({ name }) => name));
    const file = recording.path.slice(recording.path.lastIndexOf('/') + 1);
    const base = file.slice(0, file.lastIndexOf('.') > 0 ? file.lastIndexOf('.') : file.length);
    let name = base;
    for (let n = 2; taken.has(name); n += 1) name = `${base} ${n}`;
    return { version: VERSION, id: this.#newId(), name, recording, game: null, clips: [], exports: [], changed: null };
  }

  // Null when there is none, or when the latest is one this version cannot read: it is left alone.
  async latestFor(path) {
    await this.settled();
    const [latest] = (await this.#store.listProjects())
      .filter((data) => data?.recording?.path === path).sort(latestFirst);
    return latest ? checked(latest) : null;
  }

  async open(id) {
    await this.#writes.get(id)?.catch(() => {});
    return checked(await this.#store.loadProject(id));
  }

  // Writes the project as it is at this call.
  save(project) {
    const data = structuredClone({ ...project, version: VERSION, changed: this.#now() });
    return this.#after(data.id, () => this.#store.saveProject(data));
  }

  rename(id, name) {
    return this.#rewrite(id, (data) => ({ ...data, name, changed: this.#now() }));
  }

  // Points every project made of the file at `from` to where it is now. Their dates stay.
  async relink(from, to) {
    const theirs = (await this.list()).filter(({ recording }) => recording.path === from);
    await Promise.all(theirs.map(({ id }) => this.#rewrite(id, (data) => (
      { ...data, recording: { ...data.recording, path: to } }))));
  }

  remove(id) {
    return this.#after(id, () => this.#store.removeProject(id));
  }

  // Resolves when nothing is being written.
  async settled() {
    await Promise.allSettled([...this.#writes.values()]);
  }

  // Changes a project's file and keeps the rest of it as it is.
  #rewrite(id, change) {
    return this.#after(id, async () => {
      const data = await this.#store.loadProject(id);
      if (!checked(data)) throw Object.assign(new Error('project.unreadable'), { key: 'project.unreadable' });
      await this.#store.saveProject(change(data));
    });
  }

  // Writes to one project never run at the same time and keep their order.
  #after(id, work) {
    const next = (this.#writes.get(id) ?? Promise.resolve()).catch(() => {}).then(work);
    this.#writes.set(id, next);
    const forget = () => {
      if (this.#writes.get(id) === next) this.#writes.delete(id);
    };
    next.then(forget, forget);
    return next;
  }
}
