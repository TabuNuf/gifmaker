// Shows every control in each of its variants and states, in both themes.
import { button, confirm, iconButton, menu, select, slider, statusChip, textField, tickBox } from '../components/index.js';
import { words } from '../words.js';

const say = words.gallery;
const as = (name, element) => {
  element.classList.add(name);
  return element;
};

const specimens = {
  button: () => ['plain', 'primary'].flatMap((variant) => {
    const make = (extra) => button({ label: variant === 'primary' ? say.export : say.save, variant, ...extra });
    return [make(), as('is-hover', make()), as('is-focus', make()), make({ disabled: true })];
  }),
  iconButton: () => [
    iconButton({ icon: 'play', label: say.play }),
    iconButton({ icon: 'pause', label: say.pause }),
    as('is-hover', iconButton({ icon: 'play', label: say.play })),
    as('is-focus', iconButton({ icon: 'play', label: say.play })),
    iconButton({ icon: 'play', label: say.play, disabled: true }),
  ],
  textField: () => [
    textField({ label: say.name }),
    textField({ label: say.name, value: say.clipName }),
    as('is-focus', textField({ label: say.name, value: say.clipName })),
    textField({ label: say.name, value: say.clipName, disabled: true }),
  ],
  tickBox: () => [
    tickBox({ label: say.sound }),
    tickBox({ label: say.sound, checked: true }),
    as('is-focus', tickBox({ label: say.sound, checked: true })),
    tickBox({ label: say.sound, disabled: true }),
    tickBox({ label: say.sound, checked: true, disabled: true }),
  ],
  select: () => {
    const options = [{ value: 0, label: say.forever }, { value: 1, label: say.once }];
    return [
      select({ label: say.plays, options }),
      as('is-focus', select({ label: say.plays, options, value: 1 })),
      select({ label: say.plays, options, disabled: true }),
    ];
  },
  slider: () => [
    slider({ label: say.time }),
    slider({ label: say.time, value: 0.5 }),
    as('is-focus', slider({ label: say.time, value: 0.5 })),
    slider({ label: say.time, value: 0.5, disabled: true }),
  ],
  menu: () => {
    const make = () => menu({ label: say.more, items: [{ label: say.rename, onSelect() {} }, { label: say.delete, onSelect() {} }] });
    return [make(), make()];
  },
  confirm: () => [
    confirm({ message: say.question, yes: say.delete, no: say.cancel, open: true }),
    confirm({ message: say.question, yes: say.delete, no: say.cancel, other: { label: say.rename, onSelect() {} }, open: true }),
  ],
  statusChip: () => [
    statusChip({ text: say.waiting }),
    statusChip({ text: say.tooLong, kind: 'warning' }),
    statusChip({ text: say.failed, kind: 'failure' }),
    statusChip({ text: say.done, kind: 'done' }),
  ],
};

for (const theme of ['light', 'dark']) {
  const column = document.body.appendChild(document.createElement('section'));
  column.className = `gallery-theme theme-${theme}`;
  column.appendChild(document.createElement('h1')).textContent = say[theme];
  for (const [name, make] of Object.entries(specimens)) {
    const row = column.appendChild(document.createElement('div'));
    row.className = 'gallery-row';
    row.appendChild(document.createElement('h2')).textContent = name;
    row.append(...make());
  }
}
// Only one menu can be open at a time: the last one shows the open state.
[...document.querySelectorAll('.menu-button')].at(-1).click();
