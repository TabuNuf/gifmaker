// The part of the recording the timeline shows, as { from, span } in seconds. Pure sums.
export const MIN_SPAN = 2;
const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

function view(from, span, seconds) {
  const wide = clamp(span, Math.min(MIN_SPAN, seconds), seconds);
  return { from: clamp(from, 0, seconds - wide), span: wide };
}

export const whole = (seconds) => ({ from: 0, span: seconds });

// A factor over 1 zooms in. `time` keeps its place.
export function zoomAt({ from, span }, factor, time, seconds) {
  const place = (time - from) / span;
  const next = view(0, span / factor, seconds).span;
  return view(time - place * next, next, seconds);
}

export const panBy = ({ from, span }, delta, seconds) => view(from + delta, span, seconds);

// The clip with a quarter of its length free on each side.
export const fitTo = (start, end, seconds) => view(start - (end - start) / 4, (end - start) * 1.5, seconds);

// The part of a bar the view shows, in shares of its width, or null when none of it does.
export function placeBar({ start, end }, { from, span }) {
  const left = (start - from) / span;
  const right = (end - from) / span;
  if (right <= 0 || left >= 1) return null;
  // A hair over the edge is rounding, not a cut.
  const cutStart = left < -1e-9;
  const cutEnd = right > 1 + 1e-9;
  const shownLeft = Math.max(left, 0);
  return { left: shownLeft, width: Math.min(right, 1) - shownLeft, cutStart, cutEnd };
}
