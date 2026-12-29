// Every message a window may send, with the values it must carry.
const text = (value) => typeof value === 'string' && value.length > 0 && value.length <= 4096;
const id = text;
const flag = (value) => typeof value === 'boolean';
const number = Number.isFinite;
const square = (value) => value !== null && typeof value === 'object' && Object.keys(value).length === 4
  && ['x', 'y', 'width', 'height'].every((side) => number(value[side]));
// A value the intent may also go without.
const optional = (check) => Object.assign((value) => check(value), { optional: true });
const shape = (value) => value === null || ['landscape', 'square', 'portrait', 'vertical', 'itch-cover'].includes(value);
const target = { id, destination: text, format: (value) => value === 'gif' || value === 'mp4' };

// Null puts an area back at its usual size.
const size = (value) => value === null || (number(value) && value > 0);

const INTENTS = {
  // Answered by the shell.
  ready: {},
  chooseRecording: {},
  showExport: { row: id },
  openPreview: { id },
  findRecording: { id },
  setPanes: { side: size, timeline: size, exports: size },
  // Passed on to the workspace.
  open: { path: text },
  openProject: { id },
  newProject: { id: optional(id) },
  renameProject: { id, name: text },
  removeProject: { id },
  showProjects: {},
  selectClip: { id },
  addClip: { name: text, square, start: number, shape: optional(shape) },
  setShape: { id, shape },
  setGame: { name: text },
  saveSquare: { id },
  removeSquare: { square: id },
  addSaved: { square: id, start: number },
  renameClip: { id, name: text },
  moveClip: { id, start: number },
  trimClip: { id, start: number, end: number },
  reshapeClip: { id, square },
  duplicateClip: { id },
  removeClip: { id },
  includeClip: { id, included: flag },
  setTarget: { ...target, on: flag },
  setSound: { ...target, sound: flag },
  setLoop: { id, plays: (value) => [0, 1, 2, 3, 5].includes(value), direction: (value) => value === 'forward' || value === 'bounce' },
  setWidth: { id, destination: text, width: (value) => value === null || number(value) },
  setQuality: { id, destination: text, quality: (value) => value === null || (Number.isInteger(value) && value >= 1 && value <= 12) },
  // One clip, or only its files for one destination, or every ticked clip without an id. `existing` is the answer for files already there.
  startExport: { id: optional(id), destination: optional(text), existing: optional((value) => value === 'overwrite' || value === 'skip') },
  exportStill: { id, time: number },
  cancelExport: {},
};

// The intent with only its known values, or null when anything is missing, extra or of the wrong kind.
export function readIntent(message) {
  if (message === null || typeof message !== 'object' || !Object.hasOwn(INTENTS, message.type)) return null;
  const { type, ...values } = message;
  const checks = INTENTS[type];
  if (!Object.keys(values).every((name) => Object.hasOwn(checks, name))) return null;
  const fine = ([name, check]) => (Object.hasOwn(values, name) ? check(values[name]) : check.optional === true);
  if (!Object.entries(checks).every(fine)) return null;
  return { type, ...values };
}
