// The selected clip's square over the video: draw a new one, move it, resize it, name it.
import { move, proportionsOf, resize, shapeOf, squareFromPoints, HANDLES } from '../../domain/geometry/index.js';
import { textField } from '../components/index.js';
import { words } from '../words.js';
import { pictureRect, toBox, toShare } from './pictureArea.js';

const make = (className, parent) => {
  const element = parent.appendChild(document.createElement('div'));
  element.className = className;
  return element;
};
const percent = (element, { x, y, width, height }) => {
  Object.assign(element.style, { left: `${x * 100}%`, top: `${y * 100}%`, width: `${width * 100}%`, height: `${height * 100}%` });
};

export function createSquareLayer({ send, time }) {
  const element = document.createElement('div');
  element.className = 'square-layer';
  const box = make('picture-box', element);
  const shade = make('square-shade', make('shade-clip', box));
  const frame = make('square', box);
  for (const handle of HANDLES) make(`handle handle-${handle}`, frame).dataset.handle = handle;

  let sheet = null;
  let drag = null;
  let naming = null;
  let wanted = 0;
  // Set by New clip: the next drag draws, even on top of the selected square.
  let armed = false;

  const rect = () => pictureRect({ width: element.clientWidth, height: element.clientHeight }, sheet.recording);
  const selected = () => sheet.clips.find(({ id }) => id === sheet.selected);

  function draw() {
    if (!sheet?.recording) return;
    const { x, y, width, height } = rect();
    Object.assign(box.style, { left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` });
    const shown = drag?.square ?? naming?.square ?? (drag?.mode === 'draw' ? null : selected()?.square);
    frame.hidden = !shown;
    shade.hidden = !shown;
    frame.classList.toggle('square-new', !drag?.id && Boolean(drag || naming));
    if (!shown) return;
    percent(frame, shown);
    percent(shade, shown);
    if (naming) placeName();
  }

  // Under the square, or inside its lower edge when the video ends first.
  function placeName() {
    const at = toBox(naming.square, rect());
    const { offsetWidth: width, offsetHeight: height } = naming.form;
    naming.form.style.left = `${Math.max(Math.min(at.x, element.clientWidth - width), 0)}px`;
    naming.form.style.top = `${Math.max(Math.min(at.y + at.height + 8, element.clientHeight - height), 0)}px`;
  }

  function drop() {
    naming?.form.remove();
    naming = null;
    draw();
  }

  function askName(square, start) {
    const fallback = words.square.fallback(sheet.clips.length + 1);
    const form = make('naming', element);
    const current = { square, form };
    naming = current;
    const field = textField({
      label: words.square.name,
      value: fallback,
      onCancel: drop,
      onCommit(value) {
        // Leaving the app is not an answer; the field waits.
        if (naming !== current || current.sent || !document.hasFocus()) return;
        current.sent = true;
        send({ type: 'addClip', name: value.trim() || fallback, square, start });
        form.remove();
      },
    });
    form.append(field);
    draw();
    field.focus();
    field.select();
  }

  function arm(on) {
    armed = on;
    element.classList.toggle('drawing', on);
  }

  const share = (event) => {
    const at = element.getBoundingClientRect();
    return toShare({ x: event.clientX - at.x, y: event.clientY - at.y }, rect());
  };

  function sendShape() {
    cancelAnimationFrame(wanted);
    wanted = 0;
    if (!drag?.id || !drag.square || drag.square === drag.sent) return;
    drag.sent = drag.square;
    send({ type: 'reshapeClip', id: drag.id, square: drag.square });
  }

  // The square follows the pointer. Shift keeps a free square's proportions, from the size it had at the start.
  function follow(keep) {
    const { mode, base, from, to } = drag;
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    if (mode === 'draw') drag.square = squareFromPoints(from, to, sheet.recording);
    else if (mode === 'move') drag.square = move(base, dx, dy);
    else {
      const shape = drag.shape ?? (keep ? proportionsOf(base, sheet.recording) : null);
      drag.square = resize(base, mode, dx, dy, sheet.recording, shape);
    }
    draw();
    wanted ||= requestAnimationFrame(sendShape);
  }

  element.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || drag || !sheet?.recording || event.target.closest('.naming')) return;
    event.preventDefault();
    document.activeElement?.blur();
    drop();
    const { handle } = event.target.dataset;
    const clip = !armed && event.target.closest('.square') ? selected() : null;
    const mode = clip ? (handle ?? 'move') : 'draw';
    arm(false);
    // A locked square keeps its proportions while it is dragged.
    drag = { mode, id: clip?.id, base: clip?.square, shape: clip && shapeOf(clip.shape), from: share(event), at: [event.clientX, event.clientY], start: time() };
    element.setPointerCapture(event.pointerId);
    draw();
  });

  element.addEventListener('pointermove', (event) => {
    if (!drag) return;
    // A click that trembles is not a drag.
    if (!drag.square && Math.hypot(event.clientX - drag.at[0], event.clientY - drag.at[1]) < 4) return;
    drag.to = share(event);
    follow(event.shiftKey);
  });

  const finish = () => {
    if (!drag) return;
    sendShape();
    const { mode, square, start } = drag;
    drag = null;
    if (mode === 'draw' && square) askName(square, start);
    else if (mode === 'draw') draw();
  };
  element.addEventListener('pointerup', finish);
  element.addEventListener('pointercancel', finish);

  // Shift pressed or let go in the middle of a drag counts without moving the pointer.
  for (const type of ['keydown', 'keyup']) {
    document.addEventListener(type, (event) => {
      if (event.key === 'Shift' && drag?.square) follow(type === 'keydown');
    });
  }
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (drag?.mode === 'draw') drag = null;
    arm(false);
    drop();
  });
  new ResizeObserver(draw).observe(element);

  return {
    element,
    startDrawing: () => arm(true),
    update(next) {
      const changed = next.recording?.id !== sheet?.recording?.id;
      sheet = next;
      if (changed || (drag?.id && drag.id !== next.selected)) drag = null;
      if (naming && (changed || naming.sent)) drop();
      else draw();
    },
  };
}
