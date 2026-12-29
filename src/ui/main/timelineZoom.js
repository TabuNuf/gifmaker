// What part of the recording the timeline shows, and the buttons that change it.
import { button, iconButton } from '../components/index.js';
import { words } from '../words.js';
import { fitTo, follow, inView, panBy, whole, zoomAt, zoomLimits } from './timeView.js';

const say = words.timeline;

export function createTimelineZoom({ time, selected, onChange }) {
  const element = document.createElement('div');
  element.className = 'row-lead zoom';
  let view = null;
  let seconds = 0;

  function set(next) {
    view = next;
    refresh();
    onChange();
  }
  // The playhead keeps its place; the middle does when the playhead is out of view.
  const step = (factor) => set(zoomAt(view, factor, inView(view, time()) ? time() : view.from + view.span / 2, seconds));

  const out = iconButton({ icon: 'minus', label: say.zoomOut, onClick: () => step(0.5) });
  const into = iconButton({ icon: 'plus', label: say.zoomIn, onClick: () => step(2) });
  const all = button({ label: say.whole, onClick: () => set(whole(seconds)) });
  const clip = button({
    label: say.fitClip,
    onClick() {
      const { start, end } = selected();
      set(fitTo(start, end, seconds));
    },
  });
  all.title = say.wholeHint;
  clip.title = say.fitClipHint;
  element.append(out, into, all, clip);

  function refresh() {
    const { closest, widest } = zoomLimits(view, seconds);
    out.disabled = widest;
    all.disabled = widest;
    into.disabled = closest;
    clip.disabled = !selected();
  }

  return {
    element,
    refresh,
    view: () => view,
    open(length) {
      seconds = length;
      view = whole(length);
      refresh();
    },
    zoomAt: (factor, at) => set(zoomAt(view, factor, at, seconds)),
    pan: (delta) => set(panBy(view, delta, seconds)),
    follow() {
      const next = follow(view, time(), seconds);
      if (next !== view) set(next);
    },
  };
}
