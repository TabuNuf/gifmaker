// The selected clip's shape, and keeping its square for the game.
import { shapes } from '../../domain/geometry/index.js';
import { button, select, textField } from '../components/index.js';
import { words } from '../words.js';

const say = words.squares;
const SAID_FOR = 1500;

// Free, then the shapes the ticked destinations offer, then the rest.
export function shapeOptions(targets, destinations) {
  const ticked = destinations.filter(({ id }) => targets.some((target) => target.destination === id));
  const offered = ticked.flatMap(({ offers }) => offers);
  const ids = new Set([...offered, ...shapes.map(({ id }) => id)]);
  return [{ value: '', label: say.free }, ...[...ids].map((id) => ({ value: id, label: say.labels[id] }))];
}

export function createShapeControl({ send }) {
  const element = document.createElement('div');
  element.className = 'shape-line';
  let clip = null;
  let hasGame = false;
  // The clip a game is being named for.
  let naming = null;
  let said = null;
  const shape = select({
    label: say.shape,
    options: [{ value: '', label: say.free }],
    onChange: (value) => send({ type: 'setShape', id: clip.id, shape: value || null }),
  });
  const save = button({
    label: say.save,
    onClick() {
      if (!hasGame) return nameGame(clip.id);
      return keep(clip.id);
    },
  });
  const field = textField({
    label: say.gameName,
    onCommit(value) {
      const id = naming;
      const name = value.trim();
      nameGame(null);
      if (!id || !name) return;
      send({ type: 'setGame', name });
      keep(id);
    },
    onCancel: () => nameGame(null),
  });
  field.hidden = true;
  element.append(shape, save, field);

  function keep(id) {
    send({ type: 'saveSquare', id });
    save.textContent = say.savedNow;
    clearTimeout(said);
    said = setTimeout(() => { save.textContent = say.save; }, SAID_FOR);
  }

  // The field stands where the button was.
  function nameGame(id) {
    naming = id;
    save.hidden = Boolean(id);
    field.hidden = !id;
    field.value = '';
    if (id) field.focus();
  }

  let drawn = '';

  return {
    element,
    update(next, { destinations, game }) {
      if (next.id !== clip?.id) {
        if (naming) nameGame(null);
        clearTimeout(said);
        save.textContent = say.save;
      }
      clip = next;
      hasGame = Boolean(game);
      const options = shapeOptions(clip.targets, destinations);
      if (JSON.stringify(options) !== drawn) {
        drawn = JSON.stringify(options);
        shape.input.replaceChildren(...options.map(({ value, label }) => new Option(label, value)));
      }
      shape.input.value = clip.shape ?? '';
    },
  };
}
