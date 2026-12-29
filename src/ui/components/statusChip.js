// A short state in words with a mark, so colour is never the only sign. `kind`: info, warning, failure, done.
export function statusChip({ text, kind = 'info' }) {
  const element = document.createElement('span');
  element.className = `status-chip status-${kind}`;
  element.textContent = text;
  return element;
}
