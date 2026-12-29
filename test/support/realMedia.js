// The real tools and a made-up video, for the audit and performance tests.
import { execFile, spawn } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { findTools, MediaTools } from '../../src/adapters/media/index.js';

const run = promisify(execFile);

export async function realMedia(folder) {
  const tools = await findTools(process.env.PATH);
  return { tools, media: new MediaTools({ tools, cacheFolder: join(folder, 'cache'), startProcess: spawn }) };
}

export async function makeVideo(tools, path, { seconds = 3, sound = true, width = 640, height = 360, rate = 60 } = {}) {
  const tone = sound ? ['-f', 'lavfi', '-i', 'sine=frequency=440', '-c:a', 'aac'] : [];
  await run(tools.ffmpeg, ['-v', 'error', '-y', '-f', 'lavfi', '-i', `testsrc2=s=${width}x${height}:r=${rate}`,
    ...tone, '-t', String(seconds), '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', path]);
  return path;
}

export async function describe(tools, path) {
  const { stdout } = await run(tools.ffprobe, ['-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', path]);
  const { streams, format } = JSON.parse(stdout);
  return { video: streams.find((s) => s.codec_type === 'video'), audio: streams.find((s) => s.codec_type === 'audio'), format };
}

// How often a GIF plays after the first time, 0 for without end, or null when the file does not say.
export const loopCount = (gif) => {
  const at = gif.indexOf('NETSCAPE2.0');
  return at < 0 ? null : gif.readUInt16LE(at + 'NETSCAPE2.0'.length + 2);
};
