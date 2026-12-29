import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Results } from '../src/domain/results/index.js';

const recording = { path: '/r/boss.mp4', width: 1920, height: 1080, seconds: 60, framesPerSecond: 60, hasSound: true };
const square = { x: 0, y: 0, width: 1, height: 1 };
const gif = (destination, more = {}) => ({ destination, format: 'gif', sound: false, width: null, quality: null, ...more });
const clip = (id, targets, more = {}) => ({
  id, name: id, square, start: 0, end: 4, loop: { plays: 0, direction: 'forward' }, included: true, targets, ...more,
});

const settle = () => new Promise(setImmediate);

// Every encode waits until the test finishes or fails it; an aborted one rejects as the tools do.
function setUp(t, options = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const calls = [];
  let changes = 0;
  const encoder = {
    encode(job, signal) {
      return new Promise((resolve, reject) => {
        const call = {
          job,
          signal,
          finish: (bytes = 1000) => resolve({ file: `/cache/${calls.indexOf(call)}.${job.format}`, bytes }),
          fail: (error) => reject(error),
        };
        signal.addEventListener('abort', () => reject(Object.assign(new Error(), { name: 'AbortError' })));
        calls.push(call);
      });
    },
  };
  const results = new Results({ encoder, onChange: () => { changes += 1; }, ...options });
  const want = (clips, selected = clips[0]?.id) => results.want({ recording, clips, selected });
  const pass = async (ms = 500) => {
    t.mock.timers.tick(ms);
    await settle();
  };
  // Answers every encode, however many the search makes, until nothing more is asked for.
  const finishAll = async (bytes) => {
    for (let at = 0; at < calls.length; at += 1) {
      calls[at].finish(bytes);
      await settle();
    }
  };
  const state = (of, target = of.targets[0]) => results.of(of, target)?.state ?? null;
  return { results, calls, want, pass, finishAll, state, changes: () => changes };
}

// A chosen quality is one encode, which keeps the tests short.
const one = (destination, more = {}) => gif(destination, { quality: 3, ...more });
const destinationsMade = (calls) => calls.map(({ job }) => `${job.end} ${job.size.width}`);

test('the selected clip goes first, then the Steam store files of the other included clips, one at a time', async (t) => {
  const { calls, want, pass, finishAll, state } = setUp(t);
  const a = clip('a', [one('steam-store'), one('x')], { end: 1 });
  const b = clip('b', [one('anywhere'), one('steam-event')], { end: 2 });
  const c = clip('c', [one('steam-store')], { end: 3 });
  const out = clip('d', [one('steam-store')], { end: 4, included: false });
  want([a, b, c, out], 'b');
  assert.deepEqual([state(b), state(a, a.targets[0]), state(a, a.targets[1]), state(out)], ['waiting', 'waiting', null, null]);
  await pass();
  assert.equal(calls.length, 1);
  await finishAll();
  assert.deepEqual(destinationsMade(calls), ['2 800', '2 800', '1 1170', '3 1170']);
});

test('a selected clip left out of the export is still made', async (t) => {
  const { calls, want, pass } = setUp(t);
  want([clip('a', [one('x')], { included: false })]);
  await pass();
  assert.equal(calls.length, 1);
});

test('work starts half a second after the last change, and a want that changes nothing does not put it off', async (t) => {
  const { calls, want, pass } = setUp(t);
  const a = clip('a', [one('x')]);
  want([a]);
  await pass(400);
  want([{ ...a, end: 3 }]);
  await pass(400);
  want([{ ...a, end: 3, name: 'renamed' }]);
  assert.equal(calls.length, 0);
  await pass(100);
  assert.deepEqual(destinationsMade(calls), ['3 1280']);
});

test('every job runs in the background', async (t) => {
  const { calls, want, pass } = setUp(t);
  want([clip('a', [gif('x'), { destination: 'x', format: 'mp4', sound: true, width: null, quality: null }])]);
  await pass();
  calls[0].finish();
  await settle();
  assert.ok(calls.length > 1 && calls.every(({ job }) => job.background === true));
});

