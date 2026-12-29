// Reads recordings, and tells whether one is still the video a project was made of.
import { createRecording } from '../recording/index.js';
import { fileName } from './sheet.js';

export const refuse = (key, about) => Object.assign(new Error(key), { key, about });
export const sameMedia = (a, b) => a.width === b.width && a.height === b.height && Math.abs(a.seconds - b.seconds) <= 0.1;

export async function probe(encoder, path) {
  if (!/\.mp4$/i.test(path)) throw refuse('recording.notMp4');
  return createRecording(await encoder.probe(path));
}

// The recording a project was made of, or the reason it cannot be worked on.
export async function probeSaved(encoder, { id, recording: saved }) {
  const about = { id, name: fileName(saved.path) };
  let recording;
  try {
    recording = await probe(encoder, saved.path);
  } catch (error) {
    if (error.key === 'recording.missing') throw refuse('recording.moved', about);
    throw error;
  }
  // Other facts mean another video, and the clips' times would be cut to fit it.
  if (!sameMedia(saved, recording)) throw refuse('recording.different', about);
  return recording;
}

// The file chosen for a recording that has moved, or the reason it will not do.
export async function probeChosen(encoder, { id, recording: saved }, path) {
  const recording = await probe(encoder, path);
  if (!sameMedia(saved, recording)) throw refuse('recording.different', { id, name: fileName(saved.path) });
  return recording;
}
