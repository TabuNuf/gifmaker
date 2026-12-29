// A store that keeps projects as text in memory, as the files would.
export function memoryStore() {
  const files = new Map();
  const store = {
    files,
    failing: false,
    saved: 0,
    async listProjects() { return [...files.values()].map((text) => JSON.parse(text)); },
    async loadProject(id) { return files.has(id) ? JSON.parse(files.get(id)) : null; },
    async saveProject(project) {
      if (store.failing) throw new Error('disk full');
      store.saved += 1;
      files.set(project.id, JSON.stringify(project));
    },
    async removeProject(id) { files.delete(id); },
  };
  return store;
}

// Ids and times that count up, so a test can name them.
export function counters() {
  let ids = 0;
  let time = 0;
  return { newId: () => `p${(ids += 1)}`, now: () => (time += 1) };
}

// The one file of games, kept as text in memory.
export function memoryGames(text = null) {
  const store = {
    text,
    failing: false,
    async load() { return store.text === null ? null : JSON.parse(store.text); },
    async save(data) {
      if (store.failing) throw new Error('disk full');
      store.text = JSON.stringify(data);
    },
  };
  return store;
}
