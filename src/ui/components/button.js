// A button with words on it. `variant` is 'plain' or 'primary'.
export function button({ label, onClick = () => {}, variant = 'plain', disabled = false }) {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = `button button-${variant}`;
  element.textContent = label;
  element.disabled = disabled;
  element.addEventListener('click', onClick);
  return element;
}
