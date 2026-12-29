// Export in the top bar, and Cancel in its place while it runs.
import { button } from '../components/index.js';
import { words } from '../words.js';
import { canExport } from './exportList.js';

export function createExportButtons({ send }) {
  const start = button({ label: words.exports.start, variant: 'primary', onClick: () => send({ type: 'startExport' }) });
  const cancel = button({ label: words.exports.cancel, onClick: () => send({ type: 'cancelExport' }) });
  return {
    elements: [start, cancel],
    update(sheet) {
      const { running } = sheet.exports;
      start.hidden = running;
      cancel.hidden = !running;
      start.disabled = !canExport(sheet);
    },
  };
}
