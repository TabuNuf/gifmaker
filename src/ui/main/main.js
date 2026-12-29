// Builds the main window from its parts and passes each sheet on to them.
import { createLayout } from './layout.js';
import { listenKeys } from './keys.js';
import { createSquareLayer } from './squareLayer.js';
import { stepTime } from './time.js';
import { createTimeline } from './timeline.js';
import { createTransport } from './transport.js';
import { createVideo } from './video.js';

const send = (intent, file) => window.gifmaker.send(intent, file);
let sheet = null;

const layout = createLayout({ onOpen: () => send({ type: 'chooseRecording' }) });
const video = createVideo({
  onTime(time) {
    transport.show(time);
    timeline.movePlayhead();
  },
});
const transport = createTransport(video);
const timeline = createTimeline({ send, time: () => video.time(), seek: (to) => video.seek(to) });
const squares = createSquareLayer({ send, time: () => video.time() });
layout.video.append(video.element, squares.element);
layout.app.append(transport.element);
layout.timeline.append(timeline.element);

listenKeys({
  toggle: () => video.toggle(),
  step(direction, big) {
    if (!sheet?.recording) return;
    video.pause();
    const frames = direction * (big ? Math.round(sheet.recording.framesPerSecond) : 1);
    video.seek(stepTime(video.time(), sheet.recording, frames));
  },
  // I and O set where the selected clip starts or ends.
  mark(edge) {
    const clip = sheet?.clips.find(({ id }) => id === sheet.selected);
    if (clip) send({ type: 'trimClip', id: clip.id, start: clip.start, end: clip.end, [edge]: video.time() });
  },
});

document.addEventListener('dragover', (event) => event.preventDefault());
document.addEventListener('drop', (event) => {
  event.preventDefault();
  const [file] = event.dataTransfer.files;
  if (file) send({ type: 'open' }, file);
});

window.gifmaker.listen((next) => {
  sheet = next;
  layout.show(sheet);
  squares.update(sheet);
  const { recording } = sheet;
  if (!recording) return;
  video.load(`recording://open/${recording.id}`, recording.seconds);
  transport.show(video.time(), recording.seconds);
  timeline.update(sheet);
});
send({ type: 'ready' });
