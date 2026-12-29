// What a person does in the main window, for the audit tests.
import { basename } from 'node:path';

const text = JSON.stringify;

// Clicks what has these words, in the row of `within` when given.
export const click = (page, words, within) => page.run(`(() => {
  const rows = ${text(within ?? null)} ? [...document.querySelectorAll('.destination')].filter((row) => row.querySelector('.destination-name').textContent === ${text(within)}) : [document];
  const found = rows.flatMap((row) => [...row.querySelectorAll('button, label')]).find((each) => each.textContent.trim() === ${text(words)} && each.offsetParent);
  if (!found) throw new Error('nothing says ' + ${text(words)});
  found.click();
})()`);

// Adds the site to the clip when it is not there yet, then ticks the format unless adding did.
export async function tick(page, format, site) {
  const row = `[...document.querySelectorAll('.destination')].find((each) => each.offsetParent && each.querySelector('.destination-name').textContent === ${text(site)})`;
  const box = `[...${row}.querySelectorAll('.tick-box')].find((each) => each.textContent === ${text(format)}).querySelector('input')`;
  if (!(await page.run(`Boolean(${row})`))) await addDestination(page, site);
  await page.until(`Boolean(${row})`);
  if (!(await page.run(`${box}.checked`))) await click(page, format, site);
  await page.until(`${row} && ${box}.checked`);
}

export const addDestination = (page, site) => page.run(`(() => {
  const list = document.querySelector('.add-destination select');
  list.value = [...list.options].find((each) => each.textContent === ${text(site)}).value;
  list.dispatchEvent(new Event('change', { bubbles: true }));
})()`);

// Shares of the picture, from one corner to the other.
export async function draw(page, from, to, name) {
  const box = await rect(page, '.picture-box');
  const at = ([x, y]) => [box.x + x * box.width, box.y + y * box.height];
  await page.drag(at(from), at([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]), at(to));
  await page.until("document.querySelector('.naming input') === document.activeElement");
  await page.type(name);
  await page.key('Enter');
  await page.until(`!document.querySelector('.naming') && document.querySelector('.clip-panel input').value === ${text(name)}`);
}

export const scrub = (page, seconds) => page.run(`(async () => {
  const slider = document.querySelector('.transport input');
  slider.value = ${seconds};
  slider.dispatchEvent(new Event('input', { bubbles: true }));
  const video = document.querySelector('video');
  while (video.seeking || Math.abs(video.currentTime - ${seconds}) > 0.1) await new Promise((next) => setTimeout(next, 20));
  document.activeElement?.blur();
})()`);

export const rect = (page, selector) => page.run(`(() => {
  const { x, y, width, height } = document.querySelector(${text(selector)}).getBoundingClientRect();
  return { x, y, width, height };
})()`);

export async function openRecording(page, path) {
  await page.until("document.querySelector('.projects')?.offsetParent");
  await page.drop(path);
  await page.until("document.querySelector('.app').offsetParent && document.querySelector('.app video')?.readyState >= 2");
  await page.until(`document.querySelector('.recording-name').textContent === ${text(basename(path))}`);
}

// Chooses in the list with this label, as a change by hand does.
export const choose = (page, label, option) => page.run(`(() => {
  const list = [...document.querySelectorAll('.select')].find((each) => each.firstChild.textContent === ${text(label)}).querySelector('select');
  list.value = [...list.options].find((each) => each.textContent === ${text(option)}).value;
  list.dispatchEvent(new Event('change', { bubbles: true }));
})()`);

// What the window shows of the selected clip and the open project.
export const shown = (page) => page.run(`(() => {
  const of = (selector) => document.querySelector(selector);
  const [plays, direction] = [...document.querySelectorAll('.loop select')].map((each) => each.selectedOptions[0].textContent);
  return {
    project: of('.project-field').value,
    clips: [...document.querySelectorAll('.clip-name')].map((each) => each.textContent),
    clip: of('.clip-panel input').value,
    times: of('.name-line + .dim').textContent,
    plays,
    direction,
    sizes: [...document.querySelectorAll('.width-size')].filter((each) => each.offsetParent).map((each) => each.textContent),
    exports: [...document.querySelectorAll('.export-row')].map((row) => row.querySelector('.export-name').textContent + ' ' + row.querySelector('.status-chip').textContent),
  };
})()`);

export const projects = (page) => page.run("[...document.querySelectorAll('.project-row')].map((row) => [...row.querySelectorAll('.project-open span')].slice(0, 3).map((each) => each.textContent))");

export const openProject = async (page, name) => {
  await page.until(`[...document.querySelectorAll('.project-name')].some((each) => each.offsetParent && each.textContent === ${text(name)})`);
  await page.run(`[...document.querySelectorAll('.project-open')].find((each) => each.querySelector('.project-name').textContent === ${text(name)}).click()`);
  await page.until(`document.querySelector('.app').offsetParent && document.querySelector('.project-field').value === ${text(name)}`);
};

// The top bar's Export comes back when the export ends; a destination's own never leaves.
export const exported = (page, count, ms = 60000) => page.until(
  `document.querySelectorAll('.status-chip.status-done').length === ${count} && [...document.querySelectorAll('button')].some((each) => each.textContent === 'Export' && each.offsetParent && !each.closest('.destination'))`, ms);
