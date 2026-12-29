// Builds the main window from its parts and passes each sheet on to them.
import { createClipPanel } from './clipPanel.js';
import { button } from '../components/index.js';
import { words } from '../words.js';
import { createExportButtons } from './exportButtons.js';
import { createExportList } from './exportList.js';
import { createExportQuestion } from './exportQuestion.js';
import { createLayout } from './layout.js';
import { listenKeys } from './keys.js';
import { createPanes } from './panes.js';
import { createSquareLayer } from './squareLayer.js';
import { createSquaresMenu } from './squaresMenu.js';
import { stepTime } from './time.js';
import { createTimeline } from './timeline.js';
import { createTransport } from './transport.js';
import { createVideo } from './video.js';

let sheet = null;
// Set while another project is drawn: what a field still holds belongs to the one that left.
let switching = false;

function send(intent, file) {
  if (switching) return;
  // The preview takes over the watching, so this one stops.
  if (intent.type === 'openPreview') video.pause();
  window.gifmaker.send(intent, file);
}

const layout = createLayout({ send });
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
const clipPanel = createClipPanel({ send, time: () => video.time() });
const exportList = createExportList({ send });
const exportButtons = createExportButtons({ send });
const exportQuestion = createExportQuestion({ send });
const panes = createPanes({ app: layout.app, areas: { side: layout.side, timeline: layout.timeline, exports: exportList.element }, send });
layout.side.append(clipPanel.element, panes.lines.exports, exportList.element);
layout.app.append(panes.lines.side, panes.lines.timeline);
const squaresMenu = createSquaresMenu({ send, time: () => video.time() });
const newClip = button({ label: words.square.add, onClick: () => squares.startDrawing() });
layout.actions.append(newClip, squaresMenu.element, ...exportButtons.elements);

listenKeys({
  active: () => Boolean(sheet?.recording),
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

// A name still being typed when the window closes is kept, as it is when the field is left.
window.addEventListener('beforeunload', () => document.activeElement?.blur());

function draw() {
  panes.open(sheet.panes);
  layout.show(sheet);
  squares.update(sheet);
  squaresMenu.update(sheet);
  exportQuestion.update(sheet);
  const { recording } = sheet;
  if (!recording) return video.unload();
  video.load(`recording://open/${recording.id}`, recording.seconds);
  transport.show(video.time(), recording.seconds);
  timeline.update(sheet);
  clipPanel.update(sheet);
  exportList.update(sheet);
  exportButtons.update(sheet);
  return undefined;
}

window.gifmaker.listen((next) => {
  switching = sheet !== null && next.recording?.id !== sheet.recording?.id;
  if (switching) document.activeElement?.blur();
  sheet = next;
  try {
    draw();
  } finally {
    switching = false;
  }
});
send({ type: 'ready' });
