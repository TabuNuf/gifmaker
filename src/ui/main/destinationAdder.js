// The list of sites the selected clip does not go to yet. Choosing one adds it with its first format ticked.
import { select } from '../components/index.js';
import { words } from '../words.js';

export function createDestinationAdder({ send, clipId }) {
  const say = words.panel.addDestination;
  let firstFormats = new Map();
  const element = select({
    label: say,
    options: [{ value: '', label: say }],
    onChange(destination) {
      element.input.value = '';
      if (destination) send({ type: 'setTarget', id: clipId(), destination, format: firstFormats.get(destination), on: true });
    },
  });
  element.classList.add('add-destination');
  // Its first line says it already.
  element.firstChild.remove();
  element.input.setAttribute('aria-label', say);
  // What is drawn, so that an open list is only rebuilt when it has changed.
  let drawn = '';

  return {
    element,
    focus: () => element.input.focus(),
    update(clip, { destinations }) {
      const left = destinations.filter(({ id }) => !clip.targets.some((target) => target.destination === id));
      element.hidden = left.length === 0;
      const next = left.map(({ id }) => id).join();
      if (next === drawn) return;
      drawn = next;
      firstFormats = new Map(left.map(({ id, firstFormat }) => [id, firstFormat]));
      element.input.replaceChildren(new Option(say, ''), ...left.map(({ id }) => new Option(words.destinations[id], id)));
    },
  };
}
