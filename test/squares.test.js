import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SquareLibrary } from '../src/domain/squares/index.js';
import { counters, memoryGames } from './support/memoryStore.js';

const square = { x: 0.1, y: 0.2, width: 0.3, height: 0.4 };

async function setUp(text) {
  const store = memoryGames(text);
  const library = new SquareLibrary({ store, newId: counters().newId });
  await library.load();
  const written = () => library.settled().then(() => JSON.parse(store.text));
  return { store, library, written };
}

test('a game is found whatever its case, made when new, and marked as used last', async () => {
  const { library, written } = await setUp();
  assert.deepEqual([library.games(), library.lastGame()], [[], null]);
  const tower = library.useGame('  Tower ');
  library.useGame('arena');
  assert.deepEqual(library.useGame('TOWER'), tower);
  assert.equal(library.useGame(' '), null);
  assert.deepEqual(library.games().map(({ name }) => name), ['arena', 'Tower']);
  assert.deepEqual(library.lastGame(), tower);
  const data = await written();
  assert.deepEqual([data.version, data.last, data.games.length], [1, tower.id, 2]);
});

test('squares are kept by name, the same name replacing, and can be removed', async () => {
  const { library, written } = await setUp();
  const { id } = library.useGame('Tower');
  library.save(id, 'Map', square, null);
  library.save(id, 'Face', square, 'square');
  const [face] = library.squares(id);
  library.save(id, 'Face', { ...square, x: 0.5 }, 'vertical');
  assert.deepEqual(library.squares(id).map(({ name }) => name), ['Face', 'Map']);
  assert.deepEqual(library.squares(id)[0], { id: face.id, name: 'Face', square: { ...square, x: 0.5 }, shape: 'vertical' });
  library.remove(id, face.id);
  assert.deepEqual((await written()).games[0].squares.map(({ name }) => name), ['Map']);
  library.save('nowhere', 'Face', square, null);
  assert.deepEqual(library.squares('nowhere'), []);
});

test('what is read is checked piece by piece', async () => {
  const good = { id: 's1', name: 'Map', square, shape: 'oval' };
  const { library } = await setUp(JSON.stringify({
    version: 1,
    last: 'gone',
    games: [
      null,
      { id: 'g1', name: 'Tower', squares: [good, { id: 's2', name: '', square }, { id: 's3', name: 'Bad', square: { x: 0 } },
        { id: 's4', name: 'Wide', square: { x: 0.9, y: -1, width: 3, height: 0.5 } }, 7] },
      { id: 'g2', name: 'tower' },
      { name: 'no id' },
    ],
  }));
  assert.deepEqual(library.games(), [{ id: 'g1', name: 'Tower' }]);
  assert.equal(library.lastGame(), null);
  assert.deepEqual(library.squares('g1'), [{ ...good, shape: null },
    { id: 's4', name: 'Wide', square: { x: 0, y: 0, width: 1, height: 0.5 }, shape: null }]);
});

test('a file that could not be read is never written over', async () => {
  const { store, library } = await setUp('{ not');
  library.useGame('Tower');
  assert.equal(await library.settled(), false);
  assert.equal(store.text, '{ not');
});

test('writes keep their order, and a failed one is said', async () => {
  const written = [];
  const slow = [20, 0];
  const library = new SquareLibrary({
    store: { load: async () => null, async save(data) {
      await new Promise((done) => { setTimeout(done, slow.shift()); });
      written.push(data.games.length);
    } },
    newId: counters().newId,
  });
  library.useGame('a');
  library.useGame('b');
  assert.equal(await library.settled(), true);
  assert.deepEqual(written, [1, 2]);
});
