// The lines between the window's areas: dragged, they set how large the area after them is.
import { words } from '../words.js';

const STEP = 16;
// `axis` is the way the line moves; `property` holds the area's size, and main.css keeps it within the window.
const PANES = {
  side: { axis: 'x', property: '--side' },
  timeline: { axis: 'y', property: '--timeline' },
  exports: { axis: 'y', property: '--exports' },
};

// `areas` holds each pane's element. The lines are given back for the layout to place.
export function createPanes({ app, areas, send }) {
  const sizes = { side: null, timeline: null, exports: null };
  const lines = {};

  function set(name, size) {
    sizes[name] = size;
    if (size === null) app.style.removeProperty(PANES[name].property);
    else app.style.setProperty(PANES[name].property, `${size}px`);
    app.classList.toggle(`${name}-sized`, size !== null);
  }

  for (const [name, { axis }] of Object.entries(PANES)) {
    const area = areas[name];
    const side = axis === 'x' ? 'width' : 'height';
    const line = document.createElement('div');
    line.className = `splitter splitter-${axis} splitter-${name}`;
    line.tabIndex = 0;
    line.title = words.panes.hint;
    line.setAttribute('role', 'separator');
    line.setAttribute('aria-label', words.panes[name]);
    line.setAttribute('aria-orientation', axis === 'x' ? 'vertical' : 'horizontal');
    lines[name] = line;

    const shown = () => area.getBoundingClientRect()[side];
    // What is kept is the size the window allowed, not how far the pointer went.
    const keep = () => {
      set(name, Math.round(shown()));
      send({ type: 'setPanes', ...sizes });
    };
    const at = (event) => (axis === 'x' ? event.clientX : event.clientY);
    let drag = null;

    line.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || drag) return;
      // Without the focus, the keys stay with the video.
      event.preventDefault();
      document.activeElement?.blur();
      line.setPointerCapture(event.pointerId);
      drag = { from: at(event), size: shown(), moved: false };
      line.classList.add('dragging');
    });
    line.addEventListener('pointermove', (event) => {
      if (!drag || (!drag.moved && at(event) === drag.from)) return;
      drag.moved = true;
      set(name, Math.max(drag.size + drag.from - at(event), 1));
    });
    const finish = () => {
      const moved = drag?.moved;
      drag = null;
      line.classList.remove('dragging');
      if (moved) keep();
    };
    line.addEventListener('pointerup', finish);
    line.addEventListener('pointercancel', finish);
    line.addEventListener('dblclick', () => {
      set(name, null);
      send({ type: 'setPanes', ...sizes });
    });
    line.addEventListener('keydown', (event) => {
      const [grow, shrink] = axis === 'x' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
      if (event.key !== grow && event.key !== shrink) return;
      event.preventDefault();
      // The arrows would also step the video.
      event.stopPropagation();
      set(name, Math.max(shown() + (event.key === grow ? STEP : -STEP), 1));
      keep();
    });
    // How much of the window the area takes, for a screen reader.
    new ResizeObserver(() => {
      line.setAttribute('aria-valuenow', Math.round((shown() / (app.getBoundingClientRect()[side] || 1)) * 100));
    }).observe(area);
  }

  let opened = false;
  return {
    lines,
    // Only the first sheet's sizes count: after that, this window is the only one that changes them.
    open(kept) {
      if (opened) return;
      opened = true;
      for (const name of Object.keys(PANES)) set(name, kept[name]);
    },
  };
}
