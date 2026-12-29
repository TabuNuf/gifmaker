// The width of one destination's files: a field, shares of the full width and the size that results.
import { button, textField } from '../components/index.js';
import { words } from '../words.js';

export const SHARES = Object.freeze([75, 50, 25]);
const LEAST = 64;

// The width a share asks for, as the clip list will round it; null is the full size.
export function widthFor(fullWidth, percent) {
  if (percent === 100) return null;
  return Math.max(2 * Math.round((fullWidth * percent) / 200), LEAST);
}

// Null for empty, which means full, and undefined for anything that is not a number.
export function readWidth(text) {
  const typed = text.trim();
  if (typed === '') return null;
  return /^\d+([.,]\d+)?$/.test(typed) ? Number(typed.replace(',', '.')) : undefined;
}

export function shareInUse(width, fullWidth) {
  if (width === null) return 100;
  return SHARES.find((percent) => widthFor(fullWidth, percent) === width) ?? null;
}

// One size when the formats agree, each by name when a format's own limit makes them differ.
export function sizeText(targets) {
  const sizes = targets.map(({ size }) => words.panel.size(size.width, size.height));
  if (new Set(sizes).size === 1) return sizes[0];
  return targets.map(({ format }, i) => `${words.formats[format]} ${sizes[i]}`).join(', ');
}

export function createWidthControl(destination, { send }) {
  const element = document.createElement('div');
  element.className = 'width-control';
  let clipId = null;
  let shown = null;
  let full = 0;
  let typed = false;
  const set = (width) => send({ type: 'setWidth', id: clipId, destination, width });
  const restore = () => {
    typed = false;
    field.value = shown ?? '';
  };
  const commit = (text) => {
    const width = readWidth(text);
    if (width === undefined || width === shown) return restore();
    typed = false;
    return set(width);
  };
  const field = textField({ label: words.panel.widthField, onCommit: commit, onCancel: restore });
  field.inputMode = 'numeric';
  field.addEventListener('input', () => { typed = true; });
  const line = element.appendChild(document.createElement('div'));
  line.className = 'width-line';
  const unit = document.createElement('span');
  unit.textContent = words.panel.pixels;
  const size = document.createElement('span');
  size.className = 'dim width-size';
  line.append(field, unit, size);
  const shares = element.appendChild(document.createElement('div'));
  shares.className = 'width-shares';
  const buttons = [...SHARES, 100].map((percent) => {
    const label = percent === 100 ? words.panel.full : words.panel.share(percent);
    const made = button({ label, onClick: () => set(widthFor(full, percent)) });
    shares.append(made);
    return [percent, made];
  });

  return {
    element,
    update(clip, targets) {
      element.hidden = targets.length === 0;
      if (element.hidden) return;
      // What is being typed stays while it is still the same clip's.
      const keep = typed && clip.id === clipId && document.activeElement === field;
      clipId = clip.id;
      shown = targets[0].width;
      full = Math.max(...targets.map(({ fullWidth }) => fullWidth));
      field.placeholder = String(full);
      if (!keep) restore();
      size.textContent = sizeText(targets);
      const used = shareInUse(shown, full);
      for (const [percent, made] of buttons) made.setAttribute('aria-pressed', String(percent === used));
    },
  };
}
