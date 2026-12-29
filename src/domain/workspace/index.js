// Facade: the one thing the shell calls. Holds the open project and the export.
//
// The project is saved as it changes, and before another one takes its place. A recording that
// cannot be opened, or a project that cannot be saved, leaves the open one as it was.
import { FitSearch } from '../fit/index.js';
import { OpenProject } from './openProject.js';
import { probe, probeChosen, probeSaved, refuse, sameMedia } from './probing.js';
import { Saving } from './saving.js';
import { Shelf } from './shelf.js';
import { buildMainSheet, buildPreviewSheet, fileName } from './sheet.js';

export class Workspace {
  #encoder;
  #output;
  #library;
  #shelf;
  #saving;
  #missingTools;
  #listeners = [];
  #open = null;
  // Goes up with every project opened, so that a window never takes one for another.
  #recordingId = 0;
  #notice = null;
  #asked = 0;
  #opening = false;
  #run = null;
  #running = false;

  constructor({ encoder, output, library, missingTools = [], saveDelay = 500 }) {
    this.#encoder = encoder;
    this.#output = output;
    this.#library = library;
    this.#shelf = new Shelf(library);
    this.#missingTools = missingTools;
    this.#saving = new Saving({
      library,
      delay: saveDelay,
      snapshot: () => this.#open?.data() ?? null,
      onResult: (saved) => this.#saved(saved),
    });
  }

  onChange(listener) {
    this.#listeners.push(listener);
  }

  mainSheet() {
    const open = this.#open;
    return buildMainSheet({
      recording: open?.recording ?? null,
      recordingId: String(this.#recordingId),
      clips: open?.clips.clips() ?? [],
      selected: open?.selected ?? null,
      notice: this.#notice,
      missingTools: this.#missingTools,
      opening: this.#opening,
      exports: { running: this.#running, rows: open?.exportRows() ?? [] },
      projects: this.#shelf.projects(),
      project: open && { id: open.id, name: open.name },
    });
  }

  previewSheet() {
    return buildPreviewSheet({
      recording: this.#open?.recording ?? null,
      recordingId: String(this.#recordingId),
      clip: this.#open?.selectedClip() ?? null,
    });
  }

  // The path of the open recording when the id is its own, null for any other.
  recordingPath(id) {
    return this.#open && id === String(this.#recordingId) ? this.#open.recording.path : null;
  }

  async loadProjects() {
    await this.#refresh();
    this.#changed();
  }

  // Resolves when everything changed so far is written, or has failed to be.
  async flush() {
    await this.#saving.settle();
    await this.#library.settled();
  }

  async apply(intent) {
    switch (intent.type) {
      case 'open': return this.open(intent.path);
      case 'openProject': return this.#openProject(intent.id);
      case 'newProject': return this.#newProject(intent.id);
      case 'showProjects': return this.#showProjects();
      case 'renameProject': return this.#renameProject(intent);
      case 'removeProject': return this.#removeProject(intent.id);
      // Only the shell sends this one, with a path the user chose.
      case 'relinkProject': return this.#relinkProject(intent);
      case 'startExport': return this.startExport();
      case 'cancelExport': return this.cancelExport();
      default: return this.#edit(intent);
    }
  }

  // Opens the latest project of the recording, or makes one.
  async open(path) {
    return this.#switchTo(async () => {
      const recording = await probe(this.#encoder, path);
      return {
        recording,
        project: async () => {
          const latest = await this.#library.latestFor(recording.path);
          return latest && sameMedia(latest.recording, recording) ? latest : this.#library.create(recording);
        },
      };
    });
  }

  // Runs on the clips as they are now; later edits wait for the next export.
  async startExport() {
    if (!this.#open || this.#running) return;
    const run = this.#open.exportRun({
      fitSearch: new FitSearch({ encoder: this.#encoder }),
      output: this.#output,
      onChange: () => {
        this.#saving.touch();
        this.#changed();
      },
    });
    if (!run) return;
    this.#run = run;
    this.#running = true;
    try {
      await run.start();
    } finally {
      this.#running = false;
      this.#saving.touch();
      this.#changed();
      await this.#saving.flush();
    }
  }

  cancelExport() {
    if (this.#running) this.#run.cancel();
  }

  async #edit(intent) {
    if (!this.#open) return;
    try {
      this.#open.edit(intent);
      if (intent.type !== 'selectClip') this.#saving.touch();
    } catch (error) {
      // A window can act on a clip that has just been deleted; its next sheet puts it right.
      if (error.key !== 'clips.unknown') throw error;
    }
    this.#changed();
  }

  async #openProject(id) {
    return this.#switchTo(async () => ({
      recording: await probeSaved(this.#encoder, await this.#load(id)),
      project: () => this.#load(id),
    }));
  }

  // Another project on the recording of the one named, or else of the open one.
  async #newProject(id) {
    const open = this.#open;
    if (!id && !open) return undefined;
    return this.#switchTo(async () => {
      const source = id ? await this.#load(id) : open;
      const recording = await probeSaved(this.#encoder, source);
      return { recording, project: () => this.#library.create(recording) };
    });
  }

  async #showProjects() {
    return this.#switchTo(async () => ({ project: async () => null }), { reads: false });
  }

  async #renameProject({ id, name }) {
    const next = name.trim();
    if (!next) return this.#changed();
    if (this.#open?.id === id) {
      this.#open.name = next;
      this.#saving.touch();
      this.#changed();
      return this.#saving.flush();
    }
    this.#cancelOpening();
    await this.#library.rename(id, next).catch(() => { this.#notice = { key: 'project.notSaved' }; });
    await this.#refresh();
    return this.#changed();
  }

  async #removeProject(id) {
    const open = this.#open?.id === id;
    if (open && this.#running) {
      this.#notice = { key: 'recording.exporting' };
      return this.#changed();
    }
    this.#cancelOpening();
    if (open) {
      this.#saving.discard();
      this.#open = null;
    }
    await this.#library.remove(id).catch(() => { this.#notice = { key: 'project.notRemoved' }; });
    await this.#refresh();
    return this.#changed();
  }

  async #relinkProject({ id, path }) {
    return this.#switchTo(async () => {
      const saved = await this.#load(id);
      const recording = await probeChosen(this.#encoder, saved, path);
      this.#refuseWhileExporting();
      const from = saved.recording.path;
      // The open project is saved again later, so it has to know the new place too.
      if (this.#open?.recording.path === from) this.#open.moveRecording(path);
      await this.#library.relink(from, path).catch(() => {
        throw refuse('project.notRelinked', { id, name: fileName(from) });
      });
      return { recording, project: () => this.#load(id) };
    });
  }

  async #load(id) {
    const project = await this.#library.open(id);
    if (!project) throw refuse('project.unreadable');
    return project;
  }

  // Every way into and out of a project goes through here. The last one asked for wins, and the
  // open one is written before it is let go. `prepare` gives the recording and how to get the project.
  async #switchTo(prepare, { reads = true } = {}) {
    this.#asked += 1;
    const asked = this.#asked;
    this.#notice = null;
    this.#opening = reads;
    this.#changed();
    let next = null;
    let notice = null;
    try {
      this.#refuseWhileExporting();
      const { recording, project } = await prepare();
      // An edit that arrives while the next one is read is written first.
      while (!next && asked === this.#asked) {
        if (!(await this.#saving.settle())) throw refuse('project.notSaved');
        const found = await project();
        this.#refuseWhileExporting();
        if (!this.#saving.dirty) next = { recording, project: found };
      }
    } catch (error) {
      notice = { key: error.key ?? 'recording.unreadable', ...error.about };
    }
    // Another one was asked for meanwhile, and that one counts.
    if (asked !== this.#asked) return;
    this.#opening = false;
    this.#notice = notice;
    if (next?.project) this.#take(next);
    else if (next) {
      this.#open = null;
      await this.#refresh();
    }
    this.#changed();
    // A new project is written at once.
    if (next?.project?.changed === null) await this.#saving.flush();
  }

  #take(next) {
    this.#recordingId += 1;
    this.#open = new OpenProject(next);
    if (next.project.changed === null) this.#saving.touch();
  }

  #cancelOpening() {
    this.#asked += 1;
    this.#opening = false;
  }

  #refuseWhileExporting() {
    if (this.#running) throw refuse('recording.exporting');
  }

  async #saved(saved) {
    if (!saved) this.#notice = { key: 'project.notSaved' };
    else {
      if (this.#notice?.key === 'project.notSaved') this.#notice = null;
      await this.#refresh();
    }
    this.#changed();
  }

  async #refresh() {
    await this.#shelf.refresh().catch(() => { this.#notice = { key: 'project.unreadable' }; });
  }

  #changed() {
    this.#listeners.forEach((listener) => listener());
  }
}
