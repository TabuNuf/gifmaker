// What is said of a real file's size, and the words of the quality list.
import { formatSize, ofLimit, words } from '../words.js';
import { rowText } from './exportList.js';

export const stepOptions = (ladder) => [
  { value: '', label: words.sizes.automatic },
  ...ladder.map(({ framesPerSecond, quality, widthPercent }, at) => {
    const label = words.sizes.step(at + 1, framesPerSecond, quality);
    return { value: at + 1, label: widthPercent < 100 ? words.sizes.narrowed(label, widthPercent) : label };
  }),
];

// { text, warning } for a ticked file of the clip, or null when it is not being made.
export function sizeLine({ destination: id, format, result }, { destination, ladder }) {
  if (!result) return null;
  const { state, bytes, limit, step, reason } = result;
  // The row's own warning already says it.
  if (reason === 'wrongShape') return null;
  if (state === 'waiting' || state === 'working') return { text: words.sizes.working, warning: false };
  if (state === 'failed') return { text: words.reasons[reason] ?? words.reasons['export.failed'], warning: true };
  if (state === 'done') {
    const size = ofLimit(bytes, limit);
    const used = format === 'gif' ? ladder[step - 1] : null;
    return { text: used ? words.sizes.settings(size, used.framesPerSecond, used.quality) : size, warning: false };
  }
  // A step chosen by hand made a file that is over; Automatic found none that fits.
  if (step !== null) return { text: words.sizes.over(formatSize(bytes), formatSize(limit)), warning: true };
  return { text: rowText({ state, destination: id, format, bytes, limit }, [destination]).detail, warning: true };
}

export function pageLine(page) {
  if (!page) return null;
  return { text: words.sizes.page(ofLimit(page.bytes, page.limit), page.pending), warning: page.over };
}
