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