test('a made file has its numbers, its own id and a path', async (t) => {
  const { results, want, pass, finishAll, state, changes } = setUp(t);
  const a = clip('a', [one('x'), one('anywhere')]);
  want([a]);
  assert.deepEqual(results.of(a, a.targets[0]), { id: null, state: 'waiting', bytes: null, limit: 15_000_000, step: null, reason: null });
  assert.equal(changes(), 0);
  await pass();
  assert.equal(state(a), 'working');
  await finishAll(2000);
  const made = results.of(a, a.targets[0]);
  assert.deepEqual(made, { id: 'r1', state: 'done', bytes: 2000, limit: 15_000_000, step: 3, reason: null });
  assert.ok(Object.isFrozen(made));
  assert.equal(results.of(a, a.targets[1]).id, 'r2');
  assert.deepEqual(results.file('r1'), { path: '/cache/0.gif', format: 'gif' });
  assert.deepEqual([results.file('r9'), results.file(null), results.file(undefined)], [null, null, null]);
  assert.equal(changes(), 4);
});

test('a quality by hand over the limit has a file; an Automatic one that does not fit has none', async (t) => {
  const { results, want, pass, finishAll } = setUp(t);
  const a = clip('a', [one('x'), gif('anywhere')]);
  want([a]);
  await pass();
  await finishAll(30_000_000);
  assert.deepEqual(results.of(a, a.targets[0]), { id: 'r1', state: 'doesNotFit', bytes: 30_000_000, limit: 15_000_000, step: 3, reason: null });
  assert.deepEqual(results.of(a, a.targets[1]), { id: null, state: 'doesNotFit', bytes: 30_000_000, limit: 10_000_000, step: null, reason: null });
  assert.ok(results.file('r1'));
});

test('the key is what the file is made from, and never the name', async (t) => {
  const { results, calls, want, pass, finishAll, state } = setUp(t);
  const a = clip('a', [one('steam-store')]);
  want([a, clip('b', [one('steam-store')], { name: 'other' })]);
  await pass();
  await finishAll();
  assert.equal(calls.length, 1);
  assert.equal(results.of(a, a.targets[0]).id, 'r1');
  const target = a.targets[0];
  const changed = [
    { square: { ...square, x: 0.1 } }, { start: 1 }, { end: 5 }, { loop: { plays: 1, direction: 'forward' } },
    { loop: { plays: 0, direction: 'bounce' } },
  ];
  for (const each of changed) assert.equal(state({ ...a, ...each }), null, JSON.stringify(each));
  for (const each of [{ destination: 'x' }, { format: 'mp4' }, { width: 524 }, { sound: true }, { quality: 4 }]) {
    assert.equal(state(a, { ...target, ...each }), null, JSON.stringify(each));
  }
  results.want({ recording: { ...recording, path: '/r/moved.mp4' }, clips: [a], selected: 'a' });
  assert.equal(state(a), 'waiting');
});

test('the running file is stopped only when it is no longer wanted', async (t) => {
  const { calls, want, pass, state } = setUp(t);
  const a = clip('a', [one('x')], { end: 1 });
  const b = clip('b', [one('steam-store')], { end: 2 });
  want([a, b]);
  await pass();
  want([{ ...a, name: 'new' }, b]);
  want([a, { ...b, end: 3 }]);
  assert.equal(calls[0].signal.aborted, false);
  want([{ ...a, end: 1.5 }, b]);
  assert.equal(calls[0].signal.aborted, true);
  assert.equal(state(a), null);
  await settle();
  assert.equal(calls.length, 1);
  await pass();
  assert.deepEqual(destinationsMade(calls), ['1 1280', '1.5 1280']);
});

test('the next file waits for the delay even when the running one ends first', async (t) => {
  const { calls, want, pass } = setUp(t);
  const a = clip('a', [one('x')], { end: 1 });
  want([a]);
  await pass();
  want([a, clip('b', [one('steam-store')], { end: 2 })]);
  calls[0].finish();
  await settle();
  assert.equal(calls.length, 1);
  await pass();
  assert.equal(calls.length, 2);
});

test('a file that was stopped and is wanted again at once is made', async (t) => {
  const { calls, want, pass, finishAll, state } = setUp(t);
  const a = clip('a', [one('x')]);
  want([a]);
  await pass();
  want([{ ...a, end: 3 }]);
  want([a]);
  await pass();
  assert.equal(calls.length, 2);
  await finishAll();
  assert.equal(state(a), 'done');
});

test('going back is instant: a settled file is kept when no longer wanted', async (t) => {
  const { results, calls, want, pass, finishAll, state } = setUp(t);
  const a = clip('a', [one('x')]);
  want([a]);
  await pass();
  await finishAll();
  want([{ ...a, end: 3 }]);
  assert.equal(state(a), 'done');
  want([a]);
  assert.equal(results.of(a, a.targets[0]).id, 'r1');
  await pass();
  assert.equal(calls.length, 1);
});

