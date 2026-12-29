// The preview window: plays the selected clip's square as its loop says, and follows edits.
// A made file chosen in the View list takes its place; see resultView.js.
import { button } from '../components/index.js';
import { words } from '../words.js';
import { cropBox, keptSize } from './cropBox.js';
import { createFrames, keptRate, slotAt } from './frames.js';
import { passAt } from './passes.js';
import { createResultView } from './resultView.js';

// Frame times are fractions, so an end a hair away still counts.
const EPSILON = 0.001;
// A frame this far from where the video stands is from before a seek.
const STALE = 0.25;

const make = (tag, className, parent) => {
  const element = parent.appendChild(document.createElement(tag));
  element.className = className;
  return element;
};

const hint = make('p', 'hint', document.body);
hint.textContent = words.preview.none;
const stage = make('div', 'stage', document.body);
const video = make('video', 'source', stage);
video.muted = true;
video.preload = 'auto';
const canvas = make('canvas', '', stage);
const context = canvas.getContext('2d');
const under = make('div', 'under', document.body);
const view = createResultView({ stage, bar: under, onChange: showingResult });
const warning = make('p', 'note-warning', under);
warning.textContent = words.problems.tooLongToBounce;
const again = under.appendChild(button({ label: words.preview.again, onClick: () => (view.showing ? view.again() : restart()) }));

const frames = createFrames();
let recording = null;
let clip = null;
let url = '';
let playing = '';
let square = '';
// How often play was pressed in the main window.
let asked = 0;
// 'seek' to the start, 'forward', 'backward', or 'done' on the first frame.
let phase = 'seek';
let pass = 0;
let paused = false;
// A made file is shown, and Live waits.
let away = false;
let reseek = false;
let elapsed = 0;
let last = null;
let clock = 0;

const stopped = () => paused || away;
const turns = () => !clip.tooLongToBounce;
const finished = () => passAt(pass, clip.loop, turns()) === null;
const rate = () => keptRate(recording.framesPerSecond);

function paint(source, x, y, width, height) {
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  context.drawImage(source, x, y, width, height, 0, 0, width, height);
}

// The canvas keeps its last picture whenever there is no frame to draw.
function draw() {
  if (video.readyState < 2) return;
  const { x, y, width, height } = cropBox(clip.square, recording);
  paint(video, x, y, width, height);
}

function keep(time) {
  if (clip.loop.direction !== 'bounce' || !turns()) return;
  const { x, y, width, height } = cropBox(clip.square, recording);
  const size = keptSize({ width, height });
  frames.keep(slotAt(time - clip.start, rate()), () => createImageBitmap(video, x, y, width, height,
    { resizeWidth: size.width, resizeHeight: size.height }));
}

function stopClock() {
  cancelAnimationFrame(clock);
  last = null;
}

// Where the backward pass stands: the kept frame, or the recording itself when there is none.
function showBackward() {
  const left = Math.max(clip.end - clip.start - elapsed, 0);
  const slot = slotAt(Math.min(left, clip.end - clip.start - EPSILON), rate());
  const bitmap = frames.near(slot);
  if (bitmap) paint(bitmap, 0, 0, bitmap.width, bitmap.height);
  else if (!video.seeking) video.currentTime = clip.start + slot / rate();
}

function tick(now) {
  clock = requestAnimationFrame(tick);
  elapsed += last === null ? 0 : (now - last) / 1000;
  last = now;
  showBackward();
  if (elapsed >= clip.end - clip.start) endPass();
}

// A dragged time asks again and again: only the newest is sought once the last seek lands.
function toStart() {
  stopClock();
  phase = 'seek';
  video.pause();
  if (video.seeking) reseek = true;
  else video.currentTime = clip.start;
}

// The bar under the picture: there while a clip is, with Play again when there is something to start over.
function controls() {
  under.hidden = !clip;
  warning.hidden = !clip?.tooLongToBounce;
  again.hidden = !(view.showing || phase === 'done');
}

function startPass() {
  again.hidden = !view.showing;
  if (passAt(pass, clip.loop, turns()) !== 'backward') return toStart();
  phase = 'backward';
  elapsed = 0;
  stopClock();
  if (!stopped()) clock = requestAnimationFrame(tick);
  return undefined;
}

