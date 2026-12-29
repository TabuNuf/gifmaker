// The clips as bars on the recording's time, on the same scale as the slider above.
import { words } from '../words.js';
import { formatTime } from './time.js';
import { createRow } from './timelineBar.js';
import { createTimelineZoom } from './timelineZoom.js';
import { inView } from './timeView.js';
import { dragBar, share, tickStep, ticks, timeAt } from './timeScale.js';

const make = (className, parent) => {
  const element = parent.appendChild(document.createElement('div'));
  element.className = className;
  return element;
};

export function createTimeline({ send, seek, time }) {
  const element = make('timeline', document.createDocumentFragment());
  const content = make('timeline-content', element);
  const ruler = make('timeline-row ruler', content);
  const zoom = createTimelineZoom({
    time,
    count: () => sheet.clips.length,
    selected: () => sheet.clips.find((clip) => clip.id === sheet.selected),
    onChange: redraw,
  });
  ruler.append(zoom.element);
  const scale = make('track', ruler);
  const list = make('rows', content);
  const hint = make('timeline-hint', content);
  hint.textContent = words.timeline.empty;
  const playhead = make('playhead', content);

  const rows = new Map();
  let sheet = null;
  let shownTime = 0;
  let drag = null;
  let frame = 0;

  const seconds = () => sheet.recording.seconds;
  const at = (event) => timeAt(event.clientX - scale.getBoundingClientRect().left, scale.clientWidth, zoom.view());

  function movePlayhead() {
    if (!sheet?.recording) return;
    // The view follows a time that has changed, unless something is dragged.
    // A finished seek can land a hair from where it was sent.
    const moved = Math.abs(time() - shownTime) > 0.001;
    shownTime = time();
    if (moved && !drag) zoom.follow();
    const view = zoom.view();
    const place = share(time(), view);
    playhead.hidden = !inView(view, time());
    playhead.style.left = `calc(var(--lead) + var(--thumb) / 2 + (100% - var(--lead) - var(--thumb)) * ${place})`;
  }

  function mark() {
    if (!sheet?.recording) return;
    content.classList.toggle('pannable', !zoom.widest());
    const view = zoom.view();
    const step = tickStep(view.span, scale.clientWidth);
    const fine = step < 1;
    // Pixels a label takes.
    const label = fine ? 56 : 36;
    scale.replaceChildren(...ticks(view, scale.clientWidth).map((each) => {
      const tick = document.createElement('span');
      tick.className = 'tick';
      tick.textContent = fine ? formatTime(each) : formatTime(each).replace(/\.00$/, '');
      tick.style.left = `${share(each, view) * 100}%`;
      // A label with no room before the end turns back, or goes when it would meet the one before.
      if ((1 - share(each, view)) * scale.clientWidth < label) {
        if ((step / view.span) * scale.clientWidth >= 2 * label) tick.classList.add('tick-last');
        else tick.textContent = '';
      }
      return tick;
    }));
  }

  function showRow(clip) {
    const times = drag?.id === clip.id ? drag.times : undefined;
    rows.get(clip.id).update(clip, { selected: clip.id === sheet.selected, view: zoom.view(), times });
  }

  function redraw() {
    mark();
    sheet.clips.forEach(showRow);
    movePlayhead();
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
    // With Cmd or the right button the timeline is pulled from anywhere on it. Control makes a right click on a Mac.
    const pulls = event.button === 2 || (event.button === 0 && (event.metaKey || event.ctrlKey));
    if ((event.button !== 0 && !pulls) || drag || event.target.closest('.menu, input')) return;
    const id = event.target.closest('.timeline-row')?.dataset.clip;
    if (event.target.closest('.row-lead')) return;
    event.preventDefault();
    document.activeElement?.blur();
    const bar = event.target.closest('.bar');
    // Empty space under the ruler pulls a zoomed timeline along. A click there places the playhead.
    if (pulls || (!bar && !zoom.widest() && !event.target.closest('.ruler'))) {
      drag = { part: 'view', seeks: !pulls, x: event.clientX, from: zoom.view().from, pointer: event.pointerId };
      return;
    }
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
    if (drag.part === 'view') return pull(event);
    // Capture waits for a real drag, so that a double click still reaches the bar.
    if (!drag.times) {
      if (Math.abs(event.clientX - drag.x) < 3) return;
      content.setPointerCapture(drag.pointer);
    }
    const delta = ((event.clientX - drag.x) / scale.clientWidth) * zoom.view().span;
    drag.times = dragBar(drag.base, drag.part, delta, seconds());
    showRow(sheet.clips.find((each) => each.id === drag.id));
    showEdge(drag);
    frame ||= requestAnimationFrame(sendDrag);
  });

  // The time taken hold of stays under the pointer.
  function pull(event) {
    if (!drag.pulled) {
      if (Math.abs(event.clientX - drag.x) < 3) return;
      drag.pulled = true;
      content.setPointerCapture(drag.pointer);
      content.classList.add('pulling');
    }
    const { from, span } = zoom.view();
    zoom.pan(drag.from - ((event.clientX - drag.x) / scale.clientWidth) * span - from);
  }

  const finish = () => {
    sendDrag();
    drag = null;
    content.classList.remove('pulling');
  };
  content.addEventListener('pointerup', (event) => {
    if (drag?.seeks && !drag.pulled) seek(at(event));
    finish();
  });
  content.addEventListener('pointercancel', finish);
  content.addEventListener('dblclick', (event) => {
    const row = event.target.closest('.bar, .clip-name')?.closest('.timeline-row');
    if (row) rows.get(row.dataset.clip).rename();
  });
  // A pinch arrives as a wheel with ctrlKey. A plain wheel is left to scroll the rows.
  element.addEventListener('wheel', (event) => {
    const pinch = event.ctrlKey || event.metaKey;
    const sideways = event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY);
    if (!sheet?.recording || (!pinch && !sideways)) return;
    event.preventDefault();
    // A view that moves under a drag would make the bar jump.
    if (drag) return;
    if (pinch) {
      const step = Math.min(Math.max(event.deltaY, -50), 50);
      zoom.zoomAt(Math.exp(-step / 100), at(event));
    } else {
      zoom.pan(((event.deltaX || event.deltaY) / scale.clientWidth) * zoom.view().span);
    }
  }, { passive: false });
  new ResizeObserver(mark).observe(scale);

  return {
    element,
    movePlayhead,
    update(next) {
      const opened = next.recording.id !== sheet?.recording?.id;
      const reselected = next.selected !== sheet?.selected;
      sheet = next;
      if (opened) zoom.open(seconds());
      for (const [id, row] of rows) {
        if (opened || !sheet.clips.some((clip) => clip.id === id)) {
          row.element.remove();
          rows.delete(id);
          if (drag?.id === id) drag = null;
        }
      }
      // Clips that come with a recording are not new ones.
      const made = opened ? undefined : sheet.clips.find((clip) => !rows.has(clip.id));
      sheet.clips.forEach((clip, i) => {
        if (!rows.has(clip.id)) rows.set(clip.id, createRow(clip.id, { send }));
        const { element: row } = rows.get(clip.id);
        // Moving a row takes its focus, so only one out of place moves.
        if (list.children[i] !== row) list.insertBefore(row, list.children[i] ?? null);
        showRow(clip);
      });
      hint.hidden = sheet.clips.length > 0;
      zoom.refresh();
      if (opened) mark();
      const picked = sheet.clips.find((clip) => clip.id === sheet.selected);
      if (made) zoom.added(made, scale.clientWidth);
      else if (reselected && picked && !drag) zoom.reveal(picked);
      if (reselected) rows.get(sheet.selected)?.element.scrollIntoView({ block: 'nearest' });
      movePlayhead();
    },
  };
}
