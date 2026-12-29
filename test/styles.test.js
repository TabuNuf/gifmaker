import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const ui = fileURLToPath(new URL('../src/ui', import.meta.url));
const read = (name) => readFileSync(`${ui}/${name}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const files = readdirSync(ui, { recursive: true }).filter((name) => /\.(css|js|html)$/.test(name));
const sheets = files.filter((name) => name.endsWith('.css') && name !== 'styles/tokens.css');
const tokens = read('styles/tokens.css');

const LITERAL = /#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(|:[^;{}]*(?<![-\w])(white|black|red|green|blue|yellow|orange|grey|gray|silver)(?![-\w])/i;
const declared = [...tokens.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => ({ name, value }));
const palette = new Map(declared.filter(({ value }) => value.startsWith('#')).map(({ name, value }) => [name, value]));
const roles = new Map(declared.filter(({ name }) => name.startsWith('--color-')).map(({ name, value }) => [name, value]));

test('no literal colour outside the token file', () => {
  for (const name of files.filter((each) => each !== 'styles/tokens.css' && !each.endsWith('words.js'))) {
    const found = read(name).match(LITERAL);
    assert.equal(found, null, `${name}: ${found?.[0]}`);
  }
});

test('other sheets use roles, and every role they name exists', () => {
  assert.ok(sheets.length > 0);
  for (const name of sheets) {
    for (const [, token] of read(name).matchAll(/var\((--[\w-]+)/g)) {
      assert.ok(!palette.has(token), `${name} uses the palette colour ${token}`);
      const own = read(name).includes(`${token}:`);
      assert.ok(own || declared.some((each) => each.name === token), `${name}: ${token} is not defined`);
    }
  }
});

test('the palette is defined once and roles only point at it', () => {
  const names = declared.filter(({ value }) => value.startsWith('#')).map(({ name }) => name);
  assert.equal(names.length, new Set(names).size);
  for (const [name, value] of roles) assert.match(value, /^(var\(--[\w-]+\)|light-dark\(var\(--[\w-]+\), var\(--[\w-]+\)\))$/, name);
});

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

test('text is at least 4.5 to 1 on its background in both themes', () => {
  const colour = (role, theme) => {
    const uses = [...roles.get(`--color-${role}`).matchAll(/var\((--[\w-]+)\)/g)];
    return palette.get((uses[theme] ?? uses[0])[1]);
  };
  const grounds = ['page', 'panel', 'raised', 'selected'];
  const pairs = ['text', 'text-dim', 'warning', 'failure', 'done', 'accent']
    .flatMap((front) => grounds.map((back) => [front, back]));
  for (const [front, back] of [...pairs, ['on-accent', 'accent']]) {
    for (const theme of [0, 1]) {
      const [high, low] = [colour(front, theme), colour(back, theme)].map(luminance).sort((a, b) => b - a);
      const ratio = (high + 0.05) / (low + 0.05);
      assert.ok(ratio >= 4.5, `${front} on ${back}, theme ${theme}: ${ratio.toFixed(2)}`);
    }
  }
});
