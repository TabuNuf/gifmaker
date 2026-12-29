// The argument lists for ffmpeg and gifski. Cutting before `-i` seeks to the exact frame, since every frame is decoded.
const cut = ({ recording, start, end }) => ['-ss', String(start), '-t', String(end - start), '-i', recording.path];

const bounces = ({ loop }) => loop?.direction === 'bounce';
// The first frame on the way back is the one the way out ended on, so it is left out.
const THERE_AND_BACK = 'split[out][turn];[turn]reverse,trim=start_frame=1,setpts=PTS-STARTPTS[back];[out][back]concat';

// gifski can only bounce single image files, so ffmpeg turns the clip around for both formats.
function picture({ crop, size, settings, loop }) {
  const scaled = [
    `crop=${crop.width}:${crop.height}:${crop.x}:${crop.y}`,
    `fps=${settings.framesPerSecond}`,
    `scale=${size.width}:${size.height}:flags=lanczos`,
    'setsar=1',
  ].join(',');
  return bounces({ loop }) ? `${scaled},${THERE_AND_BACK}` : scaled;
}

const QUIET = ['-hide_banner', '-nostdin', '-v', 'error', '-y'];

// gifski counts repeats after the first play: -1 is none, 0 is without end.
function repeat({ loop }) {
  const plays = loop?.plays ?? 0;
  if (plays === 0) return 0;
  return plays === 1 ? -1 : plays - 1;
}

export function gifCommands(job, tools, file) {
  const { size, settings } = job;
  return [
    {
      tool: tools.ffmpeg,
      args: [...QUIET, ...cut(job), '-map', '0:v:0', '-vf', picture(job),
        '-f', 'yuv4mpegpipe', '-pix_fmt', 'yuv444p', '-strict', '-1', '-'],
    },
    {
      tool: tools.gifski,
      args: ['--quiet', '--quality', String(settings.quality), '--fps', String(settings.framesPerSecond),
        `--repeat=${repeat(job)}`,
        '--width', String(size.width), '--height', String(size.height), '--output', file, '-'],
    },
  ];
}

// The usual conversion is quicker, but makes every colour a little darker.
const EXACT_COLOUR = 'scale=flags=lanczos+accurate_rnd+full_chroma_int+full_chroma_inp,format=rgb24';

// The last frame at or before the time, as a video element shows it. A plain seek gives the next one, which
// is far off where a recording skipped frames. The last frame is held, for a time after it.
export function pngCommand({ recording, crop, start }, tools, file) {
  const filter = ['tpad=stop=-1:stop_mode=clone', 'fps=1000:start_time=0',
    `crop=${crop.width}:${crop.height}:${crop.x}:${crop.y}`, EXACT_COLOUR, 'setsar=1'].join(',');
  return {
    tool: tools.ffmpeg,
    args: [...QUIET, '-noaccurate_seek', '-ss', String(start), '-i', recording.path, '-map', '0:v:0', '-vf', filter,
      '-frames:v', '1', '-c:v', 'png', '-f', 'image2', '-update', '1', file],
  };
}

const X264 = ['-c:v', 'libx264', '-preset', 'slow', '-pix_fmt', 'yuv420p'];
const SOUND = ['-c:a', 'aac', '-b:a', '128k', '-ac', '2'];

function mp4Command(job, tools, rate, ending) {
  return { tool: tools.ffmpeg, args: [...QUIET, ...cut(job), '-map', '0:v:0', '-vf', picture(job), ...X264, ...rate, ...ending] };
}

// One step by quality, or two passes at a bitrate: the first measures, the second spreads the size.
export function mp4Steps(job, tools, file, passLog) {
  const { settings } = job;
  const sound = job.sound && !bounces(job) ? ['-map', '0:a:0', ...SOUND] : ['-an'];
  // The index goes first in the file, so a page can play it before it is all there.
  const ending = [...sound, '-map_metadata', '-1', '-movflags', '+faststart', '-f', 'mp4', file];
  if (settings.mode === 'quality') return [mp4Command(job, tools, ['-crf', '18'], ending)];
  const pass = (n) => ['-b:v', String(Math.floor(settings.videoBitrate)), '-pass', String(n), '-passlogfile', passLog];
  return [
    mp4Command(job, tools, pass(1), ['-an', '-f', 'null', '-']),
    mp4Command(job, tools, pass(2), ending),
  ];
}
