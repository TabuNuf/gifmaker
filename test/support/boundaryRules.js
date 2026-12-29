// The module rules of Docs/Architecture.md, checked over file texts.
import { isBuiltin } from 'node:module';
import { posix } from 'node:path';
import { tokenize } from './tokenize.js';

// `may` lists the tiers a tier can import from; `only` narrows one of them to named modules.
const TIERS = {
  domain: { may: ['domain'], node: false, electron: false },
  adapters: { may: ['domain'], node: true, electron: false },
  shell: { may: ['domain'], only: { domain: ['workspace'] }, node: true, electron: true },
  // A dragged square is drawn at once, so the page shares the pure geometry.
  ui: { may: ['ui', 'domain'], only: { domain: ['geometry'] }, node: false, electron: false },
};
// The composition root is above every tier.
const ROOT = { may: ['domain', 'adapters', 'shell'], node: true, electron: true };
const ROOT_FILE = 'src/main.js';
// Low to high: a domain module imports only those before it.
const DOMAIN_ORDER = [
  'geometry', 'recording', 'destinations', 'clips', 'squares', 'fit', 'export', 'results', 'projects', 'workspace',
];
// Tiers whose modules never import each other.
const SEALED = ['adapters', 'shell'];

const LINE_LIMIT = 300;
// A file over the limit needs an entry here: path to how it will be split.
const LONG_FILES = {};

// Where a path sits: its tier, and its module (null for a file directly in the tier folder).
function place(path) {
  const [src, tier, ...rest] = path.split('/');
  if (src !== 'src' || !Object.hasOwn(TIERS, tier)) return null;
  return { tier, module: rest.length > 1 ? rest[0] : null };
}

function importedPaths(tokens) {
  const found = [];
  tokens.forEach((token, i) => {
    const next = tokens[i + 1];
    if (token.type !== 'word' || tokens[i - 1]?.value === '.') return;
    if (token.value === 'from' && next?.type === 'string') found.push(next.value);
    if (token.value === 'import' && next?.type === 'string') found.push(next.value);
    if ((token.value === 'import' || token.value === 'require') && next?.value === '(') {
      const argument = tokens[i + 2];
      const literal = argument?.type === 'string' && [')', ','].includes(tokens[i + 3]?.value);
      found.push(literal ? argument.value : null);
    }
  });
  return found;
}

function importProblem(path, specifier) {
  if (specifier === null) return 'imports a path that is not written out';
  const from = path === ROOT_FILE ? null : place(path);
  const rules = from ? TIERS[from.tier] : ROOT;
  const name = from ? from.tier : 'the root';
  if (specifier === 'electron' || specifier.startsWith('electron/')) {
    return rules.electron ? null : `${name} may not use Electron`;
  }
  if (isBuiltin(specifier)) return rules.node ? null : `${name} may not use ${specifier}`;
  if (!specifier.startsWith('.')) return `${specifier} is not a package this project uses`;

  const target = posix.join(posix.dirname(path), specifier);
  const to = place(target);
  if (!to) return `${specifier} is outside the tiers`;
  if (from && from.tier === to.tier && from.module === to.module && to.module) return null;
  if (!rules.may.includes(to.tier)) return `${name} may not import from ${to.tier}`;
  const allowed = rules.only?.[to.tier];
  if (allowed && !allowed.includes(to.module)) return `${name} may not import ${to.tier}/${to.module}`;
  if (from && from.tier === to.tier) {
    if (SEALED.includes(to.tier)) return `modules of ${to.tier} never import each other`;
    // The pages' word table is a module of one file.
    if (target === 'src/ui/words.js') return null;
    if (to.tier === 'domain'
      && !(DOMAIN_ORDER.indexOf(to.module) < DOMAIN_ORDER.indexOf(from.module))) {
      return `domain/${from.module} may not import domain/${to.module}: it is not lower`;
    }
  }
  if (target !== `src/${to.tier}/${to.module}/index.js`) return `${specifier} reaches past index.js`;
  return null;
}

// Splits `a = 1, b = new X()` at the commas outside brackets.
function declarators(tokens, start) {
  const list = [[]];
  let depth = 0;
  for (let i = start; i < tokens.length; i += 1) {
    const { value, type, newline } = tokens[i];
    const before = list.at(-1).at(-1)?.value;
    if (type === 'punct' && '([{'.includes(value)) depth += 1;
    if (type === 'punct' && ')]}'.includes(value)) depth -= 1;
    if (depth < 0 || (depth === 0 && value === ';')) break;
    // A new line ends the statement unless an operator or comma carries it on.
    const carries = before === undefined || [',', '=', '.', '+', '-', '?', ':', '|', '&'].includes(before);
    if (depth === 0 && newline && !carries && type === 'word') break;
    if (depth === 0 && value === ',') list.push([]);
    else list.at(-1).push(tokens[i]);
  }
  return list;
}

// Exports that another module could change under its feet.
function sharedState(tokens) {
  const found = [];
  const mutable = new Set();
  const exported = [];
  let depth = 0;
  tokens.forEach((token, i) => {
    const { value, type } = token;
    if (type === 'punct' && '([{'.includes(value)) depth += 1;
    if (type === 'punct' && ')]}'.includes(value)) depth -= 1;
    if (depth !== 0 && !(value === '{' && depth === 1)) return;
    const isExport = tokens[i - 1]?.value === 'export';
    if (['let', 'var', 'const'].includes(value)) {
      for (const [name, ...rest] of declarators(tokens, i + 1)) {
        const made = rest[0]?.value === '=' && rest[1]?.value === 'new';
        if (value !== 'const' || made) mutable.add(name?.value);
        if (isExport && value !== 'const') found.push(`exports a ${value}: ${name?.value}`);
        if (isExport && value === 'const' && made) found.push(`exports an object made with new: ${name.value}`);
      }
    }
    if (value === 'default' && isExport) {
      if (tokens[i + 1]?.value === 'new') found.push('exports an object made with new by default');
      else exported.push(tokens[i + 1]?.value);
    }
    if (value === '{' && isExport) {
      for (let j = i + 1; j < tokens.length && tokens[j].value !== '}'; j += 1) {
        if (['{', ','].includes(tokens[j - 1].value)) exported.push(tokens[j].value);
      }
    }
  });
  for (const name of exported) {
    if (mutable.has(name)) found.push(`exports shared mutable state: ${name}`);
  }
  return found;
}

// `files` maps a path such as src/domain/geometry/index.js to its text.
export function checkBoundaries(files, longFiles = LONG_FILES) {
  const violations = [];
  for (const [path, text] of Object.entries(files)) {
    const report = (problem) => violations.push(`${path}: ${problem}`);
    const lines = text.replace(/\n$/, '').split('\n').length;
    if (lines > LINE_LIMIT && !longFiles[path]) report(`${lines} lines, over ${LINE_LIMIT} with no entry`);
    const at = place(path);
    if (path !== ROOT_FILE && !at) report('is not in a tier');
    if (at?.tier === 'domain' && !DOMAIN_ORDER.includes(at.module)) report('is in no known domain module');
    const tokens = tokenize(text);
    for (const specifier of importedPaths(tokens)) {
      const problem = importProblem(path, specifier);
      if (problem) report(problem);
    }
    sharedState(tokens).forEach(report);
  }
  return violations;
}
