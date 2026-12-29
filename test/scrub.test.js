import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatTime, stepTime } from '../src/ui/main/time.js';

const recording = { framesPerSecond: 60, seconds: 10 };

test('a time reads as minutes, seconds and hundredths', () => {
  assert.deepEqual([0, 5.5, 59.999, 61.23, 600].map(formatTime), ['0:00.00', '0:05.50', '0:59.99', '1:01.23', '10:00.00']);
});

test('a step lands in the middle of a frame', () => {
  assert.equal(stepTime(0, recording, 1), 1.5 / 60);
  assert.equal(stepTime(1.5 / 60, recording, 1), 2.5 / 60);
  assert.equal(stepTime(1.5 / 60, recording, -1), 0.5 / 60);
  assert.equal(stepTime(2, recording, 60), 180.5 / 60);
});

test('steps stop at the first and last frame', () => {
  assert.equal(stepTime(0, recording, -1), 0.5 / 60);
  assert.equal(stepTime(10, recording, 1), 599.5 / 60);
  assert.equal(stepTime(10, recording, -1), 598.5 / 60);
});

test('many steps at a broken frame rate drift nowhere', () => {
  const odd = { framesPerSecond: 30000 / 1001, seconds: 100 };
  let time = 0;
  for (let i = 0; i < 1000; i += 1) time = stepTime(time, odd, 1);
  assert.equal(Math.floor(time * odd.framesPerSecond), 1000);
});
