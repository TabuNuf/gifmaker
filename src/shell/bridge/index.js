// Takes intents from the windows to the workspace, and its sheets back.
import { readIntent } from './intents.js';

export class Bridge {
  #workspace;
  #windows;
  #chooseFile;
  #showFile;
  // Goes up each time play is pressed, so that a preview that has finished starts again.
  #plays = 0;

  // `chooseFile` asks for a recording and gives its path or null; `showFile` opens a path in Finder.
  constructor({ workspace, windows, chooseFile, showFile }) {
    this.#workspace = workspace;
    this.#windows = windows;
    this.#chooseFile = chooseFile;
    this.#showFile = showFile;
    workspace.onChange(() => this.#send());
  }

  // False when the message was refused.
  async receive(message) {
    const intent = readIntent(message);
    if (!intent) return false;
    if (intent.type === 'ready') this.#send();
    else if (intent.type === 'chooseRecording') await this.#choose();
    else if (intent.type === 'findRecording') await this.#find(intent.id);
    else if (intent.type === 'showExport') this.#show(intent.row);
    else if (intent.type === 'openPreview') await this.#preview(intent.id);
    else if (intent.type === 'setPanes') this.#windows.keepPanes({ side: intent.side, timeline: intent.timeline, exports: intent.exports });
    else await this.#workspace.apply(intent);
    return true;
  }

  async #choose() {
    const path = await this.#chooseFile();
    if (path) await this.#workspace.apply({ type: 'open', path });
  }

  // The path of a moved recording comes from the file picker, never from a page.
  async #find(id) {
    const path = await this.#chooseFile();
    if (path) await this.#workspace.apply({ type: 'relinkProject', id, path });
  }

  async #preview(id) {
    await this.#workspace.apply({ type: 'selectClip', id });
    const { clip } = this.#workspace.previewSheet();
    // The clip can have been deleted meanwhile.
    if (!clip) return;
    this.#plays += 1;
    this.#windows.openPreview(clip.shape);
    this.#sendPreview();
  }

  // The page names a row of the export list, and only a file made for it is shown.
  #show(rowId) {
    const row = this.#workspace.mainSheet().exports.rows.find(({ id }) => id === rowId);
    if (row?.path) this.#showFile(row.path);
  }

  #send() {
    this.#windows.sendMain(this.#workspace.mainSheet());
    this.#sendPreview();
  }

  #sendPreview() {
    this.#windows.sendPreview({ ...this.#workspace.previewSheet(), plays: this.#plays });
  }
}
