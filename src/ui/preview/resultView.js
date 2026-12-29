// The View list under the picture and the real file it shows. Live is preview.js's own.
import { select } from '../components/index.js';
import { formatSize, ofLimit, words } from '../words.js';

const LIVE = 'live';
const keyOf = ({ destination, format }) => `${destination} ${format}`;

// A file with an id is made and can be shown, even one over its limit.
export function viewOption(row) {
  const name = words.exports.row(words.destinations[row.destination], words.formats[row.format]);
  if (row.id) return { value: keyOf(row), label: name, disabled: false };
  const why = { waiting: 'notReady', working: 'notReady', doesNotFit: 'doesNotFit', failed: 'failed' }[row.state] ?? 'notMade';
  return { value: keyOf(row), label: words.preview.unready(name, words.preview[why]), disabled: true };
}

// The row of the chosen file while it is still the same one of the same clip, else null.
export function chosenRow(choice, clipId, results) {
  if (!choice || choice.clip !== clipId) return null;
  return results.find((row) => keyOf(row) === choice.key && row.id === choice.id) ?? null;
}

export function sizeOf({ state, bytes, limit }) {
  if (state === 'doesNotFit') return { text: words.sizes.over(formatSize(bytes), formatSize(limit)), warning: true };
  return { text: ofLimit(bytes, limit), warning: false };
}

// `onChange(showing)` is told when a file takes the picture's place and when it gives it back.
export function createResultView({ stage, bar, onChange }) {
  const list = bar.appendChild(select({ label: words.preview.view, options: [{ value: LIVE, label: words.preview.live }], onChange: choose }));
  // A list used with the pointer gives Space back to the MP4; one reached with the keyboard keeps it.
  let pointed = false;
  list.input.addEventListener('pointerdown', () => { pointed = true; });
  list.input.addEventListener('keydown', () => { pointed = false; });
  list.input.addEventListener('change', () => { if (pointed) list.input.blur(); });
  const size = bar.appendChild(document.createElement('span'));
  size.className = 'size';
  const image = stage.appendChild(document.createElement('img'));
  const video = stage.appendChild(document.createElement('video'));
  for (const media of [image, video]) {
    media.className = 'result';
    media.hidden = true;
    media.addEventListener('error', () => { if (choice && !media.hidden) choose(LIVE); });
  }
  video.loop = true;
  video.controls = true;
  // Saving a file is Export's job.
  video.setAttribute('controlslist', 'nodownload');
  video.disablePictureInPicture = true;
  const options = new Map();
  let clipId = null;
  let results = [];
  let choice = null;
  let replays = 0;

  const address = () => `recording://result/${choice.id}`;
  const playVideo = () => video.play().catch(() => {});

  function clear() {
    video.pause();
    video.removeAttribute('src');
    video.load();
    image.removeAttribute('src');
    video.hidden = true;
    image.hidden = true;
  }

  function showSize(row) {
    size.hidden = !row;
    if (!row) return;
    const { text, warning } = sizeOf(row);
    size.className = warning ? 'size note-warning' : 'size';
    size.textContent = text;
  }

  function choose(value) {
    const row = results.find((each) => each.id && keyOf(each) === value);
    const showing = Boolean(choice);
    clear();
    choice = row ? { clip: clipId, key: value, id: row.id, format: row.format } : null;
    list.input.value = row ? value : LIVE;
    showSize(row);
    if (choice?.format === 'mp4') {
      video.hidden = false;
      video.src = address();
      playVideo();
    } else if (choice) {
      image.hidden = false;
      image.src = address();
    }
    if (showing !== Boolean(choice)) onChange(Boolean(choice));
  }

  // Options are changed where they stand, so an open list is not rebuilt.
  function fill() {
    const wanted = results.map(viewOption);
    for (const [value, option] of options) {
      if (wanted.some((each) => each.value === value)) continue;
      option.remove();
      options.delete(value);
    }
    wanted.forEach(({ value, label, disabled }, at) => {
      const option = options.get(value) ?? document.createElement('option');
      options.set(value, option);
      option.value = value;
      if (option.textContent !== label) option.textContent = label;
      option.disabled = disabled;
      // Live stands first.
      if (list.input.options[at + 1] !== option) list.input.insertBefore(option, list.input.options[at + 1] ?? null);
    });
  }

  showSize(null);

  return {
    get showing() {
      return Boolean(choice);
    },
    update(sheet) {
      clipId = sheet.clip?.id ?? null;
      results = sheet.clip ? sheet.results : [];
      fill();
      if (!choice) return;
      const row = chosenRow(choice, clipId, results);
      if (!row) choose(LIVE);
      else {
        list.input.value = choice.key;
        showSize(row);
      }
    },
    // A GIF starts again only when it is loaded anew, so its address gets a new tail.
    again() {
      if (choice?.format === 'mp4') {
        video.currentTime = 0;
        playVideo();
      } else if (choice) {
        replays += 1;
        image.src = `${address()}?${replays}`;
      }
    },
    togglePause() {
      if (choice?.format !== 'mp4') return;
      if (video.paused) playVideo();
      else video.pause();
    },
  };
}
