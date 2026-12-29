// The folder and file names of an export.

const MOST = 80;

// A Mac file name cannot hold separators or control characters.
function safe(text, fallback) {
  const clean = String(text).replace(/[/:\\\u0000-\u001f\u007f]/g, '-').trim().replace(/^[.\s]+/, '');
  return [...clean].slice(0, MOST).join('').trimEnd() || fallback;
}

export const fileName = (clipName, destination, format) => `${safe(clipName, 'clip')}-${destination}.${format}`;

export const folderName = (projectName) => safe(projectName, 'project');