function endPass() {
  video.pause();
  pass += 1;
  startPass();
}

function restart() {
  if (!clip || video.readyState < 1) return;
  pass = 0;
  paused = false;
  frames.clear();
  startPass();
}

function resume() {
  if (stopped()) return;
  if (phase === 'backward') clock = requestAnimationFrame(tick);
  else if (phase !== 'forward') return;
  // Playing an ended video would start the recording over.
  else if (video.ended) endPass();
  else video.play().catch(() => {});
}

function togglePause() {
  if (!clip) return;
  if (view.showing) return view.togglePause();
  if (phase === 'done') return restart();
  paused = !paused;
  if (!paused) return resume();
  stopClock();
  if (phase === 'forward') video.pause();
  return undefined;
}

function showingResult(showing) {
  away = showing;
  canvas.hidden = showing;
  if (showing) {
    stopClock();
    if (phase === 'forward') video.pause();
  } else if (clip) resume();
  controls();
}

video.addEventListener('loadedmetadata', restart);
video.addEventListener('seeked', () => {
  if (!clip) return;
  if (phase === 'backward') return draw();
  if (phase !== 'seek' && phase !== 'done') return;
  if (reseek) {
    reseek = false;
    video.currentTime = clip.start;
    return;
  }
  draw();
  if (finished()) {
    phase = 'done';
    again.hidden = false;
    return;
  }
  phase = 'forward';
  keep(video.currentTime);
  if (!stopped()) video.play().catch(() => {});
});
video.addEventListener('ended', () => { if (clip && phase === 'forward') endPass(); });

function onFrame(now, { mediaTime }) {
  video.requestVideoFrameCallback(onFrame);
  if (!clip || phase !== 'forward' || Math.abs(mediaTime - video.currentTime) > STALE) return;
  if (mediaTime < clip.end - EPSILON) {
    draw();
    keep(mediaTime);
  }
  if (!video.paused && mediaTime + 1 / recording.framesPerSecond >= clip.end - EPSILON) endPass();
}
video.requestVideoFrameCallback(onFrame);

// A moved square shows at once, without starting the clip again. Frames of the old one are dropped.
function reframe() {
  frames.clear();
  if (phase === 'backward') showBackward();
  else if (phase !== 'seek' && video.currentTime < clip.end - EPSILON) draw();
}

function showLive(sheet) {
  recording = sheet.recording;
  clip = sheet.clip;
  hint.hidden = Boolean(clip);
  stage.hidden = !clip;
  document.title = clip?.name ?? words.preview.title;
  if (!clip) {
    playing = '';
    stopClock();
    video.pause();
    frames.clear();
    context.clearRect(0, 0, canvas.width, canvas.height);
    return;
  }
  const next = `recording://open/${recording.id}`;
  const key = JSON.stringify([next, clip.id, clip.start, clip.end, clip.loop]);
  const changed = key !== playing;
  const moved = JSON.stringify(clip.square) !== square;
  // Play pressed on a clip that has played its last time, or was paused.
  const replay = sheet.plays !== asked && (phase === 'done' || paused);
  if (sheet.plays !== asked) view.again();
  asked = sheet.plays;
  playing = key;
  square = JSON.stringify(clip.square);
  if (next !== url) {
    url = next;
    stopClock();
    frames.clear();
    reseek = false;
    phase = 'seek';
    video.src = url;
  } else if (changed || replay) restart();
  else if (moved) reframe();
}

function show(sheet) {
  showLive(sheet);
  view.update(sheet);
  controls();
}

// Heard before the MP4's own controls, so that Space pauses once.
document.addEventListener('keydown', (event) => {
  if (event.key !== ' ' || event.metaKey || event.ctrlKey || event.altKey) return;
  // A button or list reached with the keyboard keeps Space for itself.
  if (document.activeElement?.matches('button:focus-visible, select:focus-visible')) return;
  event.preventDefault();
  event.stopPropagation();
  if (!event.repeat) togglePause();
}, { capture: true });

under.hidden = true;
window.gifmaker.listen(show);
window.gifmaker.send({ type: 'ready' });
