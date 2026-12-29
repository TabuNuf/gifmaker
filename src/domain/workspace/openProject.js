// The project being worked on: its recording, clips, selection and export list.
import { ClipList } from '../clips/index.js';
import { ExportRun } from '../export/index.js';
import { createRecording } from '../recording/index.js';
import { applyEdit } from './edits.js';

// What a sheet says of the project when none is open.
export const NOTHING_OPEN = Object.freeze({ recording: null, clips: Object.freeze([]), selected: null, project: null });

export class OpenProject {
  #run = null;
  // Clip names as they were when the run began.
  #names = new Map();
  // The export list the project was saved with, until a new run takes its place.
  #rows;

  constructor({ recording, project }) {
    this.id = project.id;
    this.name = project.name;
    this.recording = recording;
    this.clips = new ClipList(recording);
    this.clips.restore(project.clips);
    this.selected = null;
    // The id of its game, or null.
    this.game = project.game ?? null;
    this.#rows = project.exports;
  }

  // The same video at another place.
  moveRecording(path) {
    this.recording = createRecording({ ...this.recording, path });
  }

  selectedClip() {
    return this.clips.clips().find(({ id }) => id === this.selected) ?? null;
  }

  // True when the edit has changed something that is saved.
  edit(intent) {
    try {
      this.selected = applyEdit(this.clips, this.selected, intent);
      return intent.type !== 'selectClip';
    } catch (error) {
      // A window can act on a clip that has just been deleted; its next sheet puts it right.
      if (error.key !== 'clips.unknown') throw error;
      return false;
    }
  }

  // What a sheet says of it.
  facts() {
    const { id, name, recording, selected } = this;
    return { recording, clips: this.clips.clips(), selected, project: { id, name } };
  }

  // A run over the clips as they are now, or null when there is nothing to make.
  // A clip asked for by its id is made alone, also when it is left out of the full export.
  exportRun({ clipId = null, fitSearch, output, onChange }) {
    const all = this.clips.clips();
    const clips = clipId === null ? all : all.filter(({ id }) => id === clipId).map((clip) => ({ ...clip, included: true }));
    const run = new ExportRun({ recording: this.recording, folder: this.name, clips, fitSearch, output, onChange });
    if (run.rows().length === 0) return null;
    this.#names = new Map(clips.map(({ id, name }) => [id, name]));
    this.#run = run;
    return run;
  }

  exportRows() {
    if (!this.#run) return this.#rows;
    return this.#run.rows().map((row) => ({ ...row, name: this.#names.get(row.clip) }));
  }

  // What is saved.
  data() {
    const { id, name, recording, game } = this;
    return { id, name, recording, game, clips: this.clips.clips(), exports: this.exportRows() };
  }
}
