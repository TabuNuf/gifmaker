// Squares are { x, y, width, height } as shares of the picture, 0 to 1. A picture is { width, height } in pixels.

export const MIN_PIXELS = 64;
export const HANDLES = Object.freeze(['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']);

const clamp = (value, low, high) => Math.min(Math.max(value, low), high);
const even = (value) => 2 * Math.round(value / 2);
// The smallest share a side can have: a picture under 64 pixels allows only all of it.
const minShare = (pixels) => Math.min(MIN_PIXELS / pixels, 1);

function smallest(picture) {
  return { width: minShare(picture.width), height: minShare(picture.height) };
}

// Grows a square that is too small and pulls it inside the picture.
export function keepInside(square, picture) {
  const min = smallest(picture);
  const width = clamp(square.width, min.width, 1);
  const height = clamp(square.height, min.height, 1);
  return { x: clamp(square.x, 0, 1 - width), y: clamp(square.y, 0, 1 - height), width, height };
}

export function move(square, dx, dy) {
  const { width, height } = square;
  return { x: clamp(square.x + dx, 0, 1 - width), y: clamp(square.y + dy, 0, 1 - height), width, height };
}

// One axis of a resize: only the dragged edge moves, and it stops at the minimum or the picture's edge.
function dragEdge(start, size, delta, min, low, high) {
  const end = start + size;
  if (low) {
    const from = clamp(start + delta, 0, end - min);
    return [from, end - from];
  }
  if (high) return [start, clamp(end + delta, start + min, 1) - start];
  return [start, size];
}

export function resize(square, handle, dx, dy, picture) {
  if (!HANDLES.includes(handle)) throw new RangeError('geometry.handle');
  const inside = keepInside(square, picture);
  const min = smallest(picture);
  const [x, width] = dragEdge(inside.x, inside.width, dx, min.width, handle.includes('w'), handle.includes('e'));
  const [y, height] = dragEdge(inside.y, inside.height, dy, min.height, handle.includes('n'), handle.includes('s'));
  return { x, y, width, height };
}

// One axis of a drawn square: a drag shorter than the minimum grows the way it was going.
function span(from, to, min) {
  const a = clamp(from, 0, 1);
  const b = clamp(to, 0, 1);
  const size = Math.max(Math.abs(b - a), min);
  return [clamp(b < a ? a - size : a, 0, 1 - size), size];
}

// `from` and `to` are dragged points { x, y } as shares.
export function squareFromPoints(from, to, picture) {
  const min = smallest(picture);
  const [x, width] = span(from.x, to.x, min.width);
  const [y, height] = span(from.y, to.y, min.height);
  return { x, y, width, height };
}

function pixelSpan(start, size, pixels) {
  const most = 2 * Math.floor(pixels / 2);
  const length = clamp(even(size * pixels), Math.min(MIN_PIXELS, most), most);
  return [clamp(even(start * pixels), 0, most - length), length];
}

// Whole even numbers, as the video tools need, never outside the picture.
export function toPixels(square, picture) {
  const [x, width] = pixelSpan(square.x, square.width, picture.width);
  const [y, height] = pixelSpan(square.y, square.height, picture.height);
  return { x, y, width, height };
}
