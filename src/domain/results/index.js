// The real files of the clips, made in the background one at a time, so their sizes are known
// before an export.
//
// `onChange` hears only of what the work itself does. It is never called from inside want, hold,
// release or clear, so a caller can ask `of` right after any of them.
import { tooLongToBounce } from '../clips/index.js';
import { findDestination } from '../destinations/index.js';
import { FitSearch } from '../fit/index.js';

// The page total counts these files of every included clip.
const PAGE = 'steam-store';
const KEPT = 200;
const SETTLED = ['done', 'doesNotFit', 'failed'];

// What a file is made from. A clip's name is not part of it.
const keyOf = (recording, { square, start, end, loop }, { destination, format, width, sound, quality }) => JSON.stringify([
  recording.path, square.x, square.y, square.width, square.height, start, end, loop.plays, loop.direction,
  destination, format, width ?? null, Boolean(sound), quality ?? null,
]);

const waiting = (target) => ({
  id: null, state: 'waiting', bytes: null, limit: findDestination(target.destination).bytes[target.format],
  step: null, reason: null, file: null, format: target.format,
});

export class Results {
  #fitSearch;
  #onChange;
  #delay;
  #recording = null;
  // The files wanted now, the next to be made first: { key, clip, target }.
  #wanted = [];
  // By key, the latest used last. Holds every wanted file and the settled ones from before.
  #records = new Map();
  #running = null;
  #timer = null;
  #held = false;
  #made = 0;

  constructor({ encoder, onChange = () => {}, delay = 500 }) {
    const background = { encode: (job, signal) => encoder.encode({ ...job, background: true }, signal) };
    this.#fitSearch = new FitSearch({ encoder: background });
    this.#onChange = onChange;
    this.#delay = delay;
  }

  // The selected clip's files, then the Steam store files of the other included clips.
  want({ recording, clips, selected }) {
    const before = this.#signature();
    this.#recording = recording;
    this.#wanted = this.#filesFor(recording, clips, selected);
    if (this.#signature() === before) return;
    this.#keep();
    if (this.#running && !this.#isWanted(this.#running.key)) this.#running.controller.abort();
    this.#wait();
  }

  hold() {
    this.#held = true;
    if (!this.#running) return;
    this.#running.controller.abort();
    const record = this.#records.get(this.#running.key);
    if (record?.state === 'working') record.state = 'waiting';
  }

  // Goes on, and gives what failed another try.
  release() {
    this.#held = false;
    for (const [key, record] of this.#records) {
      if (record.state === 'failed') this.#records.delete(key);
    }
    this.#keep();
    this.#next();
  }

  clear() {
    this.#running?.controller.abort();
    clearTimeout(this.#timer);
    this.#timer = null;
    this.#recording = null;
    this.#wanted = [];
    this.#records.clear();
  }

  // What is known of the file of a clip's target, or null.
  of(clip, target) {
    const record = this.#recording && this.#records.get(keyOf(this.#recording, clip, target));
    if (!record) return null;
    const { id, state, bytes, limit, step, reason } = record;
    return Object.freeze({ id, state, bytes, limit, step, reason });
  }

  // { path, format } of a made file, or null.
  file(id) {
    for (const record of this.#records.values()) {
      if (id && record.id === id) return { path: record.file, format: record.format };
    }
    return null;
  }

  #filesFor(recording, clips, selected) {
    if (!recording) return [];
    const chosen = clips.filter((clip) => clip.id === selected);
    const others = clips.filter((clip) => clip.id !== selected && clip.included);
    const files = [
      ...chosen.flatMap((clip) => clip.targets.map((target) => ({ clip, target }))),
      ...others.flatMap((clip) => clip.targets.filter((target) => target.destination === PAGE)
        .map((target) => ({ clip, target }))),
    ];
    const byKey = new Map();
    for (const { clip, target } of files) {
      const key = keyOf(recording, clip, target);
      if (!tooLongToBounce(clip) && !byKey.has(key)) byKey.set(key, structuredClone({ key, clip, target }));
    }
    return [...byKey.values()];
  }

  #signature() {
    return this.#wanted.map(({ key }) => key).join('\n');
  }

  #isWanted(key) {
    return this.#wanted.some((each) => each.key === key);
  }

  // Unfinished files nobody wants are forgotten, and so are the oldest settled ones over the number kept.
  #keep() {
    for (const [key, record] of this.#records) {
      if (!SETTLED.includes(record.state) && !this.#isWanted(key)) this.#records.delete(key);
    }
    for (const { key, target } of this.#wanted) {
      const record = this.#records.get(key) ?? waiting(target);
      this.#records.delete(key);
      this.#records.set(key, record);
    }
    this.#trim();
  }

  #trim() {
    let over = [...this.#records.values()].filter(({ state }) => SETTLED.includes(state)).length - KEPT;
    for (const [key, record] of this.#records) {
      if (over <= 0) return;
      if (!SETTLED.includes(record.state) || this.#isWanted(key)) continue;
      this.#records.delete(key);
      over -= 1;
    }
  }

  #wait() {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => {
      this.#timer = null;
      this.#next();
    }, this.#delay);
  }

  #next() {
    if (this.#held || this.#running || this.#timer !== null) return;
    const job = this.#wanted.find(({ key }) => this.#records.get(key)?.state === 'waiting');
    if (!job) return;
    const controller = new AbortController();
    this.#running = { key: job.key, controller };
    this.#make(job, controller.signal)
      // A listener that throws must not stop the work or leave a rejection behind.
      .catch(() => {})
      .finally(() => {
        this.#running = null;
        this.#next();
      });
  }

  async #make({ key, clip, target }, signal) {
    // Lets the caller that started this return first.
    await null;
    if (signal.aborted) return;
    this.#records.get(key).state = 'working';
    this.#tell();
    let settled;
    try {
      const result = await this.#fitSearch.run({ recording: this.#recording, clip, target, signal });
      const missed = result.reason ? 'failed' : 'doesNotFit';
      settled = {
        state: result.fits ? 'done' : missed,
        reason: result.reason ?? null,
        bytes: result.bytes,
        step: result.step ?? null,
        file: result.file ?? null,
      };
    } catch (error) {
      settled = { state: 'failed', reason: error?.key ?? 'export.failed' };
    }
    // An aborted file settles nothing: it is waiting again, or forgotten.
    if (signal.aborted) return;
    if (settled.file) settled.id = `r${(this.#made += 1)}`;
    Object.assign(this.#records.get(key), settled);
    this.#trim();
    this.#tell();
  }

  #tell() {
    try {
      this.#onChange();
    } catch {
      // The listener's trouble is not the file's.
    }
  }
}
