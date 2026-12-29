// One site the clip goes to, hidden while it does not: its limits, ticks, its own export, the GIF's quality, the real sizes and what is wrong.
import { button, select, tickBox } from '../components/index.js';
import { formatSize, words } from '../words.js';
import { canExportClip } from './exportList.js';
import { pageLine, sizeLine, stepOptions } from './sizeLine.js';
import { createWidthControl } from './widthControl.js';

const make = (tag, className, parent) => {
  const element = parent.appendChild(document.createElement(tag));
  element.className = className;
  return element;
};

function showLine(element, line) {
  element.hidden = !line;
  if (!line) return;
  element.className = `size-line ${line.warning ? 'note-warning' : 'dim'}`;
  element.textContent = line.text;
}

export function limitText({ formats, bytes }) {
  const sizes = formats.map((format) => bytes[format]);
  if (sizes.every((size) => size === sizes[0])) return words.panel.upTo(formatSize(sizes[0]));
  return formats.map((format) => words.panel.formatUpTo(words.formats[format], formatSize(bytes[format]))).join(', ');
}

// `clipId()` names the clip the ticks belong to. `onRemove` is told when the site is taken off it.
export function createDestinationRow(destination, { send, clipId, ladder, onRemove }) {
  const element = document.createElement('li');
  element.className = 'destination';
  const head = make('div', 'destination-head', element);
  make('span', 'destination-name', head).textContent = words.destinations[destination.id];
  const remove = button({
    label: words.panel.removeDestination,
    onClick() {
      for (const [format, box] of formats) {
        if (box.input.checked) send({ type: 'setTarget', id: clipId(), destination: destination.id, format, on: false });
      }
      onRemove();
    },
  });
  remove.setAttribute('aria-label', words.panel.removeFrom(words.destinations[destination.id]));
  head.append(remove);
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
  const exportFiles = button({
    label: words.panel.exportDestination,
    onClick: () => send({ type: 'startExport', id: clipId(), destination: destination.id }),
  });
  exportFiles.setAttribute('aria-label', words.panel.exportTo(words.destinations[destination.id]));
  ticks.append(sound, exportFiles);
  // Built once, so a list that is open is not rebuilt under the pointer.
  const quality = destination.formats.includes('gif') ? select({
    label: words.sizes.quality,
    options: stepOptions(ladder),
    onChange: (step) => send({ type: 'setQuality', id: clipId(), destination: destination.id, quality: step ? Number(step) : null }),
  }) : null;
  const lines = new Map(destination.formats.map((format) => {
    if (format === 'gif') element.append(quality);
    return [format, make('p', '', element)];
  }));
  const page = destination.id === 'steam-store' ? make('p', '', element) : null;
  const width = createWidthControl(destination.id, { send });
  element.insertBefore(width.element, page);
  const notes = make('div', 'destination-notes', element);

  return {
    element,
    update(clip, sheet) {
      const mine = clip.targets.filter((target) => target.destination === destination.id);
      element.hidden = mine.length === 0;
      for (const [format, box] of formats) {
        box.input.checked = mine.some((target) => target.format === format);
        // The last one stays: Remove is what takes the site off.
        box.input.disabled = box.input.checked && mine.length === 1;
      }
      const mp4 = mine.find((target) => target.format === 'mp4');
      // A file played back and forth has none.
      sound.hidden = !mp4 || !sheet.recording.hasSound || clip.loop.direction === 'bounce';
      sound.input.checked = Boolean(mp4?.sound);
      exportFiles.disabled = !canExportClip({ targets: mine }, sheet);
      width.update(clip, mine);
      const gif = mine.find((target) => target.format === 'gif');
      if (quality) {
        quality.hidden = !gif;
        const step = String(gif?.quality ?? '');
        if (quality.input.value !== step) quality.input.value = step;
      }
      for (const [format, line] of lines) {
        const target = mine.find((each) => each.format === format);
        const said = target && sizeLine(target, { destination, ladder });
        // With both ticked, each line says which file it is.
        showLine(line, said && mine.length > 1 ? { ...said, text: words.sizes.named(words.formats[format], said.text) } : said);
      }
      if (page) showLine(page, pageLine(sheet.steamPage));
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
