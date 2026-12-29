// The play button, the time now and in all, and the slider under the video.
import { iconButton, slider } from '../components/index.js';
import { words } from '../words.js';
import { formatTime } from './time.js';

export function createTransport(video) {
  const element = document.createElement('div');
  element.className = 'transport';
  const lead = element.appendChild(document.createElement('div'));
  lead.className = 'transport-lead';
  const play = iconButton({ icon: 'play', label: words.main.play, onClick: () => video.toggle() });
  const text = document.createElement('span');
  text.className = 'time';
  lead.append(play, text);
  const bar = slider({ label: words.main.time, onInput: (to) => video.seek(to) });
  element.append(bar);
  let seconds = 0;
  let playing = false;

  return {
    element,
    show(time, length = seconds) {
      seconds = length;
      bar.max = String(length);
      bar.value = String(time);
      text.textContent = `${formatTime(time)} / ${formatTime(length)}`;
      if (playing !== video.playing()) {
        playing = video.playing();
        play.show(playing ? 'pause' : 'play', playing ? words.main.pause : words.main.play);
      }
    },
  };
}
