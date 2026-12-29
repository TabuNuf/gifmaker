// Facade: the one thing the shell calls. Holds the open project and what the windows are told.
//
// The project is saved as it changes, and before another one takes its place. A recording that
// cannot be opened, or a project that cannot be saved, leaves the open one as it was.
import { Results } from '../results/index.js';
import { Exporting } from './exporting.js';
import { Games } from './games.js';
import { NOTHING_OPEN, OpenProject } from './openProject.js';
import { refuse } from './probing.js';
import { Saving } from './saving.js';
import { Shelf } from './shelf.js';
import { buildMainSheet, buildPreviewSheet, fileName } from './sheet.js';
import { Sources } from './sources.js';

export class Workspace {
  #library;
  #sources;
  #shelf;
  #saving;
  #exporting;
  #games;
  #missingTools;
  // Null without the tools to make files, and once the app is quitting.
  #results = null;
  // The open project the results are of.
  #followed = null;
  #listeners = [];
  #open = null;
  // Goes up with every project opened, so that a window never takes one for another.
  #recordingId = 0;
  #notice = null;
  #asked = 0;
  #opening = false;

  constructor({ encoder, output, library, squares, missingTools = [], saveDelay = 500, resultsDelay = 500 }) {
    this.#library = library;
    this.#sources = new Sources({ encoder, library });
    this.#shelf = new Shelf(library);
    this.#games = new Games(squares);
    this.#missingTools = missingTools;
    this.#saving = new Saving({
      library,
      delay: saveDelay,
      snapshot: () => this.#open?.data() ?? null,
      onResult: (saved) => this.#saved(saved),
    });
    if (!missingTools.some((tool) => tool === 'ffmpeg' || tool === 'gifski')) {
      this.#results = new Results({ encoder, delay: resultsDelay, onChange: () => this.#changed() });
    }
    this.#exporting = new Exporting({
      encoder,
      output,
      saving: this.#saving,
      onStart: () => this.#results?.hold(),
      onEnd: () => this.#results?.release(),
      onChange: () => this.#changed(),
    });
  }

  onChange(listener) {
    this.#listeners.push(listener);
  }

  mainSheet() {
    return buildMainSheet({
      ...(this.#open?.facts() ?? NOTHING_OPEN),
      recordingId: String(this.#recordingId),
      notice: this.#notice,
      missingTools: this.#missingTools,
      opening: this.#opening,
      exports: { ...this.#exporting.facts(this.#open), rows: this.#open?.exportRows() ?? [] },
      projects: this.#shelf.projects(),
      ...this.#games.facts(this.#open?.game ?? null),
      resultOf: (clip, target) => this.#results?.of(clip, target) ?? null,
    });
  }

  previewSheet() {
    return buildPreviewSheet({
      recording: this.#open?.recording ?? null,
      recordingId: String(this.#recordingId),
      clip: this.#open?.selectedClip() ?? null,
      resultOf: (clip, target) => this.#results?.of(clip, target) ?? null,
    });
  }

  // The path of the open recording when the id is its own, null for any other.
  recordingPath(id) {
    return this.#open && id === String(this.#recordingId) ? this.#open.recording.path : null;
  }

  // { path, format } of a made file of the open project, or null.
  resultFor(id) {
    return this.#results?.file(id) ?? null;
  }

  // For a quit: stops the work in the background, for good.
  stopBackground() {
    this.#results?.clear();
    this.#results = null;
  }

  async loadProjects() {
    await this.#refresh();
    this.#changed();
  }

  // Resolves when everything changed so far is written, or has failed to be.
  async flush() {
    await this.#saving.settle();
    await this.#library.settled();
    await this.#games.settled();
  }

  async apply(intent) {
    switch (intent.type) {
      case 'open': return this.open(intent.path);
      case 'openProject': return this.#switchTo(() => this.#sources.saved(intent.id));
      case 'newProject': return this.#newProject(intent.id);
      case 'showProjects': return this.#switchTo(async () => ({ project: async () => null }), { reads: false });
      case 'renameProject': return this.#renameProject(intent);
      case 'removeProject': return this.#removeProject(intent.id);
      // Only the shell sends this one, with a path the user chose.
      case 'relinkProject': return this.#relinkProject(intent);
      case 'startExport': return this.startExport(intent);
      case 'exportStill': return this.#exporting.still(this.#open, { clipId: intent.id, time: intent.time });
      case 'cancelExport': return this.cancelExport();
      case 'setGame': case 'saveSquare': case 'removeSquare': case 'addSaved': return this.#editGames(intent);
      default: return this.#edit(intent);
    }
  }

  // Opens the latest project of the recording, or makes one.
  async open(path) {
    return this.#switchTo(() => this.#sources.latest(path));
  }

  // One clip by its id, or only its files for one destination, or every ticked clip. `existing` answers the question about files already there.
  async startExport({ id: clipId, destination, existing } = {}) {
    return this.#exporting.start(this.#open, { clipId, destination, existing });
  }

  cancelExport() {
    this.#exporting.cancel();
  }

  async #edit(intent) {
    if (!this.#open) return;
    if (this.#open.edit(intent)) this.#saving.touch();
    this.#changed();
  }

  // What changes is told at once; a write that failed is told when it has.
  async #editGames(intent) {
    if (!this.#open) return;
    if (this.#games.apply(this.#open, intent)) this.#saving.touch();
    this.#changed();
    const saved = await this.#games.settled();
    if (saved && this.#notice?.key !== 'games.notSaved') return;
    this.#notice = saved ? null : { key: 'games.notSaved' };
    this.#changed();
  }

  // Another project on the recording of the one named, or else of the open one.
  async #newProject(id) {
    const open = this.#open;
    if (!id && !open) return undefined;
    return this.#switchTo(() => this.#sources.another(id, open));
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
    if (open && this.#exporting.running) {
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
      const { from, ...next } = await this.#sources.moved(id, path);
      this.#exporting.refuseWhileRunning();
      // The open project is saved again later, so it has to know the new place too.
      if (this.#open?.recording.path === from) this.#open.moveRecording(path);
      await this.#library.relink(from, path).catch(() => {
        throw refuse('project.notRelinked', { id, name: fileName(from) });
      });
      return next;
    });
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
      this.#exporting.refuseWhileRunning();
      const { recording, project } = await prepare();
      // An edit that arrives while the next one is read is written first.
      while (!next && asked === this.#asked) {
        if (!(await this.#saving.settle())) throw refuse('project.notSaved');
        const found = await project();
        this.#exporting.refuseWhileRunning();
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
    if (next.project.changed !== null) return;
    this.#games.adopt(this.#open);
    this.#saving.touch();
  }

  #cancelOpening() {
    this.#asked += 1;
    this.#opening = false;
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

  // The results are those of the open project as it is now.
  #follow() {
    if (!this.#results) return;
    if (this.#open !== this.#followed) {
      this.#followed = this.#open;
      this.#results.clear();
    }
    if (!this.#open) return;
    const { recording, clips, selected } = this.#open;
    this.#results.want({ recording, clips: clips.clips(), selected });
  }

  #changed() {
    this.#follow();
    this.#listeners.forEach((listener) => listener());
  }
}
