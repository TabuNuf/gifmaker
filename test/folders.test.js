import test from 'node:test';
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import { chooseFolders } from '../src/shell/folders/index.js';

const defaults = { data: '/real/data', cache: '/real/cache', downloads: '/real/Downloads' };

test('without GIFMAKER_HOME the system folders are used', () => {
  assert.deepEqual(chooseFolders({}, defaults), defaults);
  assert.deepEqual(chooseFolders({ GIFMAKER_HOME: '' }, defaults), defaults);
});

test('GIFMAKER_HOME replaces all three folders', () => {
  assert.deepEqual(chooseFolders({ GIFMAKER_HOME: '/tmp/home' }, defaults), {
    data: join('/tmp/home', 'data'),
    cache: join('/tmp/home', 'cache'),
    downloads: join('/tmp/home', 'Downloads'),
  });
});

test('a relative GIFMAKER_HOME becomes absolute', () => {
  assert.equal(chooseFolders({ GIFMAKER_HOME: 'h' }, defaults).data, resolve('h', 'data'));
});
