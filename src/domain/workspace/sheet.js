// Builds the plain data a window draws. Keys and numbers only; the window holds the words.
import { toPixels } from '../geometry/index.js';
import { checkAgainst, destinations, findDestination, outputSize } from '../destinations/index.js';
import { playedSeconds, tooLongToBounce } from '../clips/index.js';
import { ladder } from '../fit/index.js';

export const fileName = (path) => path.slice(path.lastIndexOf('/') + 1);

// A project's row in the list of all of them.
export const projectSummary = ({ id, name, recording, clips, changed }) => (
  { id, name, recording: fileName(recording.path), clips: clips.length, changed });

// A GIF is judged at the ladder's last step: what breaks there breaks at every step.
function problems(clip, target, recording) {
  const crop = toPixels(clip.square, recording);
  const size = outputSize(target.destination, target.format, crop, target.width);
  const last = ladder.at(-1);
  const share = target.format === 'gif' ? last.widthPercent / 100 : 1;
  const framesPerSecond = target.format === 'gif' ? last.framesPerSecond : recording.framesPerSecond;
  const broken = checkAgainst(target.destination, target.format, {
    seconds: playedSeconds(clip),
    width: size.width * share,
    height: size.height * share,
    framesPerSecond,
  });
  return tooLongToBounce(clip) ? [...broken, 'tooLongToBounce'] : broken;
}

function clipSheet(clip, recording) {
  const crop = toPixels(clip.square, recording);
  const { width } = crop;
  return {
    ...clip,
    playedSeconds: playedSeconds(clip),
    targets: clip.targets.map((target) => ({
      ...target,
      size: outputSize(target.destination, target.format, crop, target.width),
      fullWidth: outputSize(target.destination, target.format, crop).width,
      problems: problems(clip, target, recording),
      // A chosen width already says how wide the file gets.
      narrower: target.width === null && width < findDestination(target.destination).width ? width : null,
    })),
  };
}

const PANEL = destinations.map(({ id, formats, firstFormat, width, bytes }) => ({ id, formats, firstFormat, width, bytes }));

export function buildMainSheet({ recording, recordingId, clips, selected, notice, missingTools, opening, exports, projects, project }) {
  return structuredClone({
    recording: recording && { id: recordingId, name: fileName(recording.path), ...recording },
    clips: clips.map((clip) => clipSheet(clip, recording)),
    selected,
    destinations: PANEL,
    notice,
    missingTools,
    opening,
    exports,
    projects,
    project,
  });
}

// Only what playing the selected clip takes.
export function buildPreviewSheet({ recording, recordingId, clip }) {
  const { width, height, framesPerSecond } = recording ?? {};
  const crop = clip && toPixels(clip.square, recording);
  return structuredClone({
    recording: recording && { id: recordingId, width, height, framesPerSecond },
    clip: clip && {
      id: clip.id, name: clip.name, square: clip.square, shape: { width: crop.width, height: crop.height }, start: clip.start, end: clip.end,
      loop: clip.loop, tooLongToBounce: tooLongToBounce(clip),
    },
  });
}
