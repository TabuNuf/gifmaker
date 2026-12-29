import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../src/ui/${path}`, import.meta.url), 'utf8');
const exported = [...read('components/index.js').matchAll(/export \{ (\w+) \} from '\.\/(\w+)\.js'/g)];

test('the gallery shows every control', () => {
  assert.ok(exported.length >= 7);
  const gallery = read('gallery/gallery.js');
  const specimens = gallery.slice(gallery.indexOf('const specimens'), gallery.indexOf('for (const theme'));
  for (const [, name] of exported) {
    assert.match(specimens, new RegExp(`^  ${name}: \\(\\) =>`, 'm'), `${name} has no row in the gallery`);
    assert.match(specimens, new RegExp(`\\b${name}\\(\\{`), `${name} is not shown`);
  }
});

test('a control is one small thing that holds no other', () => {
  for (const [, name, file] of exported) {
    const text = read(`components/${file}.js`);
    assert.doesNotMatch(text, /^import /m, `${name} holds another`);
    assert.ok(text.split('\n').length <= 60, `${name} has grown past 60 lines`);
  }
});
