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
    crop,
  });
  return tooLongToBounce(clip) ? [...broken, 'tooLongToBounce'] : broken;
}

function clipSheet(clip, recording, resultOf) {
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
      result: resultOf(clip, target),
    })),
  };
}

const PAGE = 'steam-store';
const COUNTED = ['done', 'doesNotFit'];

// The Steam page's files of the clips that are exported. Only a made file that fits is counted in the
// bytes; one that will never be made or placed is not waited for.
function steamPage(clips, resultOf) {
  const files = clips.filter((clip) => clip.included)
    .flatMap((clip) => clip.targets.filter((target) => target.destination === PAGE).map((target) => ({ clip, target })));
  if (files.length === 0) return null;
  const results = files.map(({ clip, target }) => ({ clip, result: resultOf(clip, target) }));
  const bytes = results.reduce((sum, { result }) => sum + (result?.state === 'done' ? result.bytes : 0), 0);
  const pending = results.filter(({ clip, result }) => !tooLongToBounce(clip) && !COUNTED.includes(result?.state)).length;
  const limit = findDestination(PAGE).pageBytes;
  return { bytes, limit, files: files.length, pending, over: bytes > limit };
}

// A row for every ticked file of the clip. One that is not being made has no state.
const resultRows = (clip, resultOf) => (clip?.targets ?? []).map((target) => {
  const { destination, format } = target;
  const { id = null, state = null, bytes = null, limit = findDestination(destination).bytes[format], step = null } = resultOf(clip, target) ?? {};
  return { id, destination, format, state, bytes, limit, step };
});

const PANEL = destinations.map(({ id, formats, firstFormat, width, bytes, offers }) => ({ id, formats, firstFormat, width, bytes, offers }));

export function buildMainSheet({ recording, recordingId, clips, selected, notice, missingTools, opening, exports, projects, project, games, game, savedSquares, resultOf }) {
  return structuredClone({
    recording: recording && { id: recordingId, name: fileName(recording.path), ...recording },
    clips: clips.map((clip) => clipSheet(clip, recording, resultOf)),
    steamPage: steamPage(clips, resultOf),
    selected,
    destinations: PANEL,
    ladder,
    notice,
    missingTools,
    opening,
    exports,
    projects,
    project,
    games,
    game,
    savedSquares,
  });
}

// Only what playing the selected clip takes.
export function buildPreviewSheet({ recording, recordingId, clip, resultOf }) {
  const { width, height, framesPerSecond } = recording ?? {};
  const crop = clip && toPixels(clip.square, recording);
  return structuredClone({
    recording: recording && { id: recordingId, width, height, framesPerSecond },
    clip: clip && {
      id: clip.id, name: clip.name, square: clip.square, shape: { width: crop.width, height: crop.height }, start: clip.start, end: clip.end,
      loop: clip.loop, tooLongToBounce: tooLongToBounce(clip),
    },
    results: resultRows(clip, resultOf),
  });
}
