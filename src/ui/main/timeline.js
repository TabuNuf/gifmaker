// The clips as bars on the recording's time, on the same scale as the slider above.
import { words } from '../words.js';
import { formatTime } from './time.js';
import { createRow } from './timelineBar.js';
import { dragBar, share, ticks, timeAt } from './timeScale.js';

const make = (className, parent) => {
  const element = parent.appendChild(document.createElement('div'));
  element.className = className;
  return element;
};

export function createTimeline({ send, seek, time }) {
  const element = make('timeline', document.createDocumentFragment());
  const content = make('timeline-content', element);
  const ruler = make('timeline-row ruler', content);
  make('row-lead', ruler);
  const scale = make('track', ruler);
  const list = make('rows', content);
  const hint = make('timeline-hint', content);
  hint.textContent = words.timeline.empty;
  const playhead = make('playhead', content);

  const rows = new Map();
  let sheet = null;
  let drag = null;
  let frame = 0;

  const seconds = () => sheet.recording.seconds;
  const at = (event) => timeAt(event.clientX - scale.getBoundingClientRect().left, scale.clientWidth, seconds());

  function movePlayhead() {
    if (!sheet?.recording) return;
    playhead.style.left = `calc(var(--lead) + var(--thumb) / 2 + (100% - var(--lead) - var(--thumb)) * ${share(time(), seconds())})`;
  }

  function mark() {
    if (!sheet?.recording) return;
    scale.replaceChildren(...ticks(seconds(), scale.clientWidth).map((each) => {
      const tick = document.createElement('span');
      tick.className = 'tick';
      tick.textContent = formatTime(each).replace(/\.00$/, '');
      tick.style.left = `${share(each, seconds()) * 100}%`;
      // The last label would run off the end.
      tick.classList.toggle('tick-last', share(each, seconds()) > 0.95);
      return tick;
    }));
  }

  function showRow(clip) {
    const times = drag?.id === clip.id ? drag.times : undefined;
    rows.get(clip.id).update(clip, { selected: clip.id === sheet.selected, seconds: seconds(), times });
  }

  function sendDrag() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (!drag?.times || drag.times === drag.sent) return;
    drag.sent = drag.times;
    const { id, part, times: { start, end } } = drag;
    send(part === 'move' ? { type: 'moveClip', id, start } : { type: 'trimClip', id, start, end });
  }

  // The video shows the edge being dragged; the end shows the last frame inside the clip.
  const showEdge = ({ part, times }) => seek(part === 'end' ? times.end - 0.5 / sheet.recording.framesPerSecond : times.start);

  content.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || drag || event.target.closest('.menu, input')) return;
    const id = event.target.closest('.timeline-row')?.dataset.clip;
    if (event.target.closest('.row-lead')) return;
    event.preventDefault();
    document.activeElement?.blur();
    const bar = event.target.closest('.bar');
    if (!bar) {
      drag = { part: 'playhead', pointer: event.pointerId };
      content.setPointerCapture(event.pointerId);
      seek(at(event));
      return;
    }
    const clip = sheet.clips.find((each) => each.id === id);
    if (sheet.selected !== id) send({ type: 'selectClip', id });
    drag = { id, part: event.target.dataset.part ?? 'move', base: clip, x: event.clientX, pointer: event.pointerId };
  });

  content.addEventListener('pointermove', (event) => {
    if (!drag) return;
    if (drag.part === 'playhead') return seek(at(event));
    // Capture waits for a real drag, so that a double click still reaches the bar.
    if (!drag.times) {
      if (Math.abs(event.clientX - drag.x) < 3) return;
      content.setPointerCapture(drag.pointer);
    }
    const delta = ((event.clientX - drag.x) / scale.clientWidth) * seconds();
    drag.times = dragBar(drag.base, drag.part, delta, seconds());
    showRow(sheet.clips.find((each) => each.id === drag.id));
    showEdge(drag);
    frame ||= requestAnimationFrame(sendDrag);
  });

  const finish = () => {
    sendDrag();
    drag = null;
  };
  content.addEventListener('pointerup', finish);
  content.addEventListener('pointercancel', finish);
  content.addEventListener('dblclick', (event) => {
    const row = event.target.closest('.bar, .clip-name')?.closest('.timeline-row');
    if (row) rows.get(row.dataset.clip).rename();
  });
  new ResizeObserver(mark).observe(scale);

  return {
    element,
    movePlayhead,
    update(next) {
      const opened = next.recording.id !== sheet?.recording?.id;
      const reselected = next.selected !== sheet?.selected;
      sheet = next;
      for (const [id, row] of rows) {
        if (opened || !sheet.clips.some((clip) => clip.id === id)) {
          row.element.remove();
          rows.delete(id);
          if (drag?.id === id) drag = null;
        }
      }
      sheet.clips.forEach((clip, i) => {
        if (!rows.has(clip.id)) rows.set(clip.id, createRow(clip.id, { send }));
        const { element: row } = rows.get(clip.id);
        // Moving a row takes its focus, so only one out of place moves.
        if (list.children[i] !== row) list.insertBefore(row, list.children[i] ?? null);
        showRow(clip);
      });
      hint.hidden = sheet.clips.length > 0;
      if (opened) mark();
      if (reselected) rows.get(sheet.selected)?.element.scrollIntoView({ block: 'nearest' });
      movePlayhead();
    },
  };
}
