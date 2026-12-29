import test from 'node:test';
import assert from 'node:assert/strict';
import { QUALITY_STEPS } from '../src/domain/clips/index.js';
import { FitSearch, ladder } from '../src/domain/fit/index.js';

const recording = { path: '/r/boss.mp4', width: 1920, height: 1080, seconds: 60, framesPerSecond: 120, hasSound: true };
const clip = { square: { x: 0, y: 0, width: 1, height: 1 }, start: 0, end: 4, loop: { plays: 0, direction: 'forward' } };
const gif = { destination: 'anywhere', format: 'gif', sound: false };
const mp4 = { destination: 'anywhere', format: 'mp4', sound: true };
const GOAL = 9_500_000;

// Sizes come from `bytesFor(job, call)`; every job is kept.
function fake(bytesFor) {
  const jobs = [];
  const encoder = {
    async encode(job) {
      jobs.push(job);
      return { file: `file-${jobs.length}`, bytes: bytesFor(job, jobs.length) };
    },
  };
  return { jobs, search: new FitSearch({ encoder }) };
}

const stepOf = ({ settings, size }, full = 800) =>
  ladder.findIndex((step) => step.framesPerSecond === settings.framesPerSecond && step.quality === settings.quality
    && 2 * Math.floor((full * step.widthPercent) / 200) === size.width);

test('the ladder is the design table', () => {
  assert.equal(ladder.map((step) => `${step.framesPerSecond}/${step.quality}/${step.widthPercent}`).join(' '),
    '25/95/100 25/90/100 25/80/100 25/70/100 20/70/100 20/60/100 15/60/100 15/60/85 15/60/70 15/50/70 15/40/70 15/40/50');
});

test('the best fitting GIF step is found for each of the 12 positions in at most 4 encodes', async () => {
  for (let best = 0; best < ladder.length; best += 1) {
    const { jobs, search } = fake((job) => (stepOf(job) >= best ? GOAL - stepOf(job) : GOAL + 1));
    const result = await search.run({ recording, clip, target: gif });
    assert.ok(jobs.length <= 4, `step ${best}: ${jobs.length}`);
    assert.equal(result.fits, true);
    assert.equal(result.bytes, GOAL - best);
    assert.equal(result.step, best + 1);
    assert.deepEqual(result.settings, { framesPerSecond: ladder[best].framesPerSecond, quality: ladder[best].quality });
    assert.ok(result.file);
  }
});

test('a quality by hand is one encode at its step, and fits up to the whole limit', async () => {
  assert.equal(ladder.length, QUALITY_STEPS);
  const limit = 10_000_000;
  for (const quality of [1, 3, 8, 12]) {
    const { jobs, search } = fake(() => limit);
    const result = await search.run({ recording, clip, target: { ...gif, quality } });
    assert.equal(jobs.length, 1);
    assert.equal(stepOf(jobs[0]), quality - 1);
    assert.deepEqual([result.fits, result.step, result.bytes, result.file], [true, quality, limit, 'file-1']);
  }
  const over = fake(() => limit + 1);
  assert.deepEqual(await over.search.run({ recording, clip, target: { ...gif, quality: 3 } }),
    { fits: false, file: 'file-1', bytes: limit + 1, limit, step: 3 });
});

test('a frame limit still blocks a quality by hand', async () => {
  const { jobs, search } = fake(() => 1);
  const result = await search.run({ recording, clip: { ...clip, end: 20 }, target: { destination: 'x', format: 'gif', quality: 1 } });
  assert.deepEqual(result, { fits: false, bytes: null, limit: 15_000_000, step: 1 });
  assert.equal(jobs.length, 0);
});

test('a GIF job carries the crop, times and size', async () => {
  const { jobs, search } = fake(() => 1);
  await search.run({ recording, clip, target: gif });
  assert.deepEqual(jobs[0], {
    recording,
    crop: { x: 0, y: 0, width: 1920, height: 1080 },
    start: 0,
    end: 4,
    format: 'gif',
    loop: { plays: 0, direction: 'forward' },
    size: { width: 800, height: 450 },
    settings: { framesPerSecond: 20, quality: 60 },
    sound: false,
  });
});

test('a chosen width is the full size of every step', async () => {
  const { jobs, search } = fake(() => 1);
  await search.run({ recording, clip, target: { ...gif, width: 524 } });
  assert.equal(jobs[0].size.width, 524);
  const narrow = fake(() => 20_000_000);
  await narrow.search.run({ recording, clip, target: { ...gif, width: 524 } });
  assert.equal(narrow.jobs.at(-1).size.width, 262);
  const video = fake(() => GOAL);
  await video.search.run({ recording, clip, target: { ...mp4, width: 524 } });
  assert.equal(video.jobs[0].size.width, 524);
});

test('no fitting GIF step gives the smallest size reached', async () => {
  const { jobs, search } = fake((job) => 20_000_000 - stepOf(job));
  const result = await search.run({ recording, clip, target: gif });
  assert.deepEqual(result, { fits: false, bytes: 20_000_000 - 11, limit: 10_000_000 });
  assert.ok(jobs.length <= 4);
});

