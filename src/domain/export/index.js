// Makes every file of every included clip, one at a time, in clip order then target order.
//
// Output, given to ExportRun:
//   taken(folder, names) -> Promise<Map>: the path of each name that already has a file.
//   place(file, folder, name, { overwrite }) -> Promise<path>: puts the finished file in `folder`, under
//   `name`, or the next free one unless it may overwrite; `folder` is the project's name, `name` like
//   `boss-x.gif`.
import { tooLongToBounce } from '../clips/index.js';
import { findDestination } from '../destinations/index.js';
import { fileName, folderName, tellApart } from './names.js';

export { StillRun } from './still.js';

export class ExportRun {
  #recording;
  #folder;
  #fitSearch;
  #output;
  #onChange;
  #queue;
  #abort = new AbortController();
  #done = null;
  #taken = new Map();

  // `clips` are plain clips, copied so that later edits do not reach this run.
  constructor({ recording, folder, clips, fitSearch, output, onChange = () => {} }) {
    this.#recording = recording;
    this.#folder = folderName(folder);
    this.#fitSearch = fitSearch;
    this.#output = output;
    this.#onChange = onChange;
    this.#queue = structuredClone(clips)
      .filter((clip) => clip.included)
      .flatMap((clip) => clip.targets.map((target) => ({
        clip,
        target,
        row: {
          id: `${clip.id} ${target.destination} ${target.format}`,
          clip: clip.id,
          name: clip.name,
          destination: target.destination,
          format: target.format,
          state: 'waiting',
          bytes: null,
          limit: findDestination(target.destination).bytes[target.format],
          path: null,
          reason: null,
        },
      })));
    const names = tellApart(this.#queue.map(({ clip, target }) => fileName(clip.name, target.destination, target.format)));
    this.#queue.forEach((item, i) => { item.file = names[i]; });
  }

  rows() {
    return this.#queue.map(({ row }) => ({ ...row }));
  }

  // How many of its files are already there. Looked up again by every call, until the run starts.
  async countTaken() {
    this.#taken = await this.#output.taken(this.#folder, this.#queue.map(({ file }) => file));
    return this.#taken.size;
  }

  // Resolves when every row is settled. A second call gives the same run.
  // `existing` is for the files `countTaken` found: 'overwrite', 'skip', or null to number the new ones.
  start({ existing = null } = {}) {
    this.#done ??= this.#run(existing);
    return this.#done;
  }

  // Aborts the running file and drops the waiting ones; finished files stay.
  cancel() {
    this.#abort.abort();
    for (const { row } of this.#queue) {
      if (row.state === 'waiting') row.state = 'cancelled';
    }
    this.#changed();
  }

  async #run(existing) {
    if (existing === 'skip') this.#skipTaken();
    for (const item of this.#queue) {
      if (item.row.state !== 'waiting') continue;
      this.#set(item.row, { state: 'working' });
      this.#set(item.row, await this.#make(item, existing === 'overwrite' && this.#taken.has(item.file)));
    }
  }

  #skipTaken() {
    const there = this.#queue.filter(({ file, row }) => row.state === 'waiting' && this.#taken.has(file));
    for (const { file, row } of there) Object.assign(row, { state: 'skipped', path: this.#taken.get(file) });
    if (there.length > 0) this.#changed();
  }

  async #make({ clip, target, file }, overwrite) {
    const { signal } = this.#abort;
    try {
      // A listener may have cancelled when the row turned to working.
      signal.throwIfAborted();
      if (tooLongToBounce(clip)) return { state: 'failed', reason: 'loop.tooLong' };
      const result = await this.#fitSearch.run({ recording: this.#recording, clip, target, signal });
      signal.throwIfAborted();
      if (result.reason) return { state: 'failed', reason: result.reason };
      if (!result.fits) return { state: 'doesNotFit', bytes: result.bytes };
      const path = await this.#output.place(result.file, this.#folder, file, { overwrite });
      return { state: 'done', bytes: result.bytes, path };
    } catch (error) {
      if (signal.aborted) return { state: 'cancelled' };
      return { state: 'failed', reason: error?.key ?? 'export.failed' };
    }
  }

  #set(row, changes) {
    Object.assign(row, changes);
    this.#changed();
  }

  #changed() {
    this.#onChange(this.rows());
  }
}
