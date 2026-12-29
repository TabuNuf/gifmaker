// A tick with its words. `element.input` is the box itself.
export function tickBox({ label, checked = false, onChange = () => {}, disabled = false }) {
  const element = document.createElement('label');
  element.className = 'tick-box';
  const input = element.appendChild(document.createElement('input'));
  input.type = 'checkbox';
  input.checked = checked;
  input.disabled = disabled;
  input.addEventListener('change', () => onChange(input.checked));
  element.append(label);
  element.input = input;
  return element;
}
