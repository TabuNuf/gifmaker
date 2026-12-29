// Every file of the running or last export, with its state and size. Also the sizes and rules around it.
import { button, statusChip } from '../components/index.js';
import { formatSize, words } from '../words.js';
import { formatTime } from './time.js';

export { formatSize };

const make = (tag, className, parent) => {
  const element = parent.appendChild(document.createElement(tag));
  element.className = className;
  return element;
};
const KINDS = { waiting: 'info', working: 'info', done: 'done', doesNotFit: 'warning', failed: 'failure', cancelled: 'info', skipped: 'info' };

export const canExport = ({ clips, missingTools }) => (
  missingTools.length === 0 && clips.some((clip) => clip.included && clip.targets.length > 0));

// One clip, or its files for one destination, on its own: the clip's tick for the full export does not count.
export const canExportClip = ({ targets }, { missingTools, exports }) => (
  missingTools.length === 0 && !exports.running && targets.length > 0);

// A PNG needs no destination.
export const canExportStill = ({ missingTools, exports }) => missingTools.length === 0 && !exports.running;

// What a row is: a site's file, or a PNG at a time.
export const rowWhat = ({ destination, format, time }) => (format === 'png'
  ? words.exports.still(formatTime(time))
  : words.exports.row(words.destinations[destination], words.formats[format]));

// What a row says: its state, the mark it gets and the line under it.
export function rowText({ state, destination, format, bytes, limit, reason }, destinations) {
  const say = words.exports;
  let detail = '';
  if (state === 'done') detail = formatSize(bytes);
  if (state === 'skipped') detail = say.alreadyThere;
  if (state === 'failed') detail = words.reasons[reason] ?? words.reasons['export.failed'];
  if (state === 'doesNotFit') {
    const mp4 = format === 'gif' && destinations.find(({ id }) => id === destination)?.formats.includes('mp4');
    const size = bytes === null ? say.tooBig(formatSize(limit)) : say.over(formatSize(bytes), formatSize(limit));
    detail = `${size} ${mp4 ? say.shortenOrMp4 : say.shorten}`;
  }
  return { kind: KINDS[state], label: say[state], detail };
}

export function createExportList({ send }) {
  const element = document.createElement('section');
  element.className = 'export-list';
  const head = make('div', 'section-head', element);
  make('h2', '', head).textContent = words.exports.title;
  let finished = null;
  const show = button({ label: words.exports.show, onClick: () => send({ type: 'showExport', row: finished }) });
  head.append(show);
  const list = make('ul', 'export-rows', element);
  const rows = new Map();

  function addRow(id) {
    const item = make('li', 'export-row', list);
    const title = make('span', 'export-name', item);
    const chip = item.appendChild(statusChip({ text: '' }));
    const what = make('span', 'dim', item);
    const detail = make('span', 'export-detail', item);
    rows.set(id, { item, title, chip, what, detail });
    return rows.get(id);
  }

  return {
    element,
    update({ exports, destinations }) {
      element.hidden = exports.rows.length === 0;
      // All files share a folder, so any one that is there opens it.
      finished = exports.rows.find(({ state }) => state === 'done' || state === 'skipped')?.id ?? null;
      show.hidden = exports.running || !finished;
      for (const [id, { item }] of rows) {
        if (exports.rows.some((row) => row.id === id)) continue;
        item.remove();
        rows.delete(id);
      }
      exports.rows.forEach((row, i) => {
        const { item, title, chip, what, detail } = rows.get(row.id) ?? addRow(row.id);
        if (list.children[i] !== item) list.insertBefore(item, list.children[i] ?? null);
        const text = rowText(row, destinations);
        title.textContent = row.name;
        chip.className = `status-chip status-${text.kind}`;
        chip.textContent = text.label;
        what.textContent = rowWhat(row);
        detail.textContent = text.detail;
      });
    },
  };
}
