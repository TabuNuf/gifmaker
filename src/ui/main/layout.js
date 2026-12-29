// The window's areas: notes, the Projects page, and the grid with its top bar, video, side panel and timeline.
import { button, textField } from '../components/index.js';
import { words } from '../words.js';
import { createProjectsPage } from './projectsPage.js';

const make = (tag, className, parent) => {
  const element = parent.appendChild(document.createElement(tag));
  element.className = className;
  return element;
};

export function createLayout({ send }) {
  const notes = make('div', 'notes', document.body);
  notes.setAttribute('role', 'status');
  const missing = make('p', 'note note-warning', notes);
  const notice = make('p', 'note note-warning', notes);
  const reasonText = make('span', '', notice);
  // The project whose recording the notice is about.
  let lost = null;
  const find = button({ label: words.projects.find, onClick: () => send({ type: 'findRecording', id: lost }) });
  find.classList.add('note-action');
  notice.append(find);

  const projects = createProjectsPage({ send });
  document.body.append(projects.element);

  const app = make('main', 'app', document.body);
  app.hidden = true;
  const top = make('header', 'top', app);
  top.append(button({ label: words.projects.title, onClick: () => send({ type: 'showProjects' }) }));
  let project = null;
  const commit = (value) => {
    const next = value.trim();
    if (next && project && next !== project.name) send({ type: 'renameProject', id: project.id, name: next });
    else name.value = project?.name ?? '';
  };
  const name = textField({ label: words.projects.name, onCommit: commit, onCancel: () => { name.value = project?.name ?? ''; } });
  name.classList.add('project-field');
  // Done with the name, the keys go back to the video.
  name.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === 'Escape') name.blur();
  });
  top.append(name);
  const source = make('span', 'recording-name dim', top);
  top.append(
    button({ label: words.projects.newHere, onClick: () => send({ type: 'newProject' }) }),
    button({ label: words.main.open, onClick: () => send({ type: 'chooseRecording' }) }),
  );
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
    show(sheet) {
      const { recording, notice: reason, missingTools, opening } = sheet;
      const formulae = [...new Set(missingTools.map((tool) => (tool === 'ffprobe' ? 'ffmpeg' : tool)))];
      say(missing, missingTools.length ? words.missing(missingTools, formulae) : '');
      const text = reason ? words.notices[reason.key] ?? words.notices['recording.unreadable'] : '';
      say(reasonText, typeof text === 'function' ? text(reason.name) : text);
      notice.hidden = !reason;
      lost = reason?.id ?? null;
      find.hidden = !lost;
      projects.update(sheet);
      app.hidden = !recording;
      // A name being typed is left alone while it is still the same project's.
      if (document.activeElement !== name || sheet.project?.id !== project?.id) name.value = sheet.project?.name ?? '';
      project = sheet.project;
      source.textContent = opening ? words.main.reading : recording?.name ?? '';
      source.title = recording?.path ?? '';
    },
  };
}
