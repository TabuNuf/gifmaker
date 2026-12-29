// Sums between times and places on the timeline. A share is a time as part of the whole recording.
export const MIN_SECONDS = 0.5;
const STEPS = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600];
const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

export const share = (time, seconds) => clamp(time / seconds, 0, 1);

export const timeAt = (x, width, seconds) => clamp(x / (width || 1), 0, 1) * seconds;

export const formatLength = (seconds) => `${seconds.toFixed(1)} s`;

// The times to mark, far enough apart for their labels.
export function ticks(seconds, width, gap = 70) {
  const step = STEPS.find((each) => (each / seconds) * width >= gap) ?? STEPS.at(-1);
  return Array.from({ length: Math.floor(seconds / step + 1e-9) + 1 }, (unused, i) => i * step);
}

// A bar after being dragged by `delta` seconds. `part` is 'move', 'start' or 'end'.
export function dragBar({ start, end }, part, delta, seconds) {
  if (part === 'start') return { start: clamp(start + delta, 0, Math.max(end - MIN_SECONDS, 0)), end };
  if (part === 'end') return { start, end: clamp(end + delta, Math.min(start + MIN_SECONDS, seconds), seconds) };
  const length = end - start;
  const from = clamp(start + delta, 0, seconds - length);
  return { start: from, end: from + length };
}
