// The games and the squares saved for each, so that the same crop is not drawn twice.
//
// GameStore, given to SquareLibrary:
//   load() -> Promise<object|null>: the parsed content, null when there is no file. Rejects for a file
//   that cannot be read or is of a newer version.
//   save(data) -> Promise: writes the whole.
import { shapeOf } from '../geometry/index.js';

const VERSION = 1;
const SIDES = ['x', 'y', 'width', 'height'];

const isText = (value) => typeof value === 'string' && value.trim() !== '';
const byName = (a, b) => a.name.localeCompare(b.name, 'en', { numeric: true, sensitivity: 'base' });
const sameGame = (a, b) => a.localeCompare(b, 'en', { sensitivity: 'accent' }) === 0;
const list = (value) => (Array.isArray(value) ? value : []);

// Shares of the picture, pulled inside it, or null. The least size depends on the recording, so it
// is applied when a clip is made of it.
function checkedSquare(square) {
  if (!SIDES.every((side) => Number.isFinite(square?.[side])) || square.width <= 0 || square.height <= 0) return null;
  const width = Math.min(square.width, 1);
  const height = Math.min(square.height, 1);
  const inside = (start, size) => Math.min(Math.max(start, 0), 1 - size);
  return { x: inside(square.x, width), y: inside(square.y, height), width, height };
}

// What is read is checked piece by piece: a bad square or game is left out, never all of them.
function checkedGames(data) {
  const games = [];
  for (const game of list(data?.games)) {
    if (!isText(game?.id) || !isText(game.name) || games.some(({ id, name }) => id === game.id || sameGame(name, game.name))) continue;
    const squares = [];
    for (const each of list(game.squares)) {
      const square = checkedSquare(each?.square);
      if (!square || !isText(each.id) || !isText(each.name) || squares.some(({ id, name }) => id === each.id || name === each.name)) continue;
      squares.push({ id: each.id, name: each.name, square, shape: shapeOf(each.shape)?.id ?? null });
    }
    games.push({ id: game.id, name: game.name, squares });
  }
  return games;
}

export class SquareLibrary {
  #store;
  #newId;
  #games = [];
  #last = null;
  // Set when what is on the disk could not be read, so that it is never written over.
  #unreadable = false;
  #writing = Promise.resolve(true);

  constructor({ store, newId }) {
    this.#store = store;
    this.#newId = newId;
  }

  async load() {
    try {
      const data = await this.#store.load();
      this.#games = checkedGames(data);
      this.#last = this.#games.some(({ id }) => id === data?.last) ? data.last : null;
      this.#unreadable = false;
    } catch {
      this.#unreadable = true;
    }
  }

  games() {
    return this.#games.map(({ id, name }) => ({ id, name })).sort(byName);
  }

  // Null when there is none of that id.
  game(id) {
    return this.games().find((each) => each.id === id) ?? null;
  }

  lastGame() {
    return this.game(this.#last);
  }

  // The game of this name, whatever its case, made when there is none. Null for an empty name.
  useGame(name) {
    const wanted = name.trim();
    if (!wanted) return null;
    let found = this.#games.find((each) => sameGame(each.name, wanted));
    if (!found) {
      found = { id: this.#newId(), name: wanted, squares: [] };
      this.#games.push(found);
    }
    this.#last = found.id;
    this.#write();
    return this.game(found.id);
  }

  squares(gameId) {
    const squares = this.#find(gameId)?.squares ?? [];
    return structuredClone(squares).sort(byName);
  }

  // The same name again replaces the square saved under it.
  save(gameId, name, square, shape = null) {
    const game = this.#find(gameId);
    const checked = checkedSquare(square);
    if (!game || !checked || !isText(name)) return;
    const at = game.squares.findIndex((each) => each.name === name);
    const made = { id: at < 0 ? this.#newId() : game.squares[at].id, name, square: checked, shape: shapeOf(shape)?.id ?? null };
    if (at < 0) game.squares.push(made);
    else game.squares[at] = made;
    this.#write();
  }

  remove(gameId, squareId) {
    const game = this.#find(gameId);
    if (!game?.squares.some(({ id }) => id === squareId)) return;
    game.squares = game.squares.filter(({ id }) => id !== squareId);
    this.#write();
  }

  // Resolves when everything changed so far is written, false when the latest write failed.
  settled() {
    return this.#writing;
  }

  #find(gameId) {
    return this.#games.find(({ id }) => id === gameId);
  }

  // The whole as it is now, after the writes before it.
  #write() {
    const data = structuredClone({ version: VERSION, last: this.#last, games: this.#games });
    this.#writing = this.#writing.then(async () => {
      if (this.#unreadable) return false;
      return this.#store.save(data).then(() => true, () => false);
    });
  }
}
