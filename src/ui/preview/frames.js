// The frames of a forward pass, kept small so that the clip can be shown backwards.
export const KEPT_PER_SECOND = 25;
// How many slots a missing frame may borrow from.
const REACH = 2;

export const keptRate = (framesPerSecond) => Math.min(KEPT_PER_SECOND, framesPerSecond);
export const slotAt = (seconds, rate) => Math.max(0, Math.floor(seconds * rate + 1e-6));

// One bitmap per slot of time. Every bitmap that is dropped is closed.
export function createFrames() {
  const kept = new Map();
  let round = 0;

  return {
    // `take` makes the bitmap; it is asked only for a slot that has none.
    keep(slot, take) {
      if (kept.has(slot)) return;
      kept.set(slot, null);
      const asked = round;
      take().then((bitmap) => {
        if (asked === round) kept.set(slot, bitmap);
        else bitmap.close();
      }, () => { if (asked === round) kept.delete(slot); });
    },
    near(slot) {
      for (let at = slot; at >= slot - REACH; at -= 1) if (kept.get(at)) return kept.get(at);
      return null;
    },
    clear() {
      round += 1;
      for (const bitmap of kept.values()) bitmap?.close();
      kept.clear();
    },
  };
}
