// The list of all projects, as last read.
import { projectSummary } from './sheet.js';

export class Shelf {
  #library;
  #projects = [];
  #asked = 0;

  constructor(library) {
    this.#library = library;
  }

  projects() {
    return this.#projects;
  }

  // Throws when the projects cannot be read; the list then stays as it was.
  async refresh() {
    this.#asked += 1;
    const asked = this.#asked;
    const projects = await this.#library.list();
    if (asked === this.#asked) this.#projects = projects.map(projectSummary);
  }
}
