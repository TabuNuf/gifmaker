// The pixels of the recording a square shows, the same ones a file is cut from.
import { toPixels } from '../../domain/geometry/index.js';

export const cropBox = (square, recording) => toPixels(square, recording);
