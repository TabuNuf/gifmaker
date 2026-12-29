// A slider from 0 to `max` that reports while it is dragged.
export function slider({ label, max = 1, value = 0, onInput = () => {}, disabled = false }) {
  const element = document.createElement('input');
  element.type = 'range';
  element.className = 'slider';
  element.setAttribute('aria-label', label);
  element.min = '0';
  element.max = String(max);
  element.step = 'any';
  element.value = String(value);
  element.disabled = disabled;
  element.addEventListener('input', () => onInput(element.valueAsNumber));
  return element;
}
