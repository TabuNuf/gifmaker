// The Squares menu: the ready-made shapes, the project's game and the squares saved for it.
import { largestInside, shapes } from '../../domain/geometry/index.js';
import { button, confirm, select, textField } from '../components/index.js';
import { words } from '../words.js';

const NEW_GAME = 'new';
const say = words.squares;

const make = (tag, className, parent) => {
  const element = parent.appendChild(document.createElement(tag));
  element.className = className;
  return element;
};

// `time()` is where the playhead stands. `element` is the button that opens the menu.
export function createSquaresMenu({ send, time }) {
  const element = button({ label: say.open });
  const menu = make('div', 'squares-menu', document.body);
  menu.popover = 'auto';
  menu.tabIndex = -1;
  menu.setAttribute('aria-label', say.open);
  element.popoverTargetElement = menu;
  let sheet = null;
  const close = () => menu.matches(':popover-open') && menu.hidePopover();
  const heading = (text) => { make('h2', '', menu).textContent = text; };

  heading(say.shapes);
  const grid = make('div', 'squares-shapes', menu);
  for (const shape of shapes) {
    grid.append(button({
      label: say.labels[shape.id],
      onClick() {
        const square = largestInside(shape, sheet.recording);
        send({ type: 'addClip', name: say.names[shape.id], square, shape: shape.id, start: time() });
        close();
      },
    }));
  }

  heading(say.game);
  const games = select({
    label: say.game,
    options: [{ value: '', label: say.noGame }],
    onChange(value) {
      if (value === NEW_GAME) return nameGame(true);
      const game = sheet.games.find(({ id }) => id === value);
      if (game) send({ type: 'setGame', name: game.name });
    },
  });
  // The heading says it already.
  games.firstChild.remove();
  games.input.setAttribute('aria-label', say.game);
  const name = textField({
    label: say.gameName,
    onCommit(value) {
      if (value.trim()) send({ type: 'setGame', name: value.trim() });
      nameGame(false);
    },
    onCancel: () => nameGame(false),
  });
  menu.append(games, name);
  name.hidden = true;

  // The list turns into a field while a new game is named.
  function nameGame(on) {
    games.hidden = on;
    name.hidden = !on;
    name.value = '';
    games.input.value = sheet?.game?.id ?? '';
    if (on) name.focus();
  }

  heading(say.saved);
  const none = make('p', 'dim', menu);
  const list = make('ul', 'saved-squares', menu);

  function ask(saved) {
    const question = confirm({
      message: say.question(saved.name),
      yes: say.delete,
      no: say.cancel,
      onYes: () => send({ type: 'removeSquare', square: saved.id }),
    });
    question.addEventListener('close', () => {
      question.remove();
      menu.focus();
    });
    menu.append(question);
    question.showModal();
  }

  function row(saved) {
    const item = document.createElement('li');
    const use = button({
      label: saved.name,
      onClick() {
        send({ type: 'addSaved', square: saved.id, start: time() });
        close();
      },
    });
    use.classList.add('saved-use');
    const remove = button({ label: say.delete, onClick: () => ask(saved) });
    remove.setAttribute('aria-label', say.deleteNamed(saved.name));
    item.append(use, remove);
    return item;
  }

  // Under its button, and no taller than the room there.
  function place() {
    if (!menu.matches(':popover-open')) return;
    const at = element.getBoundingClientRect();
    menu.style.left = `${Math.max(Math.min(at.left, window.innerWidth - menu.offsetWidth - 8), 8)}px`;
    menu.style.top = `${at.bottom + 4}px`;
    menu.style.maxHeight = `${window.innerHeight - at.bottom - 12}px`;
  }
  window.addEventListener('resize', place);
  menu.addEventListener('toggle', ({ newState }) => {
    nameGame(false);
    if (newState !== 'open') return;
    place();
    menu.focus();
  });
  // Keys used here are not for the video. Escape still closes.
  for (const type of ['keydown', 'keyup']) menu.addEventListener(type, (event) => event.stopPropagation());

  // What is drawn, so that a list in use is only rebuilt when it has changed.
  let drawnGames = '';
  let drawnSaved = '';

  return {
    element,
    update(next) {
      if (next.recording?.id !== sheet?.recording?.id) close();
      sheet = next;
      const chosen = sheet.game?.id ?? '';
      const options = [
        ...(sheet.game ? [] : [['', say.noGame]]),
        ...sheet.games.map((game) => [game.id, game.name]),
        [NEW_GAME, say.newGame],
      ];
      if (JSON.stringify(options) !== drawnGames) {
        drawnGames = JSON.stringify(options);
        games.input.replaceChildren(...options.map(([value, label]) => new Option(label, value)));
        games.input.value = chosen;
      }
      if (name.hidden) games.input.value = chosen;
      none.hidden = sheet.savedSquares.length > 0;
      none.textContent = sheet.game ? say.none : say.noneWithoutGame;
      if (JSON.stringify(sheet.savedSquares) !== drawnSaved) {
        drawnSaved = JSON.stringify(sheet.savedSquares);
        list.replaceChildren(...sheet.savedSquares.map(row));
      }
    },
  };
}
