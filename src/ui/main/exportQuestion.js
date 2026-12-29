// Asks what to do with files of an export that are already in Downloads.
import { confirm } from '../components/index.js';
import { words } from '../words.js';

export function createExportQuestion({ send }) {
  const say = words.exports;
  let dialog = null;
  // The last question shown. A sheet sent before its answer arrived still has it.
  let shown = null;

  function ask({ clip, destination, files, total }) {
    let answer = { type: 'cancelExport' };
    const about = { ...(clip === null ? {} : { id: clip }), ...(destination === null ? {} : { destination }) };
    const choose = (existing) => { answer = { type: 'startExport', existing, ...about }; };
    const asking = confirm({
      message: say.question(files, total),
      yes: say.overwrite,
      onYes: () => choose('overwrite'),
      other: { label: say.skip, onSelect: () => choose('skip') },
      no: say.cancel,
    });
    // Escape closes it too, and means Cancel.
    asking.addEventListener('close', () => {
      asking.remove();
      if (dialog !== asking) return;
      dialog = null;
      send(answer);
    });
    document.body.append(asking);
    asking.showModal();
    dialog = asking;
  }

  return {
    update({ exports: { question } }) {
      if (!question) {
        const gone = dialog;
        dialog = null;
        gone?.close();
      } else if (question.id !== shown) {
        shown = question.id;
        ask(question);
      }
    },
  };
}
