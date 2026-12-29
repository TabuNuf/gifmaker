import test from 'node:test';
import assert from 'node:assert/strict';
import { createRecording } from '../src/domain/recording/index.js';

const facts = {
  path: '/r/a.mp4', width: 1920, height: 1080, seconds: 12.5, framesPerSecond: 59.94, hasSound: false,
};

test('a recording holds its facts and cannot change', () => {
  const recording = createRecording({ ...facts, extra: 1 });
  assert.deepEqual(recording, facts);
  assert.ok(Object.isFrozen(recording));
});

test('a wrong fact is refused with its key', () => {
  const wrong = {
    path: '', width: 0, height: 10.5, seconds: -1, framesPerSecond: NaN, hasSound: 1,
  };
  for (const [name, value] of Object.entries(wrong)) {
    assert.throws(() => createRecording({ ...facts, [name]: value }), { message: `recording.${name}` });
  }
  assert.throws(() => createRecording(), { message: 'recording.path' });
});
