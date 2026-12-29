// Turns ffprobe's answer into the facts of a recording.
export const probeArgs = (path) => ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', path];

function ratio(text) {
  const [top, bottom = '1'] = String(text ?? '').split('/');
  const value = Number(top) / Number(bottom);
  return Number.isFinite(value) && value > 0 ? value : null;
}

// The grid the frames stand on. Bandicam leaves out still frames, so the average is far lower.
function frameRate({ r_frame_rate: grid, avg_frame_rate: average } = {}) {
  const stated = ratio(grid);
  if (stated >= 1 && stated <= 120) return stated;
  return ratio(average) ?? stated;
}

const refuse = (key) => Object.assign(new Error(key), { key });

export function factsFrom(path, text) {
  let answer;
  try {
    answer = JSON.parse(text);
  } catch {
    throw refuse('recording.unreadable');
  }
  const streams = answer.streams ?? [];
  const video = streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
  const seconds = Number(video?.duration ?? answer.format?.duration);
  const framesPerSecond = frameRate(video);
  if (!video || !(seconds > 0) || !framesPerSecond) throw refuse('recording.noVideo');
  // A turned video is shown, and cut, with its sides swapped.
  const turn = Math.abs(Number(video.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? 0));
  const [width, height] = turn === 90 || turn === 270 ? [video.height, video.width] : [video.width, video.height];
  return { path, width, height, seconds, framesPerSecond, hasSound: streams.some((s) => s.codec_type === 'audio') };
}
