// Space, arrows, I and O. A text field being typed in keeps its keys.
const typing = (element) => element?.matches('input[type="text"], textarea');
// A control reached with the keyboard keeps Space for itself.
const holdsSpace = (element) => element?.matches('button:focus-visible, input[type="checkbox"]:focus-visible');
// A list reached with the keyboard keeps Space and the arrows to choose with.
const choosing = (element) => element?.matches('select:focus-visible');

export function listenKeys({ active, toggle, step, mark }) {
  const space = (event) => event.key === ' ' && !typing(document.activeElement) && !holdsSpace(document.activeElement);
  document.addEventListener('keydown', (event) => {
    if (!active()) return;
    if (event.metaKey || event.ctrlKey || event.altKey || typing(document.activeElement)) return;
    if (choosing(document.activeElement)) return;
    const key = event.key.toLowerCase();
    if (space(event)) {
      if (!event.repeat) toggle();
    } else if (key === 'arrowleft' || key === 'arrowright') step(key === 'arrowleft' ? -1 : 1, event.shiftKey);
    else if (key === 'i' || key === 'o') mark(key === 'i' ? 'start' : 'end');
    else return;
    event.preventDefault();
  });
  // A focused button is pressed when Space comes up.
  document.addEventListener('keyup', (event) => {
    if (active() && space(event) && !choosing(document.activeElement)) event.preventDefault();
  });
}
