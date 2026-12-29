// The folder and file names of an export.

const MOST = 80;

// A Mac file name cannot hold separators or control characters.
export function fileName(clipName, destination, format) {
  const safe = String(clipName).replace(/[/:\\\u0000-\u001f\u007f]/g, '-').trim().replace(/^[.\s]+/, '');
  const name = [...safe].slice(0, MOST).join('').trimEnd() || 'clip';
  return `${name}-${destination}.${format}`;
}

// The recording's file name without its extension.
export function folderName(path) {
  const base = path.slice(path.lastIndexOf('/') + 1);
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(0, dot) : base;
}
