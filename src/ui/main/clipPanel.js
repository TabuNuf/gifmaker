// The selected clip: its name, times, its own export and the tick for the full one, loop and where it goes.
import { button, textField, tickBox } from '../components/index.js';
import { words } from '../words.js';
import { createDestinationAdder } from './destinationAdder.js';
import { createDestinationRow } from './destinationRow.js';
import { canExportClip, canExportStill } from './exportList.js';
import { createFreeSize } from './freeSize.js';
import { createLoopControl } from './loopControl.js';
import { createShapeControl } from './shapeControl.js';
import { formatTime } from './time.js';
import { formatLength } from './timeScale.js';

const make = (tag, className, parent) => {
  const element = parent.appendChild(document.createElement(tag));
  element.className = className;
  return element;
};

// `time()` is where the slider stands.
export function createClipPanel({ send, time }) {
  const element = document.createElement('section');
  element.className = 'clip-panel';
  const hint = make('p', 'dim', element);
  hint.textContent = words.panel.none;
  const body = make('div', 'clip-body', element);
  let clip = null;
  const rename = (value) => {
    const name = value.trim();
    if (name && clip && name !== clip.name) send({ type: 'renameClip', id: clip.id, name });
    else field.value = clip?.name ?? '';
  };
  const field = textField({ label: words.square.name, onCommit: rename, onCancel: () => { field.value = clip?.name ?? ''; } });
  const nameLine = document.createElement('div');
  nameLine.className = 'name-line';
  nameLine.append(field, button({ label: words.panel.play, onClick: () => send({ type: 'openPreview', id: clip.id }) }));
  const times = document.createElement('span');
  times.className = 'dim';
  const include = tickBox({ label: words.panel.include, onChange: (included) => send({ type: 'includeClip', id: clip.id, included }) });
  const exportClip = button({ label: words.panel.exportClip, onClick: () => send({ type: 'startExport', id: clip.id }) });
  const exportStill = button({ label: words.panel.exportStill, onClick: () => send({ type: 'exportStill', id: clip.id, time: time() }) });
  exportStill.title = words.panel.exportStillHint;
  const exportLine = document.createElement('div');
  exportLine.className = 'export-line';
  exportLine.append(include, exportStill, exportClip);
  const loop = createLoopControl({ send, clipId: () => clip.id });
  const shape = createShapeControl({ send });
  const freeSize = createFreeSize({ send });
  body.append(nameLine, times, exportLine, shape.element, freeSize.element, loop.element);
  make('h2', '', body).textContent = words.panel.destinations;
  const list = make('ul', 'destinations', body);
  const adder = createDestinationAdder({ send, clipId: () => clip.id });
  body.append(adder.element);
  let rows = null;

  return {
    element,
    update(sheet) {
      // The table of sites never changes, so its rows are built once.
      rows ??= sheet.destinations.map((destination) => {
        const row = createDestinationRow(destination, { send, clipId: () => clip.id, ladder: sheet.ladder, onRemove: adder.focus });
        list.append(row.element);
        return row;
      });
      const next = sheet.clips.find(({ id }) => id === sheet.selected) ?? null;
      // A name being typed is left alone while it is still the same clip's.
      const typing = document.activeElement === field && next?.id === clip?.id;
      // Another clip is shown from its name down.
      if (next?.id !== clip?.id) element.scrollTop = 0;
      clip = next;
      hint.hidden = Boolean(clip);
      body.hidden = !clip;
      if (!clip) return;
      if (!typing) field.value = clip.name;
      const length = clip.end - clip.start;
      const line = words.panel.times(formatTime(clip.start), formatTime(clip.end), formatLength(length));
      times.textContent = clip.playedSeconds === length ? line : words.panel.playing(line, formatLength(clip.playedSeconds));
      shape.update(clip, sheet);
      freeSize.update(clip, sheet);
      loop.update(clip);
      include.input.checked = clip.included;
      exportClip.disabled = !canExportClip(clip, sheet);
      exportStill.disabled = !canExportStill(sheet);
      for (const row of rows) row.update(clip, sheet);
      adder.update(clip, sheet);
    },
  };
}
