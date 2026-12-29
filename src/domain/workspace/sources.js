// Where the next open project comes from: its recording, read now, and how to get the project itself.
import { probe, probeChosen, probeSaved, refuse, sameMedia } from './probing.js';

export class Sources {
  #encoder;
  #library;

  constructor({ encoder, library }) {
    this.#encoder = encoder;
    this.#library = library;
  }

  // The latest project of the recording, or a new one.
  async latest(path) {
    const recording = await probe(this.#encoder, path);
    return {
      recording,
      project: async () => {
        const latest = await this.#library.latestFor(recording.path);
        return latest && sameMedia(latest.recording, recording) ? latest : this.#library.create(recording);
      },
    };
  }

  async saved(id) {
    return { recording: await probeSaved(this.#encoder, await this.#load(id)), project: () => this.#load(id) };
  }

  // A new project on the recording of the one named, or else of the open one.
  async another(id, open) {
    const recording = await probeSaved(this.#encoder, id ? await this.#load(id) : open);
    return { recording, project: () => this.#library.create(recording) };
  }

  // A saved project with its recording at another place; `from` is where it was.
  async moved(id, path) {
    const saved = await this.#load(id);
    const recording = await probeChosen(this.#encoder, saved, path);
    return { recording, project: () => this.#load(id), from: saved.recording.path };
  }

  async #load(id) {
    const project = await this.#library.open(id);
    if (!project) throw refuse('project.unreadable');
    return project;
  }
}
