// The preview window: plays the selected clip's square and times, over and over, and follows edits.
import { words } from '../words.js';
import { cropBox } from './cropBox.js';

// Frame times are fractions, so an end a hair away still counts.
const EPSILON = 0.001;

const make = (tag, className, parent) => {
  const element = parent.appendChild(document.createElement(tag));
  element.className = className;
  return element;
};

const hint = make('p', 'hint', document.body);
hint.textContent = words.preview.none;
const stage = make('div', 'stage', document.body);
const video = make('video', '', stage);
video.muted = true;
video.preload = 'auto';
const canvas = make('canvas', '', stage);
const context = canvas.getContext('2d');

let recording = null;
let clip = null;
let url = '';
let playing = '';
let seeking = true;
let again = false;

// The canvas keeps its last picture whenever there is no frame to draw.
function draw() {
  if (video.readyState < 2) return;
  const { x, y, width, height } = cropBox(clip.square, recording);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  context.drawImage(video, x, y, width, height, 0, 0, width, height);
}

function restart() {
  if (!clip || video.readyState < 1) return;
  seeking = true;
  video.pause();
  // A dragged time asks again and again: only the newest is sought once the last seek lands.
  if (video.seeking) again = true;
  else video.currentTime = clip.start;
}

video.addEventListener('loadedmetadata', restart);
video.addEventListener('seeked', () => {
  if (!clip) return;
  if (again) {
    again = false;
    video.currentTime = clip.start;
    return;
  }
  seeking = false;
  draw();
  video.play().catch(() => {});
});
video.addEventListener('ended', () => { if (!seeking) restart(); });

function onFrame(now, { mediaTime }) {
  video.requestVideoFrameCallback(onFrame);
  if (!clip || seeking) return;
  if (mediaTime < clip.end - EPSILON) draw();
  if (mediaTime + 1 / recording.framesPerSecond >= clip.end - EPSILON) restart();
}
video.requestVideoFrameCallback(onFrame);

function show(sheet) {
  recording = sheet.recording;
  clip = sheet.clip;
  hint.hidden = Boolean(clip);
  stage.hidden = !clip;
  document.title = clip?.name ?? words.preview.title;
  if (!clip) {
    playing = '';
    video.pause();
    context.clearRect(0, 0, canvas.width, canvas.height);
    return;
  }
  const next = `recording://open/${recording.id}`;
  const key = JSON.stringify([next, clip.id, clip.start, clip.end, clip.loop]);
  const changed = key !== playing;
  playing = key;
  if (next !== url) {
    url = next;
    again = false;
    seeking = true;
    video.src = url;
  } else if (changed) restart();
  // A moved square shows at once, without starting the clip again.
  else if (!seeking && video.currentTime < clip.end - EPSILON) draw();
}

window.gifmaker.listen(show);
window.gifmaker.send({ type: 'ready' });
