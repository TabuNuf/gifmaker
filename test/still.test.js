import assert from 'node:assert/strict';
import { test } from 'node:test';
import { StillRun } from '../src/domain/export/index.js';
import { stillName } from '../src/domain/export/names.js';

const recording = { path: '/v/a.mp4', width: 1920, height: 1080, seconds: 60, framesPerSecond: 60, hasSound: true };
const clip = { id: 'clip-1', name: 'Jump', square: { x: 0.5, y: 0, width: 0.5, height: 0.5 }, start: 2, end: 7, targets: [] };

function setUp({ time = 12.345, encode } = {}) {
  const jobs = [];
  const placed = [];
  const states = [];
  const run = new StillRun({
    recording, folder: 'Boss: one', clip, time,
    encoder: { encode: encode ?? (async (job) => { jobs.push(job); return { file: '/cache/a.png', bytes: 900 }; }) },
    output: { place: async (...args) => { placed.push(args); return `/d/${args[2]}`; } },
    onChange: ([row]) => states.push(row.state),
  });
  return { run, jobs, placed, states };
}

test('one frame is made of the square in recording pixels, also outside the clip', async () => {
  const { run, jobs, placed, states } = setUp();
  await run.start();
  assert.deepEqual(jobs, [{ recording, crop: { x: 960, y: 0, width: 960, height: 540 }, start: 12.345, end: 12.345, format: 'png' }]);
  assert.deepEqual(placed, [['/cache/a.png', 'Boss- one', 'Jump-0m12.34s.png']]);
  assert.deepEqual(states, ['working', 'done']);
  const [row] = run.rows();
  assert.deepEqual([row.path, row.bytes, row.time], ['/d/Jump-0m12.34s.png', 900, 12.345]);
});

test('a time past the end is the end', () => {
  assert.equal(setUp({ time: 99 }).run.rows()[0].time, 60);
  assert.equal(setUp({ time: -1 }).run.rows()[0].time, 0);
});

test('a failure keeps its reason, and a cancelled one places nothing', async () => {
  const failing = setUp({ encode: async () => { throw Object.assign(new Error('x'), { key: 'recording.gone' }); } });
  await failing.run.start();
  assert.deepEqual([failing.run.rows()[0].state, failing.run.rows()[0].reason], ['failed', 'recording.gone']);
  const stopped = setUp({ encode: async () => { stopped.run.cancel(); return { file: '/a', bytes: 1 }; } });
  await stopped.run.start();
  assert.deepEqual([stopped.run.rows()[0].state, stopped.placed.length], ['cancelled', 0]);
});

test('the name says the time without a colon', () => {
  assert.equal(stillName('Boss/fight', 0), 'Boss-fight-0m00.00s.png');
  assert.equal(stillName('Jump', 725.999), 'Jump-12m05.99s.png');
});
