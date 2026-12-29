// The ratio and pixels of a square with no shape. Typing either one changes the square, and the other follows.
import { resizeTo, toPixels, withRatio } from '../../domain/geometry/index.js';
import { textField } from '../components/index.js';
import { words } from '../words.js';
import { readWidth } from './widthControl.js';

const say = words.squares;
const even = (value) => 2 * Math.round(value / 2);

// Ratios of small numbers, simplest first, and the screens' own names for 8:5 and 7:3.
const small = Array.from({ length: 100 }, (_, i) => [Math.floor(i / 10) + 1, (i % 10) + 1]);
const NAMED = [...small, [16, 9], [9, 16]]
  .sort((a, b) => a[0] + a[1] - b[0] - b[1])
  .map(([across, down]) => {
    const screen = { '8:5': [16, 10], '5:8': [10, 16], '7:3': [21, 9], '3:7': [9, 21] }[`${across}:${down}`];
    return screen ?? [across, down];
  });

// Two decimals, or as many as it takes to not look like a whole number it is not.
function decimals(value) {
  let digits = 2;
  while (Number.isInteger(Number(value.toFixed(digits))) && digits < 6) digits += 1;
  return String(Number(value.toFixed(digits)));
}

// A named ratio when these pixels are what it rounds to, or else in decimals.
export function ratioText({ width, height }) {
  const named = NAMED.find(([across, down]) => (
    even((width * down) / across) === height || even((height * across) / down) === width));
  if (named) return named.join(':');
  return width > height ? `${decimals(width / height)}:1` : `1:${decimals(height / width)}`;
}

// Width over height from "16:10", "16/10", "16x10" or "1.6"; undefined for anything else.
export function readRatio(text) {
  const match = /^(\d+(?:[.,]\d+)?)(?:\s*[:/x×]\s*(\d+(?:[.,]\d+)?))?$/i.exec(text.trim());
  if (!match) return undefined;
  const [across, down] = [match[1], match[2] ?? '1'].map((each) => Number(each.replace(',', '.')));
  return across > 0 && down > 0 ? across / down : undefined;
}

export function createFreeSize({ send }) {
  const element = document.createElement('div');
  element.className = 'free-size';
  let clip = null;
  let recording = null;
  let typing = null;
  const crop = () => toPixels(clip.square, recording);

  // `shown` gives the field's text for the pixels; `change` gives the new square, or null for text that is none.
  function entry(label, shown, change) {
    const draw = () => { field.value = shown(crop()); };
    const restore = () => {
      typing = null;
      draw();
    };
    const commit = (text) => {
      const square = text.trim() === shown(crop()) ? null : change(text);
      if (!square) return restore();
      typing = null;
      return send({ type: 'reshapeClip', id: clip.id, square });
    };
    const field = textField({ label, onCommit: commit, onCancel: restore });
    field.addEventListener('input', () => { typing = field; });
    return { field, draw };
  }

  const side = (label, name) => entry(label, (size) => String(size[name]), (text) => {
    const pixels = readWidth(text);
    return pixels ? resizeTo(clip.square, { ...crop(), [name]: pixels }, recording) : null;
  });
  const ratio = entry(say.ratio, ratioText, (text) => {
    const wanted = readRatio(text);
    return wanted ? withRatio(clip.square, wanted, recording) : null;
  });
  const width = side(say.width, 'width');
  const height = side(say.height, 'height');
  const entries = [ratio, width, height];
  const word = (text) => Object.assign(document.createElement('span'), { textContent: text });
  element.append(word(say.ratio), ratio.field, width.field, word('×'), height.field, word(words.panel.pixels));

  return {
    element,
    update(next, sheet) {
      // What is being typed stays while it is still the same clip's.
      if (next.id !== clip?.id || document.activeElement !== typing) typing = null;
      clip = next;
      recording = sheet.recording;
      element.hidden = clip.shape !== null;
      for (const { field, draw } of entries) if (field !== typing) draw();
    },
  };
}
