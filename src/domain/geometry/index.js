// Squares are { x, y, width, height } as shares of the picture, 0 to 1. A picture is { width, height } in pixels.

export { shapes, shapeOf } from './shapes.js';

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

// The narrowest and widest a square of these proportions can be, in pixels. A picture too small for
// 64 pixels on both sides keeps the proportions and goes under.
function widths(ratio, picture) {
  const most = Math.min(picture.width, picture.height * ratio);
  return [Math.min(MIN_PIXELS * Math.max(ratio, 1), most), most];
}

// A square of this many pixels across, centred on a point in pixels and pulled inside.
function around(ratio, width, cx, cy, picture) {
  const share = { width: Math.min(width / picture.width, 1), height: Math.min(width / ratio / picture.height, 1) };
  return {
    x: clamp(cx / picture.width - share.width / 2, 0, 1 - share.width),
    y: clamp(cy / picture.height - share.height / 2, 0, 1 - share.height),
    ...share,
  };
}

const centre = (square, picture) => [
  (square.x + square.width / 2) * picture.width, (square.y + square.height / 2) * picture.height];

// The largest square of the shape in the picture, centred on `near` or on the picture.
export function largestInside(shape, picture, near = { x: 0, y: 0, width: 1, height: 1 }) {
  const ratio = shape.width / shape.height;
  return around(ratio, widths(ratio, picture)[1], ...centre(near, picture), picture);
}

// The largest square of the shape inside this one, grown to 64 pixels where it falls short.
// A square that already has the proportions comes back as it is.
export function fitWithin(square, shape, picture) {
  const ratio = shape.width / shape.height;
  const [least, most] = widths(ratio, picture);
  const [width, height] = [square.width * picture.width, square.height * picture.height];
  const fitted = clamp(Math.min(width, height * ratio), least, most);
  if (Math.abs(width - fitted) < 1e-6 && Math.abs(height * ratio - fitted) < 1e-6) {
    return { ...square, x: clamp(square.x, 0, 1 - square.width), y: clamp(square.y, 0, 1 - square.height) };
  }
  return around(ratio, fitted, ...centre(square, picture), picture);
}

// A square of the shape that covers as much of the picture as this one, where there is room. Going from
// shape to shape and back gives the size there was.
export function reshapeTo(square, shape, picture) {
  const ratio = shape.width / shape.height;
  const area = square.width * picture.width * square.height * picture.height;
  return around(ratio, clamp(Math.sqrt(area * ratio), ...widths(ratio, picture)), ...centre(square, picture), picture);
}

// A square of this ratio, as wide as this one where there is room, so a typed width keeps its number.
export function withRatio(square, ratio, picture) {
  const { width } = toPixels(square, picture);
  return around(ratio, clamp(width, ...widths(ratio, picture)), ...centre(square, picture), picture);
}

// A square of this many pixels, rounded to even, around the same middle where there is room.
export function resizeTo(square, size, picture) {
  const min = smallest(picture);
  const width = clamp(even(size.width) / picture.width, min.width, 1);
  const height = clamp(even(size.height) / picture.height, min.height, 1);
  const [cx, cy] = [square.x + square.width / 2, square.y + square.height / 2];
  return keepInside({ x: cx - width / 2, y: cy - height / 2, width, height }, picture);
}

// The opposite edge or corner stays; a side handle grows the other axis around its middle.
function resizeLocked(square, handle, dx, dy, shape, picture) {
  const ratio = shape.width / shape.height;
  const { width: W, height: H } = picture;
  const [left, top] = [square.x * W, square.y * H];
  const [width, height] = [square.width * W, square.height * H];
  const west = handle.includes('w');
  const north = handle.includes('n');
  const sideways = west || handle.includes('e');
  const upright = north || handle.includes('s');
  const acrossBy = sideways ? (west ? -dx : dx) * W : 0;
  // What the other axis asks for, as a change of width.
  const downBy = upright ? (north ? -dy : dy) * H * ratio : 0;
  const wanted = width + (Math.abs(acrossBy) >= Math.abs(downBy) ? acrossBy : downBy);
  const [cx, cy] = [left + width / 2, top + height / 2];
  const roomAcross = !sideways ? 2 * Math.min(cx, W - cx) : west ? left + width : W - left;
  const roomDown = !upright ? 2 * Math.min(cy, H - cy) : north ? top + height : H - top;
  const limit = Math.min(roomAcross, roomDown * ratio);
  const next = clamp(wanted, Math.min(widths(ratio, picture)[0], limit), limit);
  const x = !sideways ? cx - next / 2 : west ? left + width - next : left;
  const y = !upright ? cy - next / ratio / 2 : north ? top + height - next / ratio : top;
  return { x: Math.max(x / W, 0), y: Math.max(y / H, 0), width: Math.min(next / W, 1), height: Math.min(next / ratio / H, 1) };
}

// The proportions a square has now, as a shape to resize it with.
export function proportionsOf(square, picture) {
  return { width: square.width * picture.width, height: square.height * picture.height };
}

// With a shape, the square keeps its proportions.
export function resize(square, handle, dx, dy, picture, shape = null) {
  if (!HANDLES.includes(handle)) throw new RangeError('geometry.handle');
  if (shape) return resizeLocked(fitWithin(square, shape, picture), handle, dx, dy, shape, picture);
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
