// Facade: the one thing the shell calls. Holds the open recording, its clips and the export.
import { createRecording } from '../recording/index.js';
import { ClipList } from '../clips/index.js';
import { FitSearch } from '../fit/index.js';
import { ExportRun } from '../export/index.js';
import { buildMainSheet, buildPreviewSheet } from './sheet.js';

const refuse = (key) => Object.assign(new Error(key), { key });

export class Workspace {
  #encoder;
  #output;
  #missingTools;
  #listeners = [];
  #recording = null;
  #recordingId = 0;
  #clips = null;
  #selected = null;
  #notice = null;
  #asked = 0;
  #opening = false;
  #run = null;
  #running = false;
  #exportNames = new Map();

  constructor({ encoder, output, missingTools = [] }) {
    this.#encoder = encoder;
    this.#output = output;
    this.#missingTools = missingTools;
  }

  onChange(listener) {
    this.#listeners.push(listener);
  }

  mainSheet() {
    const rows = this.#run?.rows() ?? [];
    return buildMainSheet({
      recording: this.#recording,
      recordingId: String(this.#recordingId),
      clips: this.#clips?.clips() ?? [],
      selected: this.#selected,
      notice: this.#notice,
      missingTools: this.#missingTools,
      opening: this.#opening,
      exports: { running: this.#running, rows: rows.map((row) => ({ ...row, name: this.#exportNames.get(row.clip) })) },
    });
  }

  previewSheet() {
    return buildPreviewSheet({
      recording: this.#recording,
      recordingId: String(this.#recordingId),
      clip: this.#clips?.clips().find(({ id }) => id === this.#selected) ?? null,
    });
  }

  // The path of the open recording when the id is its own, null for any other.
  recordingPath(id) {
    return this.#recording && id === String(this.#recordingId) ? this.#recording.path : null;
  }

  async apply(intent) {
    if (intent.type === 'open') return this.open(intent.path);
    if (intent.type === 'startExport') return this.startExport();
    if (intent.type === 'cancelExport') return this.cancelExport();
    if (!this.#clips) return undefined;
    try {
      this.#edit(intent);
    } catch (error) {
      // A window can act on a clip that has just been deleted; its next sheet puts it right.
      if (error.key !== 'clips.unknown') throw error;
    }
    return this.#changed();
  }

  // A recording that cannot be opened leaves the open one as it was, with a notice.
  async open(path) {
    this.#asked += 1;
    const asked = this.#asked;
    this.#notice = null;
    this.#opening = true;
    this.#changed();
    let recording = null;
    let notice = null;
    try {
      if (this.#running) throw refuse('recording.exporting');
      if (!/\.mp4$/i.test(path)) throw refuse('recording.notMp4');
      recording = createRecording(await this.#encoder.probe(path));
      if (this.#running) throw refuse('recording.exporting');
    } catch (error) {
      notice = { key: error.key ?? 'recording.unreadable' };
    }
    // Another one was asked for meanwhile, and that one counts.
    if (asked !== this.#asked) return;
    this.#opening = false;
    this.#notice = notice;
    if (!notice) this.#take(recording);
    this.#changed();
  }

  // Runs on the clips as they are now; later edits wait for the next export.
  async startExport() {
    if (!this.#clips || this.#running) return;
    const clips = this.#clips.clips();
    const run = new ExportRun({
      recording: this.#recording,
      clips,
      fitSearch: new FitSearch({ encoder: this.#encoder }),
      output: this.#output,
      onChange: () => this.#changed(),
    });
    if (run.rows().length === 0) return;
    this.#exportNames = new Map(clips.map(({ id, name }) => [id, name]));
    this.#run = run;
    this.#running = true;
    try {
      await run.start();
    } finally {
      this.#running = false;
      this.#changed();
    }
  }

  cancelExport() {
    if (this.#running) this.#run.cancel();
  }

  #take(recording) {
    this.#recording = recording;
    this.#recordingId += 1;
    this.#clips = new ClipList(recording);
    this.#selected = null;
    this.#run = null;
  }

  #edit(intent) {
    const clips = this.#clips;
    const { id } = intent;
    switch (intent.type) {
      case 'selectClip': this.#selected = this.#clip(id) ? id : this.#selected; break;
      case 'addClip': this.#selected = clips.add(intent.name, intent.square, intent.start).id; break;
      case 'renameClip': clips.rename(id, intent.name); break;
      case 'moveClip': clips.move(id, intent.start); break;
      case 'trimClip': clips.trim(id, intent.start, intent.end); break;
      case 'reshapeClip': clips.reshape(id, intent.square); break;
      case 'duplicateClip': this.#selected = clips.duplicate(id).id; break;
      case 'removeClip': this.#remove(id); break;
      case 'includeClip': clips.include(id, intent.included); break;
      case 'setTarget': this.#setTarget(intent); break;
      case 'setSound': this.#setSound(intent); break;
      case 'setLoop': clips.setLoop(id, { plays: intent.plays, direction: intent.direction }); break;
      case 'setWidth': clips.setWidth(id, intent.destination, intent.width); break;
      default: throw refuse('intent.unknown');
    }
  }

  #clip(id) {
    return this.#clips.clips().find((clip) => clip.id === id);
  }

  // The selection goes to the clip that takes its place.
  #remove(id) {
    const at = this.#clips.clips().findIndex((clip) => clip.id === id);
    this.#clips.remove(id);
    const left = this.#clips.clips();
    if (this.#selected === id) this.#selected = (left[at] ?? left.at(-1))?.id ?? null;
  }

  #setTarget({ id, destination, format, on }) {
    const others = (this.#clip(id)?.targets ?? [])
      .filter((target) => target.destination !== destination || target.format !== format);
    this.#clips.setTargets(id, on ? [...others, { destination, format }] : others);
  }

  #setSound({ id, destination, format, sound }) {
    const targets = (this.#clip(id)?.targets ?? []).map((target) => (
      target.destination === destination && target.format === format ? { ...target, sound } : target));
    this.#clips.setTargets(id, targets);
  }

  #changed() {
    this.#listeners.forEach((listener) => listener());
  }
}
