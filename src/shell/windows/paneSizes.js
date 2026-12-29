// The sizes the main window's areas were dragged to, in pixels. Null leaves an area at its usual size.
const NAMES = ['side', 'timeline', 'exports'];
const MOST = 10000;

const clean = (sizes) => Object.fromEntries(NAMES.map((name) => {
  const size = sizes?.[name];
  return [name, Number.isFinite(size) && size > 0 && size <= MOST ? size : null];
}));

export class PaneSizes {
  #store;
  #sizes = clean(null);
  #saving = Promise.resolve();

  constructor({ store }) {
    this.#store = store;
  }

  // Sizes that cannot be read are not worth a notice: the window opens as it does the first time.
  async load() {
    this.#sizes = clean(await this.#store.load().catch(() => null));
  }

  sizes() {
    return this.#sizes;
  }

  keep(sizes) {
    this.#sizes = clean(sizes);
    const data = { version: 1, ...this.#sizes };
    this.#saving = this.#saving.then(() => this.#store.save(data)).catch((error) => console.error(error));
  }

  // Done when the last sizes are on the disk.
  settled() {
    return this.#saving;
  }
}
