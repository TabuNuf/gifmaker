// The sites a file can go to, the size it gets there and what it breaks. `destination` is an id or a row.
import { destinations } from './table.js';

export { destinations };

const MP4_MAX_HEIGHT = 1920;

export function findDestination(destination) {
  const id = destination?.id ?? destination;
  const found = destinations.find((row) => row.id === id);
  if (!found) throw Object.assign(new RangeError('destinations.unknown'), { key: 'destinations.unknown' });
  return found;
}

// Rounds down so no limit is passed; the small addition absorbs floating point error.
const evenDown = (value) => Math.max(2 * Math.floor(value / 2 + 1e-9), 2);

// False where the site takes one shape and the square is more than 1% off it.
export function fitsShape(destination, crop) {
  const { exact } = findDestination(destination);
  return !exact || Math.abs((crop.width * exact.height) / (crop.height * exact.width) - 1) <= 0.01;
}

// `width` is one chosen for the file: it lowers the row's own and never raises it.
export function outputSize(destination, format, crop, width = null) {
  const row = findDestination(destination);
  const { maxHeight = Infinity, maxFramePixels = Infinity } = format === 'mp4' ? { maxHeight: MP4_MAX_HEIGHT } : row.gif ?? {};
  // A square of the right shape gives the site's own size, scaled down as a whole.
  const exact = fitsShape(row, crop) ? row.exact : null;
  if (exact) {
    const share = Math.min(1, crop.width / exact.width, crop.height / exact.height, (width ?? Infinity) / exact.width);
    return { width: evenDown(exact.width * share), height: evenDown(exact.height * share) };
  }
  const scale = Math.min(
    1,
    row.width / crop.width,
    (width ?? Infinity) / crop.width,
    maxHeight / crop.height,
    Math.sqrt(maxFramePixels / (crop.width * crop.height)),
  );
  return { width: evenDown(crop.width * scale), height: evenDown(crop.height * scale) };
}

// Returns keys only. Frame and pixel limits are a GIF's.
// `crop` is the square in pixels, needed to judge its shape.
export function checkAgainst(destination, format, { seconds, width, height, framesPerSecond, crop }) {
  const row = findDestination(destination);
  const gif = format === 'gif' ? row.gif ?? {} : {};
  const frames = Math.ceil(seconds * framesPerSecond - 1e-9);
  const broken = {
    tooLong: seconds > row.maxSeconds + 1e-9,
    tooShort: seconds < row.minSeconds - 1e-9,
    tooManyFrames: frames > gif.maxFrames,
    tooManyPixels: width * height > gif.maxFramePixels || width * height * frames > gif.maxTotalPixels,
    tooSlow: framesPerSecond < row.minFramesPerSecond,
    wrongShape: Boolean(crop) && !fitsShape(row, crop),
  };
  return Object.keys(broken).filter((key) => broken[key]);
}
