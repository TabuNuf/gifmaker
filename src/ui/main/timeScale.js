// Sums between times and places on the timeline. A share is a time's place as part of the view's width.
export const MIN_SECONDS = 0.5;
const STEPS = [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600];
const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

// Under 0 or over 1 when the time is out of view.
export const share = (time, { from, span }) => (time - from) / span;

export const timeAt = (x, width, { from, span }) => from + clamp(x / (width || 1), 0, 1) * span;

export const formatLength = (seconds) => `${seconds.toFixed(1)} s`;

export const tickStep = (span, width, gap = 70) => STEPS.find((each) => (each / span) * width >= gap) ?? STEPS.at(-1);

// The times to mark in view, far enough apart for their labels.
export function ticks({ from, span }, width, gap) {
  const step = tickStep(span, width, gap);
  const first = Math.ceil(from / step - 1e-9);
  const last = Math.floor((from + span) / step + 1e-9);
  return Array.from({ length: last - first + 1 }, (unused, i) => (first + i) * step);
}

// A bar after being dragged by `delta` seconds. `part` is 'move', 'start' or 'end'.
export function dragBar({ start, end }, part, delta, seconds) {
  if (part === 'start') return { start: clamp(start + delta, 0, Math.max(end - MIN_SECONDS, 0)), end };
  if (part === 'end') return { start, end: clamp(end + delta, Math.min(start + MIN_SECONDS, seconds), seconds) };
  const length = end - start;
  const from = clamp(start + delta, 0, seconds - length);
  return { start: from, end: from + length };
}
