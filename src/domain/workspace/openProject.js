// The project being worked on: its recording, clips, selection and export list.
import { ClipList } from '../clips/index.js';
import { ExportRun, StillRun } from '../export/index.js';
import { createRecording } from '../recording/index.js';
import { applyEdit } from './edits.js';

// What a sheet says of the project when none is open.
export const NOTHING_OPEN = Object.freeze({ recording: null, clips: Object.freeze([]), selected: null, project: null });

export class OpenProject {
  #run = null;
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
  // With a destination too, only its files for that one are made.
  exportRun({ clipId = null, destination = null, fitSearch, output, onChange }) {
    const all = this.clips.clips();
    const wanted = (target) => destination === null || target.destination === destination;
    const clips = clipId === null ? all : all.filter(({ id }) => id === clipId)
      .map((clip) => ({ ...clip, included: true, targets: clip.targets.filter(wanted) }));
    const run = new ExportRun({ recording: this.recording, folder: this.name, clips, fitSearch, output, onChange });
    return run.rows().length === 0 ? null : run;
  }

  // A PNG of the clip's square at a time in the recording, or null when the clip is gone.
  stillRun({ clipId, time, encoder, output, onChange }) {
    const clip = this.clips.clips().find(({ id }) => id === clipId);
    return clip ? new StillRun({ recording: this.recording, folder: this.name, clip, time, encoder, output, onChange }) : null;
  }

  // The run's files take the place of the last export list.
  listRun(run) {
    this.#run = run;
  }

  exportRows() {
    return this.#run?.rows() ?? this.#rows;
  }

  // What is saved.
  data() {
    const { id, name, recording, game } = this;
    return { id, name, recording, game, clips: this.clips.clips(), exports: this.exportRows() };
  }
}
