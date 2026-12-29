// The folder and file names of an export.

const MOST = 80;

// A Mac file name cannot hold separators or control characters.
function safe(text, fallback) {
  const clean = String(text).replace(/[/:\\\u0000-\u001f\u007f]/g, '-').trim().replace(/^[.\s]+/, '');
  return [...clean].slice(0, MOST).join('').trimEnd() || fallback;
}

export const fileName = (clipName, destination, format) => `${safe(clipName, 'clip')}-${destination}.${format}`;

// The time stands in it as minutes and seconds, since a colon cannot.
export function stillName(clipName, seconds) {
  const hundredths = Math.floor(seconds * 100 + 1e-6);
  const rest = ((hundredths % 6000) / 100).toFixed(2).padStart(5, '0');
  return `${safe(clipName, 'clip')}-${Math.floor(hundredths / 6000)}m${rest}s.png`;
}

// The same name again gets a number. A Mac takes capitals and accents written two ways as one name.
export function tellApart(names) {
  const used = new Map();
  return names.map((name) => {
    const key = name.normalize('NFC').toLowerCase();
    const count = (used.get(key) ?? 0) + 1;
    used.set(key, count);
    const dot = name.lastIndexOf('.');
    return count === 1 ? name : `${name.slice(0, dot)} ${count}${name.slice(dot)}`;
  });
}

export const folderName = (projectName) => safe(projectName, 'project');
