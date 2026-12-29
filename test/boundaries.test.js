import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkBoundaries } from './support/boundaryRules.js';

function sources() {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const names = readdirSync(`${root}/src`, { recursive: true }).filter((name) => /\.(js|cjs|mjs)$/.test(name));
  return Object.fromEntries(names.map((name) => [`src/${name}`, readFileSync(`${root}/src/${name}`, 'utf8')]));
}

const one = (path, text) => checkBoundaries({ [path]: text });
const refused = (path, text) => assert.equal(one(path, text).length, 1, `${path}: ${text}\n${one(path, text)}`);
const allowed = (path, text) => assert.deepEqual(one(path, text), [], `${path}: ${text}`);

test('the real source keeps the module rules', () => {
  const files = sources();
  assert.ok(files['src/main.js']);
  assert.deepEqual(checkBoundaries(files), []);
});

test('a tier may not import a forbidden tier', () => {
  refused('src/domain/clips/index.js', "import { a } from '../../adapters/store/index.js';");
  refused('src/adapters/store/index.js', "import { a } from '../../shell/bridge/index.js';");
  refused('src/adapters/store/index.js', "import { a } from '../media/index.js';");
  refused('src/shell/bridge/index.js', "import { a } from '../../adapters/store/index.js';");
  refused('src/shell/bridge/index.js', "import { a } from '../../domain/clips/index.js';");
  refused('src/shell/bridge/index.js', "import { a } from '../windows/index.js';");
  refused('src/ui/main/app.js', "import { a } from '../../domain/clips/index.js';");
  refused('src/main.js', "import './ui/main/index.js';");
  refused('src/domain/clips/index.js', "export * from '../../../test/support/x.js';");
  refused('src/loose.js', 'const a = 1;');
});

test('the domain order holds', () => {
  refused('src/domain/geometry/index.js', "import { a } from '../recording/index.js';");
  refused('src/domain/clips/index.js', "export { a } from '../workspace/index.js';");
  refused('src/domain/madeUp/index.js', 'const a = 1;');
});

test('an import may not reach past index.js', () => {
  refused('src/domain/clips/index.js', "import { a } from '../geometry/move.js';");
  refused('src/ui/main/app.js', "import { a } from '../components/button.js';");
  refused('src/main.js', "const a = await import('./shell/windows/size.js');");
});

test('the domain and the interface use no node: or Electron', () => {
  refused('src/domain/clips/index.js', "import { join } from 'node:path';");
  refused('src/domain/clips/index.js', "import fs from 'fs';");
  refused('src/domain/clips/index.js', "import { app } from 'electron';");
  refused('src/adapters/media/index.js', "import { app } from 'electron/main';");
  refused('src/ui/preview/app.js', "const e = require('electron');");
  refused('src/adapters/media/index.js', "import chalk from 'chalk';");
  refused('src/adapters/media/index.js', 'const m = await import(name);');
});

test('exported shared state is refused', () => {
  const path = 'src/domain/clips/index.js';
  refused(path, 'export let count = 0;');
  refused(path, 'export var count = 0;');
  refused(path, 'export const store = new Map();');
  refused(path, 'export const a = [1, 2],\n  b = new Set();');
  refused(path, 'let count = 0;\nexport { count };');
  refused(path, 'const store = new Map();\nexport { store as cache };');
  refused(path, 'const store = new Map();\nexport default store;');
  refused(path, 'export default new Map();');
});

test('a long file needs an entry', () => {
  const path = 'src/domain/clips/index.js';
  const text = '// line\n'.repeat(301);
  refused(path, text);
  allowed(path, '// line\n'.repeat(300));
  assert.deepEqual(checkBoundaries({ [path]: text }, { [path]: 'split: by job' }), []);
});

test('what the rules allow passes', () => {
  allowed('src/domain/clips/index.js', "import { a } from '../geometry/index.js';\nimport './list.js';");
  allowed('src/domain/clips/list.js', 'export function f() { let a = new Map(); return a; }\nexport const b = [1];');
  allowed('src/adapters/media/index.js', "import { spawn } from 'node:child_process';\nimport { a } from '../../domain/fit/index.js';");
  allowed('src/shell/bridge/index.js', "import { a } from '../../domain/workspace/index.js';");
  allowed('src/shell/preload.cjs', "const { contextBridge } = require('electron');");
  allowed('src/ui/main/app.js', "import { a } from '../components/index.js';");
  allowed('src/ui/main/app.js', "import { a } from '../../domain/geometry/index.js';");
  allowed('src/main.js', "import { app } from 'electron';\nimport { a } from './adapters/store/index.js';");
});

test('comments, strings and regexes are not code', () => {
  allowed('src/domain/clips/index.js', [
    "// import fs from 'node:fs';",
    "/* export let a; */",
    "const a = \"import x from 'electron'\";",
    "const b = `require('electron') ${a} export let c`;",
    "const c = /'/g.test(a) ? Array.from('ab') : 1 / 2;",
  ].join('\n'));
  refused('src/domain/clips/index.js', "const a = `x${require('electron')}`;");
});
