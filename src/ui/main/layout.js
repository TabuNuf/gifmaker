// The window's areas: notes, the empty state, and the grid with its top bar, video, side panel and timeline.
import { button } from '../components/index.js';
import { words } from '../words.js';

const make = (tag, className, parent) => {
  const element = parent.appendChild(document.createElement(tag));
  element.className = className;
  return element;
};

export function createLayout({ onOpen }) {
  const notes = make('div', 'notes', document.body);
  notes.setAttribute('role', 'status');
  const missing = make('p', 'note note-warning', notes);
  const notice = make('p', 'note note-warning', notes);

  const empty = make('main', 'empty', document.body);
  const message = make('p', '', empty);
  empty.append(button({ label: words.main.open, variant: 'primary', onClick: onOpen }));

  const app = make('main', 'app', document.body);
  const top = make('header', 'top', app);
  const name = make('h1', 'recording-name', top);
  top.append(button({ label: words.main.open, onClick: onOpen }));
  const actions = make('div', 'top-actions', top);
  const video = make('div', 'video-area', app);
  const side = make('aside', 'side', app);
  const timeline = make('section', 'timeline-area', app);

  const say = (element, text) => {
    element.textContent = text ?? '';
    element.hidden = !text;
  };
  return {
    app,
    actions,
    video,
    side,
    timeline,
    show({ recording, notice: reason, missingTools, opening }) {
      const formulae = [...new Set(missingTools.map((tool) => (tool === 'ffprobe' ? 'ffmpeg' : tool)))];
      say(missing, missingTools.length ? words.missing(missingTools, formulae) : '');
      say(notice, reason ? words.notices[reason.key] ?? words.notices['recording.unreadable'] : '');
      message.textContent = opening ? words.main.reading : words.main.drop;
      empty.hidden = Boolean(recording);
      app.hidden = !recording;
      name.textContent = opening ? words.main.reading : recording?.name ?? '';
    },
  };
}
