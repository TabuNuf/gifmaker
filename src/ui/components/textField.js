// A one-line text field. Enter or leaving it commits, Escape cancels; each happens once per edit.
export function textField({ label, value = '', onCommit = () => {}, onCancel = () => {}, disabled = false }) {
  const element = document.createElement('input');
  element.type = 'text';
  element.className = 'text-field';
  element.setAttribute('aria-label', label);
  element.placeholder = label;
  element.value = value;
  element.disabled = disabled;
  let edited = false;
  element.addEventListener('focus', () => { edited = true; });
  const finish = (act) => {
    if (!edited) return;
    edited = false;
    act(element.value);
  };
  element.addEventListener('input', () => { edited = true; });
  element.addEventListener('blur', () => finish(onCommit));
  element.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') finish(onCommit);
    if (event.key === 'Escape') finish(onCancel);
  });
  return element;
}
