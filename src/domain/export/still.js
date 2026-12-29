// Makes one PNG: the frame at a time in the recording, cut to a clip's square, in the recording's own pixels.
// It runs, reports and is cancelled like an ExportRun, so the export list shows it the same way.
import { toPixels } from '../geometry/index.js';
import { folderName, stillName } from './names.js';

export class StillRun {
  #recording;
  #folder;
  #square;
  #encoder;
  #output;
  #onChange;
  #row;
  #abort = new AbortController();
  #done = null;

  constructor({ recording, folder, clip, time, encoder, output, onChange = () => {} }) {
    this.#recording = recording;
    this.#folder = folderName(folder);
    this.#square = { ...clip.square };
    this.#encoder = encoder;
    this.#output = output;
    this.#onChange = onChange;
    this.#row = {
      id: `${clip.id} png`,
      clip: clip.id,
      name: clip.name,
      destination: null,
      format: 'png',
      time: Math.min(Math.max(time, 0), recording.seconds),
      state: 'waiting',
      bytes: null,
      limit: null,
      path: null,
      reason: null,
    };
  }

  rows() {
    return [{ ...this.#row }];
  }

  // Resolves when the file is there, or has failed. A second call gives the same run.
  start() {
    this.#done ??= this.#run();
    return this.#done;
  }

  cancel() {
    this.#abort.abort();
    if (this.#row.state === 'waiting') this.#set({ state: 'cancelled' });
  }

  async #run() {
    if (this.#row.state !== 'waiting') return;
    this.#set({ state: 'working' });
    this.#set(await this.#make());
  }

  async #make() {
    const { signal } = this.#abort;
    const { name, time } = this.#row;
    const crop = toPixels(this.#square, this.#recording);
    try {
      const job = { recording: this.#recording, crop, start: time, end: time, format: 'png' };
      const { file, bytes } = await this.#encoder.encode(job, signal);
      signal.throwIfAborted();
      const path = await this.#output.place(file, this.#folder, stillName(name, time));
      return { state: 'done', bytes, path };
    } catch (error) {
      if (signal.aborted) return { state: 'cancelled' };
      return { state: 'failed', reason: error?.key ?? 'export.failed' };
    }
  }

  #set(changes) {
    Object.assign(this.#row, changes);
    this.#onChange(this.rows());
  }
}
