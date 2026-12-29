// The games and saved squares of the open project: what their intents do and what a sheet says of them.
export class Games {
  #squares;

  constructor(squares) {
    this.#squares = squares;
  }

  // A new project belongs to the game used last.
  adopt(open) {
    open.game = this.#squares.lastGame()?.id ?? null;
  }

  // True when the project has changed. The library's own changes are written by itself.
  apply(open, intent) {
    switch (intent.type) {
      case 'setGame': {
        const game = this.#squares.useGame(intent.name);
        if (!game || game.id === open.game) return false;
        open.game = game.id;
        return true;
      }
      case 'saveSquare': {
        const clip = open.clips.clips().find(({ id }) => id === intent.id);
        if (clip) this.#squares.save(open.game, clip.name, clip.square, clip.shape);
        return false;
      }
      case 'removeSquare':
        this.#squares.remove(open.game, intent.square);
        return false;
      default: return this.#addSaved(open, intent);
    }
  }

  facts(gameId) {
    return {
      games: this.#squares.games(),
      game: this.#squares.game(gameId),
      savedSquares: this.#squares.squares(gameId).map(({ id, name }) => ({ id, name })),
    };
  }

  // False when the latest write failed.
  settled() {
    return this.#squares.settled();
  }

  #addSaved(open, { square, start }) {
    const saved = this.#squares.squares(open.game).find(({ id }) => id === square);
    return Boolean(saved) && open.edit({ type: 'addClip', name: saved.name, square: saved.square, shape: saved.shape, start });
  }
}
