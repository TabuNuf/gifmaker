// One site in the clip panel: its limits, a tick per format, the sound tick and what is wrong.
import { tickBox } from '../components/index.js';
import { words } from '../words.js';
import { formatSize } from './exportList.js';
import { createWidthControl } from './widthControl.js';

const make = (tag, className, parent) => {
  const element = parent.appendChild(document.createElement(tag));
  element.className = className;
  return element;
};

export function limitText({ formats, bytes }) {
  const sizes = formats.map((format) => bytes[format]);
  if (sizes.every((size) => size === sizes[0])) return words.panel.upTo(formatSize(sizes[0]));
  return formats.map((format) => words.panel.formatUpTo(words.formats[format], formatSize(bytes[format]))).join(', ');
}

// `clipId()` names the clip the ticks belong to.
export function createDestinationRow(destination, { send, clipId }) {
  const element = document.createElement('li');
  element.className = 'destination';
  make('span', 'destination-name', element).textContent = words.destinations[destination.id];
  make('span', 'dim', element).textContent = words.panel.width(destination.width, limitText(destination));
  const ticks = make('div', 'destination-ticks', element);
  const formats = destination.formats.map((format) => {
    const box = tickBox({
      label: words.formats[format],
      onChange: (on) => send({ type: 'setTarget', id: clipId(), destination: destination.id, format, on }),
    });
    ticks.append(box);
    return [format, box];
  });
  const sound = tickBox({
    label: words.panel.sound,
    onChange: (on) => send({ type: 'setSound', id: clipId(), destination: destination.id, format: 'mp4', sound: on }),
  });
  ticks.append(sound);
  const width = createWidthControl(destination.id, { send });
  element.append(width.element);
  const notes = make('div', 'destination-notes', element);

  return {
    element,
    update(clip, hasSound) {
      const mine = clip.targets.filter((target) => target.destination === destination.id);
      for (const [format, box] of formats) box.input.checked = mine.some((target) => target.format === format);
      const mp4 = mine.find((target) => target.format === 'mp4');
      // A file played back and forth has none.
      sound.hidden = !mp4 || !hasSound || clip.loop.direction === 'bounce';
      sound.input.checked = Boolean(mp4?.sound);
      width.update(clip, mine);
      const problems = [...new Set(mine.flatMap((target) => target.problems))]
        .map((key) => ['note-warning', words.problems[key]]);
      const narrow = mine.find((target) => target.narrower !== null);
      if (narrow) problems.push(['dim', words.panel.narrower(narrow.narrower)]);
      notes.replaceChildren(...problems.map(([className, text]) => {
        const line = document.createElement('p');
        line.className = className;
        line.textContent = text;
        return line;
      }));
    },
  };
}
