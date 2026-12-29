// Builds the plain data a window draws. Keys and numbers only; the window holds the words.
import { toPixels } from '../geometry/index.js';
import { checkAgainst, destinations, findDestination, outputSize } from '../destinations/index.js';
import { ladder } from '../fit/index.js';

const fileName = (path) => path.slice(path.lastIndexOf('/') + 1);

// A GIF is judged at the ladder's last step: what breaks there breaks at every step.
function problems(clip, target, recording) {
  const crop = toPixels(clip.square, recording);
  const size = outputSize(target.destination, target.format, crop);
  const last = ladder.at(-1);
  const share = target.format === 'gif' ? last.widthPercent / 100 : 1;
  const framesPerSecond = target.format === 'gif' ? last.framesPerSecond : recording.framesPerSecond;
  return checkAgainst(target.destination, target.format, {
    seconds: clip.end - clip.start,
    width: size.width * share,
    height: size.height * share,
    framesPerSecond,
  });
}

function clipSheet(clip, recording) {
  const { width } = toPixels(clip.square, recording);
  return {
    ...clip,
    targets: clip.targets.map((target) => ({
      ...target,
      problems: problems(clip, target, recording),
      narrower: width < findDestination(target.destination).width ? width : null,
    })),
  };
}

const PANEL = destinations.map(({ id, formats, firstFormat, width, bytes }) => ({ id, formats, firstFormat, width, bytes }));

export function buildMainSheet({ recording, recordingId, clips, selected, notice, missingTools, opening, exports }) {
  return structuredClone({
    recording: recording && { id: recordingId, name: fileName(recording.path), ...recording },
    clips: clips.map((clip) => clipSheet(clip, recording)),
    selected,
    destinations: PANEL,
    notice,
    missingTools,
    opening,
    exports,
  });
}
