// The timeline's heading, what part of the recording it shows, and the buttons that change that.
import { button, iconButton } from '../components/index.js';
import { words } from '../words.js';
import { fitTo, follow, inView, panBy, reveal, tooThin, whole, zoomAt, zoomLimits } from './timeView.js';

const say = words.timeline;

export function createTimelineZoom({ time, count, selected, onChange }) {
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

  const fit = ({ start, end }) => set(fitTo(start, end, seconds));
  const show = (next) => {
    if (next !== view) set(next);
  };

  const heading = document.createElement('h2');
  const out = iconButton({ icon: 'minus', label: say.zoomOut, onClick: () => step(0.5) });
  const into = iconButton({ icon: 'plus', label: say.zoomIn, onClick: () => step(2) });
  const all = button({ label: say.whole, onClick: () => set(whole(seconds)) });
  const clip = button({ label: say.fitClip, onClick: () => fit(selected()) });
  all.title = say.wholeHint;
  clip.title = say.fitClipHint;
  element.append(heading, out, into, all, clip);

  function refresh() {
    heading.textContent = say.heading(count());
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
    widest: () => zoomLimits(view, seconds).widest,
    open(length) {
      seconds = length;
      view = whole(length);
      refresh();
    },
    zoomAt: (factor, at) => set(zoomAt(view, factor, at, seconds)),
    pan: (delta) => set(panBy(view, delta, seconds)),
    follow: () => show(follow(view, time(), seconds)),
    reveal: (to) => show(reveal(view, to, seconds)),
    // A clip just made is fitted when its bar would be too thin on a track of this width.
    added(made, width) {
      if (tooThin(made, view, width)) fit(made);
      else show(reveal(view, made, seconds));
    },
  };
}
