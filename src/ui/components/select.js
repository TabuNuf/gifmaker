// A choice from a short list, with its words. `element.input` is the list itself; its value is a string.
export function select({ label, options, value = options[0].value, onChange = () => {}, disabled = false }) {
  const element = document.createElement('label');
  element.className = 'select';
  element.append(label);
  const input = element.appendChild(document.createElement('select'));
  for (const option of options) {
    const made = input.appendChild(document.createElement('option'));
    made.value = String(option.value);
    made.textContent = option.label;
  }
  input.value = String(value);
  input.disabled = disabled;
  input.addEventListener('change', () => onChange(input.value));
  element.input = input;
  return element;
}
