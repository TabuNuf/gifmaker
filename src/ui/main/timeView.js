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

// The clip in the middle, with a quarter of its length free on each side, or more at the closest zoom.
export function fitTo(start, end, seconds) {
  const length = end - start;
  const span = Math.max(length * 1.5, Math.min(MIN_SPAN, seconds));
  return view(start - (span - length) / 2, span, seconds);
}

export const zoomLimits = ({ span }, seconds) => ({
  closest: span <= Math.min(MIN_SPAN, seconds) + 1e-9,
  widest: span >= seconds - 1e-9,
});

// A video stops a little off the time it is sent to, so the edge has 10 ms of room.
export const inView = ({ from, span }, time) => time >= from - 0.01 && time <= from + span + 0.01;

// The same view while `time` is in it. Else it stands a tenth in from the side it came from.
export function follow(current, time, seconds) {
  if (inView(current, time)) return current;
  const place = time > current.from ? 0.1 : 0.9;
  return view(time - place * current.span, current.span, seconds);
}

// A bar this many pixels wide can be found and trimmed.
export const MIN_BAR = 60;
export const tooThin = ({ start, end }, { span }, width) => ((end - start) / span) * width < MIN_BAR;

// The same view while it shows any of the clip. Else it moves there, at the same zoom.
export function reveal(current, { start, end }, seconds) {
  if (placeBar({ start, end }, current)) return current;
  const free = current.span - (end - start);
  return view(start - (free > 0 ? free / 2 : current.span / 10), current.span, seconds);
}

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
