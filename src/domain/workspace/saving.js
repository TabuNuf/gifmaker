// Writes the open project a moment after its last change, and at once when asked.
export class Saving {
  #library;
  #delay;
  #snapshot;
  #onResult;
  #timer = null;
  #dirty = false;
  #writing = Promise.resolve(true);

  // `snapshot` gives the open project as data, or null; `onResult` hears whether each write worked.
  constructor({ library, delay, snapshot, onResult }) {
    this.#library = library;
    this.#delay = delay;
    this.#snapshot = snapshot;
    this.#onResult = onResult;
  }

  get dirty() {
    return this.#dirty;
  }

  touch() {
    this.#dirty = true;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.flush(), this.#delay);
  }

  // Resolves false when the write failed; the change then waits for the next try.
  flush() {
    clearTimeout(this.#timer);
    const project = this.#dirty ? this.#snapshot() : null;
    this.#dirty = false;
    if (!project) return this.#writing;
    this.#writing = this.#library.save(project).then(
      async () => {
        await this.#onResult(true);
        return true;
      },
      async () => {
        this.#dirty = true;
        await this.#onResult(false);
        return false;
      },
    );
    return this.#writing;
  }

  // Writes until nothing is left to write. False when that could not be done.
  async settle() {
    do {
      if (!(await this.flush())) return false;
    } while (this.#dirty);
    return true;
  }

  // For a project that is about to be deleted.
  discard() {
    clearTimeout(this.#timer);
    this.#dirty = false;
  }
}
