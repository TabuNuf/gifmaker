// A button that shows a picture and is named for screen readers and tooltips.
const SHAPES = {
  play: 'M4 2l10 6-10 6z',
  pause: 'M3 2h4v12H3zM9 2h4v12H9z',
  minus: 'M2 7h12v2H2z',
  plus: 'M2 7h5V2h2v5h5v2H9v5H7V9H2z',
};

function picture(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const path = svg.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
  path.setAttribute('d', SHAPES[name]);
  return svg;
}

export function iconButton({ icon, label, onClick = () => {}, disabled = false }) {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = 'icon-button';
  element.disabled = disabled;
  element.addEventListener('click', onClick);
  // Changes the picture and name in place, so focus stays.
  element.show = (name, title) => {
    element.replaceChildren(picture(name));
    element.title = title;
    element.setAttribute('aria-label', title);
  };
  element.show(icon, label);
  return element;
}
