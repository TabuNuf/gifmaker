// Makes every file of every included clip, one at a time, in clip order then target order.
//
// Output, given to ExportRun:
//   place(file, folder, name) -> Promise<path>: puts the finished file in `folder`, under `name` or the
//   next free one; `folder` is the project's name, `name` like `boss-x.gif`.
import { tooLongToBounce } from '../clips/index.js';
import { findDestination } from '../destinations/index.js';
import { fileName, folderName } from './names.js';

export class ExportRun {
  #recording;
  #folder;
  #fitSearch;
  #output;
  #onChange;
  #queue;
  #abort = new AbortController();
  #done = null;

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
          destination: target.destination,
          format: target.format,
          state: 'waiting',
          bytes: null,
          limit: findDestination(target.destination).bytes[target.format],
          path: null,
          reason: null,
        },
      })));
  }

  rows() {
    return this.#queue.map(({ row }) => ({ ...row }));
  }

  // Resolves when every row is settled. A second call gives the same run.
  start() {
    this.#done ??= this.#run();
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

  async #run() {
    for (const item of this.#queue) {
      if (item.row.state !== 'waiting') continue;
      this.#set(item.row, { state: 'working' });
      this.#set(item.row, await this.#make(item));
    }
  }

  async #make({ clip, target }) {
    const { signal } = this.#abort;
    try {
      // A listener may have cancelled when the row turned to working.
      signal.throwIfAborted();
      if (tooLongToBounce(clip)) return { state: 'failed', reason: 'loop.tooLong' };
      const result = await this.#fitSearch.run({ recording: this.#recording, clip, target, signal });
      signal.throwIfAborted();
      if (result.reason) return { state: 'failed', reason: result.reason };
      if (!result.fits) return { state: 'doesNotFit', bytes: result.bytes };
      const name = fileName(clip.name, target.destination, target.format);
      const path = await this.#output.place(result.file, this.#folder, name);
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
