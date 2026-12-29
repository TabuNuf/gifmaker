// One clip's row on the timeline: its name and length, its bar and any warning. Updated in place.
import { iconButton, menu, statusChip, textField } from '../components/index.js';
import { words } from '../words.js';
import { placeBar } from './timeView.js';
import { formatLength } from './timeScale.js';

const make = (tag, className, parent) => {
  const element = parent.appendChild(document.createElement(tag));
  element.className = className;
  return element;
};
const percent = (part) => `${part * 100}%`;

export function createRow(id, { send }) {
  const element = document.createElement('div');
  element.className = 'timeline-row';
  element.dataset.clip = id;
  const lead = make('div', 'row-lead', element);
  // Named for the clip once the first update says which.
  const play = lead.appendChild(iconButton({ icon: 'play', label: words.main.play, onClick: () => send({ type: 'openPreview', id }) }));
  const name = make('button', 'clip-name', lead);
  name.type = 'button';
  const length = make('span', 'clip-length', lead);
  const track = make('div', 'track', element);
  const bar = make('div', 'bar', track);
  const text = make('span', 'bar-name', bar);
  for (const part of ['start', 'end']) make('span', `grip grip-${part}`, bar).dataset.part = part;
  let clip = null;
  let field = null;
  let chip = null;

  function rename() {
    if (field) return;
    const done = () => {
      field.remove();
      field = null;
      name.hidden = false;
    };
    field = textField({
      label: words.square.name,
      value: clip.name,
      onCancel: done,
      onCommit(value) {
        if (value.trim() && value.trim() !== clip.name) send({ type: 'renameClip', id, name: value.trim() });
        done();
      },
    });
    name.hidden = true;
    name.before(field);
    field.focus();
    field.select();
  }

  const actions = menu({
    label: words.timeline.actions,
    items: [
      { label: words.timeline.rename, onSelect: rename },
      { label: words.timeline.duplicate, onSelect: () => send({ type: 'duplicateClip', id }) },
      { label: words.timeline.delete, onSelect: () => send({ type: 'removeClip', id }) },
    ],
  });
  lead.append(actions);
  name.addEventListener('click', () => send({ type: 'selectClip', id }));

  // The chip follows the bar, or stands before it or inside it when there is no room after.
  function warn(place) {
    const problems = [...new Set(clip.targets.flatMap((target) => target.problems))];
    chip?.remove();
    chip = null;
    if (!problems.length || !place) return;
    chip = statusChip({ text: problems.map((key) => words.problemShort[key]).join(', '), kind: 'warning' });
    chip.title = clip.targets.flatMap((target) => target.problems
      .map((key) => `${words.destinations[target.destination]}: ${words.problems[key]}`)).join('\n');
    const from = place.left;
    const to = place.left + place.width;
    if (to < 0.7) chip.style.left = `calc(${percent(to)} + 24px)`;
    else if (from > 0.3) chip.style.right = `calc(${percent(1 - from)} + 24px)`;
    else chip.style.right = `calc(${percent(1 - to)} + 8px)`;
    track.append(chip);
  }

  return {
    element,
    rename,
    // `times` are the dragged ones while the bar is dragged.
    update(next, { selected, view, times = next }) {
      clip = next;
      element.classList.toggle('selected', selected);
      name.setAttribute('aria-current', String(selected));
      name.textContent = clip.name;
      const label = words.timeline.play(clip.name);
      // Only on a new name: a drag updates the row many times a second.
      if (play.title !== label) play.show('play', label);
      name.title = clip.name;
      text.textContent = clip.name;
      length.textContent = formatLength(times.end - times.start);
      const place = placeBar(times, view);
      bar.hidden = !place;
      if (place) {
        bar.style.left = percent(place.left);
        bar.style.width = percent(place.width);
        bar.classList.toggle('cut-start', place.cutStart);
        bar.classList.toggle('cut-end', place.cutEnd);
      }
      warn(place);
    },
  };
}
