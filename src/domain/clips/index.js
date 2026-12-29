// The clips of one recording. Commands that would break a rule are clamped, and callers only get copies.
import { fitWithin, keepInside, reshapeTo, shapeOf, toPixels } from '../geometry/index.js';
import { destinations, findDestination, outputSize } from '../destinations/index.js';

export const NEW_SECONDS = 5;
export const MIN_SECONDS = 0.5;
export const MIN_WIDTH = 64;
// A clip played back and forth is held whole in memory to be turned around.
export const MAX_BOUNCE_SECONDS = 15;
// The steps a GIF's quality can be chosen from: one for each step of the ladder.
export const QUALITY_STEPS = 12;
const PLAYS = [0, 1, 2, 3, 5];
const DIRECTIONS = ['forward', 'bounce'];

// How long one play lasts: there and back counts both ways.
export const playedSeconds = ({ start, end, loop }) => (end - start) * (loop?.direction === 'bounce' ? 2 : 1);
export const tooLongToBounce = ({ start, end, loop }) => loop?.direction === 'bounce' && end - start > MAX_BOUNCE_SECONDS + 1e-9;

const isQuality = (value) => Number.isInteger(value) && value >= 1 && value <= QUALITY_STEPS;
const clamp = (value, low, high) => Math.min(Math.max(value, low), high);
const fail = (key) => Object.assign(new RangeError(key), { key });
const rank = (target) => {
  const row = findDestination(target.destination);
  return destinations.indexOf(row) * 2 + row.formats.indexOf(target.format);
};
const copy = (clip) => ({ ...clip, square: { ...clip.square }, loop: { ...clip.loop }, targets: clip.targets.map((target) => ({ ...target })) });

// False when a rule refused it.
function unlessBroken(act) {
  try {
    act();
    return true;
  } catch (error) {
    if (error instanceof RangeError) return false;
    throw error;
  }
}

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

  add(name, square, start, shape = null) {
    if (shape !== null && !shapeOf(shape)) throw fail('clips.shape');
    const from = clamp(time(start), 0, this.#latestStart());
    const clip = {
      id: this.#nextId(),
      name,
      square: this.#fitted(square, shape),
      shape,
      start: from,
      end: Math.min(from + NEW_SECONDS, this.#recording.seconds),
      targets: [],
      loop: { plays: 0, direction: 'forward' },
      included: true,
    };
    this.#clips.push(clip);
    return copy(clip);
  }

  // Saved clips come back through the rules of new ones. A clip without a usable id, name, square
  // or times is left out; a target or loop that breaks a rule is left out of its clip.
  restore(saved) {
    for (const each of saved) {
      const number = /^clip-([1-9]\d{0,8})$/.exec(each?.id)?.[1];
      if (!number) continue;
      this.#made = Math.max(this.#made, Number(number));
      if (this.#clips.some(({ id }) => id === each.id)) continue;
      if (!unlessBroken(() => this.#clips.push(this.#saved(each)))) continue;
      unlessBroken(() => this.setLoop(each.id, each.loop ?? {}));
      for (const target of Array.isArray(each.targets) ? each.targets : []) {
        unlessBroken(() => this.#restoreTarget(each.id, target));
      }
    }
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
    return this.#change(id, (clip) => ({ square: this.#fitted(square, clip.shape) }));
  }

  // Locks the square to a shape, as large as it was. Null unlocks it where it stands.
  setShape(id, shape) {
    return this.#change(id, (clip) => {
      if (shape !== null && !shapeOf(shape)) throw fail('clips.shape');
      return { shape, square: shape === null ? clip.square : reshapeTo(clip.square, shapeOf(shape), this.#recording) };
    });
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
      // One width per destination: a format ticked later takes the other's.
      const widthOf = (row) => targets.find((each) => each.destination === row.id && each.width != null)?.width ?? null;
      const chosen = new Map(targets.map(({ destination, format, sound, quality }) => {
        const row = findDestination(destination);
        if (!row.formats.includes(format)) throw fail('clips.format');
        const tick = format === 'mp4' && this.#recording.hasSound && (sound ?? row.soundStartsOn);
        const step = format === 'gif' && isQuality(quality) ? quality : null;
        return [`${row.id} ${format}`, { destination: row.id, format, sound: Boolean(tick), width: widthOf(row), quality: step }];
      }));
      return { targets: [...chosen.values()].sort((a, b) => rank(a) - rank(b)) };
    });
  }

  // Both formats of the destination get it. Null, or the full width and more, means the full size.
  setWidth(id, destination, width) {
    return this.#change(id, (clip) => {
      if (width !== null && !Number.isFinite(width)) throw fail('clips.width');
      const theirs = clip.targets.filter((target) => target.destination === destination);
      const crop = toPixels(clip.square, this.#recording);
      const full = Math.max(0, ...theirs.map(({ format }) => outputSize(destination, format, crop).width));
      const even = width === null ? null : Math.max(2 * Math.round(width / 2), MIN_WIDTH);
      const next = even === null || even >= full ? null : even;
      return { targets: clip.targets.map((target) => (target.destination === destination ? { ...target, width: next } : target)) };
    });
  }

  // Only a GIF has a quality to choose. Null is Automatic.
  setQuality(id, destination, quality) {
    return this.#change(id, (clip) => {
      if (quality !== null && !isQuality(quality)) throw fail('clips.quality');
      const chosen = (target) => target.destination === destination && target.format === 'gif';
      return { targets: clip.targets.map((target) => (chosen(target) ? { ...target, quality } : target)) };
    });
  }

  // `plays` 0 is forever.
  setLoop(id, { plays, direction }) {
    return this.#change(id, () => {
      if (!PLAYS.includes(plays) || !DIRECTIONS.includes(direction)) throw fail('clips.loop');
      return { loop: { plays, direction } };
    });
  }

  include(id, included) {
    return this.#change(id, () => ({ included: Boolean(included) }));
  }

  #saved({ id, name, square, shape, start, end, included }) {
    if (typeof name !== 'string' || name === '') throw fail('clips.name');
    if (!['x', 'y', 'width', 'height'].every((side) => Number.isFinite(square?.[side]))) throw fail('clips.square');
    const from = clamp(time(start), 0, this.#latestStart());
    const locked = shapeOf(shape)?.id ?? null;
    return {
      id,
      name,
      square: this.#fitted(square, locked),
      shape: locked,
      start: from,
      end: clamp(time(end), Math.min(from + MIN_SECONDS, this.#recording.seconds), this.#recording.seconds),
      targets: [],
      loop: { plays: 0, direction: 'forward' },
      included: included !== false,
    };
  }

  // A chosen width stays as saved, even where the square is narrower by now.
  #restoreTarget(id, target) {
    const { destination, format, sound, width, quality } = target ?? {};
    const kept = Number.isFinite(width) ? Math.max(2 * Math.round(width / 2), MIN_WIDTH) : null;
    const tick = typeof sound === 'boolean' ? sound : undefined;
    this.setTargets(id, [...this.#find(id).targets, { destination, format, sound: tick, width: kept, quality }]);
  }

  #fitted(square, shape) {
    return shape === null ? keepInside(square, this.#recording) : fitWithin(square, shapeOf(shape), this.#recording);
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
