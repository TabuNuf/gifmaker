// Sums with times and frames. No page needed, so they are tested on their own.
const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

export function formatTime(seconds) {
  const hundredths = Math.floor(Math.max(seconds, 0) * 100 + 1e-6);
  const minutes = Math.floor(hundredths / 6000);
  const rest = ((hundredths % 6000) / 100).toFixed(2).padStart(5, '0');
  return `${minutes}:${rest}`;
}

// The time `frames` frames away, in the middle of that frame so the neighbour never shows.
export function stepTime(time, { framesPerSecond, seconds }, frames) {
  const count = Math.max(Math.floor(seconds * framesPerSecond + 1e-6), 1);
  const now = clamp(Math.floor(time * framesPerSecond + 1e-6), 0, count - 1);
  return Math.min((clamp(now + frames, 0, count - 1) + 0.5) / framesPerSecond, seconds);
}
