// The clips of one recording. Commands that would break a rule are clamped, and callers only get copies.
import { keepInside } from '../geometry/index.js';
import { destinations, findDestination } from '../destinations/index.js';

export const NEW_SECONDS = 5;
export const MIN_SECONDS = 0.5;

const clamp = (value, low, high) => Math.min(Math.max(value, low), high);
const fail = (key) => Object.assign(new RangeError(key), { key });
const rank = (target) => {
  const row = findDestination(target.destination);
  return destinations.indexOf(row) * 2 + row.formats.indexOf(target.format);
};
const copy = (clip) => ({ ...clip, square: { ...clip.square }, targets: clip.targets.map((target) => ({ ...target })) });

function time(value) {
  if (!Number.isFinite(value)) throw fail('clips.time');
  return value;
}

export class ClipList {
  #recording;
  #clips = [];
  #made = 0;

  constructor(recording) {
    this.#recording = recording;
  }

  clips() {
    return this.#clips.map(copy);
  }

  add(name, square, start) {
    const from = clamp(time(start), 0, this.#latestStart());
    const clip = {
      id: this.#nextId(),
      name,
      square: keepInside(square, this.#recording),
      start: from,
      end: Math.min(from + NEW_SECONDS, this.#recording.seconds),
      targets: [],
      included: true,
    };
    this.#clips.push(clip);
    return copy(clip);
  }

  rename(id, name) {
    return this.#change(id, () => ({ name }));
  }

  // Keeps the length and stops at the recording's ends.
  move(id, start) {
    return this.#change(id, (clip) => {
      const length = clip.end - clip.start;
      const from = clamp(time(start), 0, this.#recording.seconds - length);
      return { start: from, end: from + length };
    });
  }

  // A start dragged alone stops short of the end; otherwise the end gives way.
  trim(id, start, end) {
    return this.#change(id, (clip) => {
      const endHeld = time(end) === clip.end && time(start) !== clip.start;
      const from = clamp(time(start), 0, endHeld ? Math.max(clip.end - MIN_SECONDS, 0) : this.#latestStart());
      const to = clamp(end, Math.min(from + MIN_SECONDS, this.#recording.seconds), this.#recording.seconds);
      return { start: from, end: to };
    });
  }

  reshape(id, square) {
    return this.#change(id, () => ({ square: keepInside(square, this.#recording) }));
  }

  duplicate(id) {
    const clip = { ...copy(this.#find(id)), id: this.#nextId() };
    this.#clips.splice(this.#clips.indexOf(this.#find(id)) + 1, 0, clip);
    return copy(clip);
  }

  remove(id) {
    this.#clips.splice(this.#clips.indexOf(this.#find(id)), 1);
  }

  // One target per destination and format, kept in the table's order. A missing sound tick takes the row's.
  setTargets(id, targets) {
    return this.#change(id, () => {
      const chosen = new Map(targets.map(({ destination, format, sound }) => {
        const row = findDestination(destination);
        if (!row.formats.includes(format)) throw fail('clips.format');
        const tick = format === 'mp4' && this.#recording.hasSound && (sound ?? row.soundStartsOn);
        return [`${row.id} ${format}`, { destination: row.id, format, sound: Boolean(tick) }];
      }));
      return { targets: [...chosen.values()].sort((a, b) => rank(a) - rank(b)) };
    });
  }

  include(id, included) {
    return this.#change(id, () => ({ included: Boolean(included) }));
  }

  #latestStart() {
    return Math.max(this.#recording.seconds - MIN_SECONDS, 0);
  }

  #nextId() {
    this.#made += 1;
    return `clip-${this.#made}`;
  }

  #find(id) {
    const clip = this.#clips.find((each) => each.id === id);
    if (!clip) throw fail('clips.unknown');
    return clip;
  }

  #change(id, changes) {
    const clip = this.#find(id);
    Object.assign(clip, changes(clip));
    return copy(clip);
  }
}