test('steps over a frame limit are not encoded', async () => {
  const x = { destination: 'x', format: 'gif' };
  // 20 s is 500 frames at 25, 400 at 20 and 300 at 15.
  const some = fake(() => 1);
  const result = await some.search.run({ recording, clip: { ...clip, end: 20 }, target: x });
  assert.ok(result.fits);
  assert.ok(some.jobs.every((job) => job.settings.framesPerSecond === 15));
  const none = fake(() => 1);
  assert.deepEqual(await none.search.run({ recording, clip: { ...clip, end: 40 }, target: x }),
    { fits: false, bytes: null, limit: 15_000_000 });
  assert.equal(none.jobs.length, 0);
});

test('an MP4 that fits takes one encode, at no more than 60 frames per second', async () => {
  const { jobs, search } = fake(() => GOAL);
  const result = await search.run({ recording, clip, target: mp4 });
  assert.equal(jobs.length, 1);
  assert.deepEqual(result.settings, { mode: 'quality', framesPerSecond: 60 });
  assert.equal(jobs[0].sound, true);
});

test('a too large MP4 is made again at the bitrate that fits, sound counted', async () => {
  const { jobs, search } = fake((job, call) => (call === 1 ? 30_000_000 : GOAL));
  const result = await search.run({ recording, clip, target: mp4 });
  assert.equal(jobs.length, 2);
  assert.deepEqual(result.settings, { mode: 'size', videoBitrate: (GOAL * 8) / 4 - 128_000, framesPerSecond: 60 });
  const silent = fake((job, call) => (call === 1 ? 30_000_000 : GOAL));
  await silent.search.run({ recording: { ...recording, hasSound: false }, clip, target: mp4 });
  assert.equal(silent.jobs[1].settings.videoBitrate, (GOAL * 8) / 4);
  assert.equal(silent.jobs[1].sound, false);
});

test('a missed second MP4 encode gets one lower, and no more than 3 are made', async () => {
  const { jobs, search } = fake((job, call) => [30_000_000, 10_500_000, GOAL][call - 1]);
  assert.equal((await search.run({ recording, clip, target: mp4 })).fits, true);
  assert.equal(jobs.length, 3);
  assert.ok(jobs[2].settings.videoBitrate < jobs[1].settings.videoBitrate * (GOAL / 10_500_000));

  const never = fake(() => 30_000_000);
  assert.deepEqual(await never.search.run({ recording, clip, target: mp4 }),
    { fits: false, bytes: 30_000_000, limit: 10_000_000 });
  assert.equal(never.jobs.length, 3);
});

test('under 500 kbit per second the MP4 does not fit', async () => {
  // 9.5 MB over 130 s leaves about 456 kbit per second.
  const { jobs, search } = fake(() => 30_000_000);
  const long = { ...recording, seconds: 200 };
  const result = await search.run({ recording: long, clip: { ...clip, end: 130 }, target: mp4 });
  assert.equal(result.fits, false);
  assert.equal(jobs.length, 1);
});

test('back and forth counts both ways against limits and bitrate, and cuts the clip once', async () => {
  const bounce = { ...clip, end: 10, loop: { plays: 3, direction: 'bounce' } };
  const x = fake(() => 1);
  await x.search.run({ recording, clip: bounce, target: { destination: 'x', format: 'gif' } });
  assert.ok(x.jobs.every((job) => job.settings.framesPerSecond === 15));
  assert.deepEqual([x.jobs[0].start, x.jobs[0].end, x.jobs[0].loop], [0, 10, bounce.loop]);
  const video = fake((job, call) => (call === 1 ? 30_000_000 : GOAL));
  await video.search.run({ recording, clip: bounce, target: mp4 });
  assert.equal(video.jobs[0].sound, false);
  assert.equal(video.jobs[1].settings.videoBitrate, (GOAL * 8) / 20);
});

test('an abort stops the search', async () => {
  const controller = new AbortController();
  const { jobs, search } = fake(() => {
    controller.abort();
    return 30_000_000;
  });
  await assert.rejects(search.run({ recording, clip, target: gif, signal: controller.signal }), { name: 'AbortError' });
  assert.equal(jobs.length, 1);
  await assert.rejects(search.run({ recording, clip, target: mp4, signal: controller.signal }), { name: 'AbortError' });
  assert.equal(jobs.length, 1);
});

test('a cover from a square of the wrong shape is not made', async () => {
  const cover = { destination: 'itch-cover', format: 'gif', sound: false };
  const wrong = fake(() => 1);
  assert.deepEqual(await wrong.search.run({ recording, clip, target: cover }),
    { fits: false, bytes: null, limit: 3_000_000, reason: 'wrongShape' });
  assert.deepEqual(wrong.jobs, []);
  const right = fake(() => 1);
  const square = { x: 0, y: 0, width: 1360 / 1920, height: 1 };
  assert.equal((await right.search.run({ recording, clip: { ...clip, square }, target: cover })).fits, true);
  assert.deepEqual(right.jobs[0].size, { width: 630, height: 500 });
});
