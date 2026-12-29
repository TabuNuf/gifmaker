// A button that opens a short list of actions. `items` are { label, onSelect }.
export function menu({ label, items }) {
  const element = document.createElement('div');
  element.className = 'menu';
  const opener = element.appendChild(document.createElement('button'));
  opener.type = 'button';
  opener.className = 'menu-button';
  opener.title = label;
  opener.setAttribute('aria-label', label);
  opener.textContent = '\u22ef';
  const list = element.appendChild(document.createElement('div'));
  list.className = 'menu-list';
  list.popover = 'auto';
  opener.popoverTargetElement = list;
  for (const { label: text, onSelect } of items) {
    const item = list.appendChild(document.createElement('button'));
    item.type = 'button';
    item.className = 'menu-item';
    item.textContent = text;
    item.addEventListener('click', () => {
      list.hidePopover();
      onSelect();
    });
  }
  // Under the button, or above it when the window ends first.
  list.addEventListener('toggle', ({ newState }) => {
    if (newState !== 'open') return;
    const at = opener.getBoundingClientRect();
    const { offsetWidth, offsetHeight } = list;
    const below = at.bottom + offsetHeight <= window.innerHeight;
    list.style.left = `${Math.max(Math.min(at.left, window.innerWidth - offsetWidth - 4), 4)}px`;
    list.style.top = `${below ? at.bottom : at.top - offsetHeight}px`;
  });
  return element;
}
