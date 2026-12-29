// Every project, the one changed last first: open, rename, delete, or start another on its recording.
import { button, confirm, menu, textField } from '../components/index.js';
import { words } from '../words.js';

const say = words.projects;
const make = (tag, className, parent) => {
  const element = parent.appendChild(document.createElement(tag));
  element.className = className;
  return element;
};

export function createProjectsPage({ send }) {
  const element = document.createElement('main');
  element.className = 'projects';
  element.hidden = true;
  element.append(button({ label: say.open, variant: 'primary', onClick: () => send({ type: 'chooseRecording' }) }));
  const message = make('p', 'projects-message', element);
  const list = make('ul', 'projects-list', element);
  const rows = new Map();
  let asking = null;

  function ask({ id, name }) {
    const dialog = confirm({
      message: say.question(name),
      yes: say.delete,
      no: say.cancel,
      onYes: () => send({ type: 'removeProject', id }),
    });
    dialog.addEventListener('close', () => dialog.remove());
    element.append(dialog);
    dialog.showModal();
    asking = dialog;
  }

  function addRow(id) {
    const item = make('li', 'project-row', list);
    const open = make('button', 'project-open', item);
    open.type = 'button';
    const [name, recording, clips, changed] = ['project-name', 'dim', 'dim', 'dim project-changed']
      .map((className) => make('span', className, open));
    const row = { item, open, name, recording, clips, changed, field: null, project: null };
    open.addEventListener('click', () => send({ type: 'openProject', id }));
    item.append(menu({
      label: say.actions,
      items: [
        { label: say.rename, onSelect: () => rename(row) },
        { label: say.newFrom, onSelect: () => send({ type: 'newProject', id }) },
        { label: say.delete, onSelect: () => ask(row.project) },
      ],
    }));
    rows.set(id, row);
    return row;
  }

  function rename(row) {
    if (row.field) return;
    const done = () => {
      row.field.remove();
      row.field = null;
      row.open.hidden = false;
    };
    row.field = textField({
      label: say.name,
      value: row.project.name,
      onCancel: done,
      onCommit(value) {
        const name = value.trim();
        if (name && name !== row.project.name) send({ type: 'renameProject', id: row.project.id, name });
        done();
      },
    });
    row.open.hidden = true;
    row.open.before(row.field);
    row.field.focus();
    row.field.select();
  }

  return {
    element,
    update({ recording, projects, opening }) {
      element.hidden = Boolean(recording);
      // A dialog left open in a hidden page would still block the one shown.
      if (recording) asking?.close();
      element.classList.toggle('projects-none', projects.length === 0);
      message.textContent = opening ? words.main.reading : words.main.drop;
      message.hidden = !opening && projects.length > 0;
      for (const [id, { item }] of rows) {
        if (projects.some((project) => project.id === id)) continue;
        item.remove();
        rows.delete(id);
      }
      projects.forEach((project, i) => {
        const row = rows.get(project.id) ?? addRow(project.id);
        row.project = project;
        row.name.textContent = project.name;
        row.recording.textContent = project.recording;
        row.clips.textContent = say.clips(project.clips);
        row.changed.textContent = say.changed(project.changed);
        row.open.title = project.name;
        // Moving a row takes its focus, so only one out of place moves.
        if (list.children[i] !== row.item) list.insertBefore(row.item, list.children[i] ?? null);
      });
    },
  };
}
