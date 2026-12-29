// Finds the best file that fits a destination, encoding the recording again for every try.
//
// Encoder, given to FitSearch:
//   probe(path) -> Promise<facts for createRecording>
//   encode(job, signal) -> Promise<{ file, bytes }>; an aborted call rejects with an error named AbortError.
// Job: { recording, crop: { x, y, width, height } in pixels, start, end, format, size: { width, height },
//   settings, sound, loop: { plays, direction } }. GIF settings are { framesPerSecond, quality }. MP4 settings are
//   { mode: 'quality', framesPerSecond } or { mode: 'size', videoBitrate, framesPerSecond }, in bits per second.
import { toPixels } from '../geometry/index.js';
import { playedSeconds } from '../clips/index.js';
import { checkAgainst, findDestination, fitsShape, outputSize } from '../destinations/index.js';
import { ladder } from './ladder.js';

export { ladder };

const AIM = 0.95;
const MP4_MAX_RATE = 60;
const AUDIO_BITRATE = 128_000;
const LEAST_VIDEO_BITRATE = 500_000;
const MARGIN = 0.97;
const BLOCKING = ['tooManyFrames', 'tooManyPixels'];

const scaled = (size, percent) => {
  const even = (value) => Math.max(2 * Math.floor((value * percent) / 200 + 1e-9), 2);
  return { width: even(size.width), height: even(size.height) };
};

export class FitSearch {
  #encoder;

  constructor({ encoder }) {
    this.#encoder = encoder;
  }

  // Resolves to { fits: true, file, bytes, settings } or { fits: false, bytes, limit },
  // where bytes is the smallest size reached, null when nothing was encoded. A GIF that fits also
  // has the `step` of the ladder it was made at. A quality chosen by hand is one encode at its step,
  // and over the limit it still has its `file` and `step`. A square of a shape the site does not take
  // is not encoded, and the `reason` says so.
  async run({ recording, clip, target, signal }) {
    const row = findDestination(target.destination);
    const crop = toPixels(clip.square, recording);
    const limit = row.bytes[target.format];
    if (!fitsShape(row, crop)) return { fits: false, bytes: null, limit, reason: 'wrongShape' };
    const { start, end, loop } = clip;
    const job = { recording, crop, start, end, format: target.format, loop };
    // Limits and bitrates count what is played, which the cut itself does not.
    const attempt = { job, row, limit, goal: limit * AIM, seconds: playedSeconds(clip), smallest: null, signal };
    const size = outputSize(row, target.format, crop, target.width);
    if (target.format === 'gif' && target.quality) return this.#makeStep(attempt, size, target.quality);
    const found = target.format === 'gif'
      ? await this.#searchLadder(attempt, size)
      : await this.#searchBitrate(attempt, size, Boolean(target.sound && recording.hasSound && loop?.direction !== 'bounce'));
    return found ? { fits: true, ...found } : { fits: false, bytes: attempt.smallest, limit };
  }

  async #encode(attempt, size, settings, sound) {
    attempt.signal?.throwIfAborted();
    const { file, bytes } = await this.#encoder.encode({ ...attempt.job, size, settings, sound }, attempt.signal);
    attempt.signal?.throwIfAborted();
    attempt.smallest = Math.min(attempt.smallest ?? bytes, bytes);
    return { file, bytes, settings };
  }

  // The file of one step, or null when a frame or pixel limit rules the step out.
  async #encodeStep(attempt, fullSize, step) {
    const { framesPerSecond, quality, widthPercent } = ladder[step - 1];
    const size = scaled(fullSize, widthPercent);
    const broken = checkAgainst(attempt.row, 'gif', { seconds: attempt.seconds, ...size, framesPerSecond });
    if (broken.some((key) => BLOCKING.includes(key))) return null;
    return { ...await this.#encode(attempt, size, { framesPerSecond, quality }, false), step };
  }

  // Chosen by hand, the whole limit counts, without the aim under it.
  async #makeStep(attempt, fullSize, step) {
    const { limit } = attempt;
    const made = await this.#encodeStep(attempt, fullSize, step);
    if (!made) return { fits: false, bytes: null, limit, step };
    if (made.bytes <= limit) return { fits: true, ...made };
    return { fits: false, file: made.file, bytes: made.bytes, limit, step };
  }

  // Binary search over the ladder: at most 4 encodes for its 12 steps.
  async #searchLadder(attempt, fullSize) {
    let low = 0;
    let high = ladder.length - 1;
    let best = null;
    while (low <= high) {
      const middle = Math.floor((low + high) / 2);
      const made = await this.#encodeStep(attempt, fullSize, middle + 1);
      if (made && made.bytes <= attempt.goal) {
        best = made;
        high = middle - 1;
      } else {
        low = middle + 1;
      }
    }
    return best;
  }

  // One encode by quality, then at most two by size.
  async #searchBitrate(attempt, size, sound) {
    const { job, goal, seconds } = attempt;
    const framesPerSecond = Math.min(job.recording.framesPerSecond, MP4_MAX_RATE);
    const first = await this.#encode(attempt, size, { mode: 'quality', framesPerSecond }, sound);
    if (first.bytes <= goal) return first;

    const audio = sound ? AUDIO_BITRATE : 0;
    let videoBitrate = Math.floor((goal * 8) / seconds - audio);
    for (let tries = 0; tries < 2; tries += 1) {
      if (videoBitrate < LEAST_VIDEO_BITRATE) break;
      const made = await this.#encode(attempt, size, { mode: 'size', videoBitrate, framesPerSecond }, sound);
      if (made.bytes <= goal) return made;
      // Scaled by how far the picture missed; the sound does not shrink with it.
      const reached = Math.max((made.bytes * 8) / seconds - audio, videoBitrate);
      videoBitrate = Math.floor(videoBitrate * (videoBitrate / reached) * MARGIN);
    }
    return null;
  }
}
