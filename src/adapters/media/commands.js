// The argument lists for ffmpeg and gifski. Cutting before `-i` seeks to the exact frame, since every frame is decoded.
const cut = ({ recording, start, end }) => ['-ss', String(start), '-t', String(end - start), '-i', recording.path];

function picture({ crop, size, settings }) {
  return [
    `crop=${crop.width}:${crop.height}:${crop.x}:${crop.y}`,
    `fps=${settings.framesPerSecond}`,
    `scale=${size.width}:${size.height}:flags=lanczos`,
    'setsar=1',
  ].join(',');
}

const QUIET = ['-hide_banner', '-nostdin', '-v', 'error', '-y'];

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
        '--width', String(size.width), '--height', String(size.height), '--output', file, '-'],
    },
  ];
}

const X264 = ['-c:v', 'libx264', '-preset', 'slow', '-pix_fmt', 'yuv420p'];
const SOUND = ['-c:a', 'aac', '-b:a', '128k', '-ac', '2'];

function mp4Command(job, tools, rate, ending) {
  return { tool: tools.ffmpeg, args: [...QUIET, ...cut(job), '-map', '0:v:0', '-vf', picture(job), ...X264, ...rate, ...ending] };
}

// One step by quality, or two passes at a bitrate: the first measures, the second spreads the size.
export function mp4Steps(job, tools, file, passLog) {
  const { settings } = job;
  const sound = job.sound ? ['-map', '0:a:0', ...SOUND] : ['-an'];
  // The index goes first in the file, so a page can play it before it is all there.
  const ending = [...sound, '-map_metadata', '-1', '-movflags', '+faststart', '-f', 'mp4', file];
  if (settings.mode === 'quality') return [mp4Command(job, tools, ['-crf', '18'], ending)];
  const pass = (n) => ['-b:v', String(Math.floor(settings.videoBitrate)), '-pass', String(n), '-passlogfile', passLog];
  return [
    mp4Command(job, tools, pass(1), ['-an', '-f', 'null', '-']),
    mp4Command(job, tools, pass(2), ending),
  ];
}
