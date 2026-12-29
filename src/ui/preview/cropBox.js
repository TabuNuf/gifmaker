// The pixels of the recording a square shows, the same ones a file is cut from.
import { toPixels } from '../../domain/geometry/index.js';

// A frame kept for going backwards is at most this wide, and no taller, to spare memory.
export const KEPT_PIXELS = 640;

export const cropBox = (square, recording) => toPixels(square, recording);

export function keptSize({ width, height }) {
  const share = Math.min(1, KEPT_PIXELS / Math.max(width, height));
  return { width: Math.round(width * share), height: Math.round(height * share) };
}