test('the newest 200 settled files are kept', async (t) => {
  const { want, pass, finishAll, state, calls } = setUp(t);
  const at = (n) => clip('a', [one('x')], { start: n / 100 });
  for (let n = 0; n <= 200; n += 1) {
    want([at(n)]);
    await pass();
    calls.at(-1).finish();
    await settle();
  }
  await finishAll();
  assert.deepEqual([state(at(0)), state(at(1)), state(at(200))], [null, 'done', 'done']);
});

test('a clip too long to play back and forth is never made', async (t) => {
  const { calls, want, pass, state } = setUp(t);
  const long = clip('a', [one('x')], { end: 16, loop: { plays: 0, direction: 'bounce' } });
  want([long]);
  await pass();
  assert.deepEqual([calls.length, state(long)], [0, null]);
});

test('a failed file gives its reason, the next goes on, and it is tried again only when changed or released', async (t) => {
  const { results, calls, want, pass, state } = setUp(t);
  const a = clip('a', [one('x'), one('anywhere')]);
  want([a]);
  await pass();
  calls[0].fail(Object.assign(new Error(), { key: 'encoder.failed' }));
  await settle();
  assert.deepEqual(results.of(a, a.targets[0]), { id: null, state: 'failed', bytes: null, limit: 15_000_000, step: null, reason: 'encoder.failed' });
  assert.equal(calls.length, 2);
  calls[1].fail(new Error('odd'));
  await settle();
  assert.equal(results.of(a, a.targets[1]).reason, 'export.failed');
  want([{ ...a, name: 'new' }]);
  await pass();
  assert.equal(calls.length, 2);
  results.release();
  await settle();
  assert.deepEqual([calls.length, state(a)], [3, 'working']);
});

test('hold stops the work until release, also through changes', async (t) => {
  const { results, calls, want, pass, state } = setUp(t);
  const a = clip('a', [one('x')]);
  want([a]);
  await pass();
  results.hold();
  assert.deepEqual([calls[0].signal.aborted, state(a)], [true, 'waiting']);
  await settle();
  const b = { ...a, end: 3 };
  want([b]);
  await pass();
  assert.equal(calls.length, 1);
  results.release();
  await settle();
  assert.deepEqual([calls.length, state(b)], [2, 'working']);
});

test('release waits out the delay of a change made while held', async (t) => {
  const { results, calls, want, pass } = setUp(t);
  results.hold();
  want([clip('a', [one('x')])]);
  results.release();
  await settle();
  assert.equal(calls.length, 0);
  await pass();
  assert.equal(calls.length, 1);
});

test('clear forgets everything and stops the work, and ids are not used again', async (t) => {
  const { results, calls, want, pass, finishAll, state } = setUp(t);
  const a = clip('a', [one('x')]);
  want([a]);
  await pass();
  await finishAll();
  const b = { ...a, end: 3 };
  want([b]);
  await pass();
  results.clear();
  assert.equal(calls[1].signal.aborted, true);
  assert.deepEqual([state(a), state(b), results.file('r1')], [null, null, null]);
  await pass();
  want([a]);
  await pass();
  calls[2].finish();
  await settle();
  assert.equal(results.of(a, a.targets[0]).id, 'r2');
});

test('a listener that throws stops nothing and no rejection escapes', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let made = 0;
  const results = new Results({
    encoder: { encode: async () => ({ file: `/cache/${(made += 1)}`, bytes: 1 }) },
    onChange: () => { throw new Error('window gone'); },
  });
  const a = clip('a', [one('x'), one('anywhere')]);
  results.want({ recording, clips: [a], selected: 'a' });
  t.mock.timers.tick(500);
  await settle();
  assert.equal(made, 2);
  assert.equal(results.of(a, a.targets[1]).state, 'done');
});

test('a cover of the wrong shape is not made, and the next file still is', async (t) => {
  const { calls, want, pass, finishAll, results } = setUp(t);
  const a = clip('a', [one('itch-cover'), one('anywhere')]);
  want([a]);
  await pass();
  await finishAll();
  assert.equal(calls.length, 1);
  assert.deepEqual([results.of(a, a.targets[0]).state, results.of(a, a.targets[0]).reason], ['failed', 'wrongShape']);
  assert.equal(results.of(a, a.targets[1]).state, 'done');
});
