import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { chmod, mkdir, readdir, stat, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { test } from 'node:test';
import { findTools, MediaTools } from '../src/adapters/media/index.js';
import { factsFrom } from '../src/adapters/media/probe.js';
import { scratchFolder } from './support/scratch.js';

const tools = { ffmpeg: '/t/ffmpeg', ffprobe: '/t/ffprobe', gifski: '/t/gifski' };

// A process that ends as `behave` says: a code, or 'hang' until it is killed.
function fakeProcesses(behave = () => 0) {
  const calls = [];
  const startProcess = (tool, args, options) => {
    const child = Object.assign(new EventEmitter(), {
      stdin: options.stdio[0] === 'pipe' ? new PassThrough() : null,
      stdout: options.stdio[1] === 'pipe' ? new PassThrough() : null,
      stderr: new PassThrough(),
      killed: false,
      kill() { if (!child.killed) { child.killed = true; child.emit('close', null); } },
    });
    calls.push({ tool, args, options, child });
    setImmediate(async () => {
      const answer = await behave(tool, args);
      if (answer !== 'hang' && !child.killed) child.emit('close', answer);
    });
    return child;
  };
  return { calls, startProcess };
}

async function setUp(t, behave) {
  const folder = await scratchFolder(t);
  const path = join(folder, 'a; rm -rf x.mp4');
  await writeFile(path, 'video');
  const fake = fakeProcesses(behave);
  const media = new MediaTools({ tools, cacheFolder: folder, startProcess: fake.startProcess });
  const job = {
    recording: { path }, crop: { x: 10, y: 20, width: 640, height: 360 }, start: 1, end: 3, format: 'gif',
    size: { width: 320, height: 180 }, settings: { framesPerSecond: 25, quality: 90 }, sound: false,
  };
  return { ...fake, folder, media, job, left: () => readdir(join(folder, 'results')) };
}

const writesLast = (tool, args) => writeFile(args[args.indexOf('--output') + 1], 'gif!').then(() => 0);
const gifOnly = (tool, args) => (tool.endsWith('gifski') ? writesLast(tool, args) : 0);
const mp4Only = async (tool, args) => { if (args.at(-1) !== '-') await writeFile(args.at(-1), 'mp4'); return 0; };

test('a job in the background lowers its processes, a failure ignored, and is the same file', async (t) => {
  const folder = await scratchFolder(t);
  const path = join(folder, 'a.mp4');
  await writeFile(path, 'video');
  const fake = fakeProcesses(gifOnly);
  const lowered = [];
  let pid = 100;
  const media = new MediaTools({
    tools,
    cacheFolder: folder,
    startProcess: (...args) => Object.assign(fake.startProcess(...args), { pid: (pid += 1) }),
    setPriority: (id, priority) => { lowered.push([id, priority]); throw new Error('not allowed'); },
  });
  const job = {
    recording: { path }, crop: { x: 0, y: 0, width: 64, height: 64 }, start: 0, end: 1, format: 'gif',
    size: { width: 64, height: 64 }, settings: { framesPerSecond: 25, quality: 90 }, sound: false,
  };
  const made = await media.encode({ ...job, background: true });
  assert.deepEqual(lowered.map(([id]) => id), [101, 102]);
  assert.ok(lowered.every(([, priority]) => priority > 0));
  assert.deepEqual(await media.encode(job), made);
  await media.encode({ ...job, end: 2 });
  assert.equal(lowered.length, 2);
});

test('the oldest results above the limit go, a reused one counts as new and the newest stays', async (t) => {
  const { folder, job, startProcess } = await setUp(t, gifOnly);
  const media = new MediaTools({ tools, cacheFolder: folder, startProcess, cacheLimit: 10 });
  const age = (file, seconds) => utimes(file, seconds, seconds);
  const there = (made) => stat(made.file).then(() => true, () => false);
  // Every file is 4 bytes, so two are inside the limit.
  const first = await media.encode(job);
  await age(first.file, 1000);
  const second = await media.encode({ ...job, end: 2.1 });
  await age(second.file, 2000);
  await media.encode(job);
  const third = await media.encode({ ...job, end: 2.2 });
  assert.deepEqual(await Promise.all([first, second, third].map(there)), [true, false, true]);
  const tiny = new MediaTools({ tools, cacheFolder: folder, startProcess, cacheLimit: 1 });
  const last = await tiny.encode({ ...job, end: 2.3 });
  assert.deepEqual(await Promise.all([first, third, last].map(there)), [false, false, true]);
});

test('a GIF goes from ffmpeg into gifski, as arguments and not through a shell', async (t) => {
  const { media, job, calls, left } = await setUp(t, gifOnly);
  const { bytes } = await media.encode(job);
  assert.equal(bytes, 4);
  assert.deepEqual(calls.map((c) => c.tool), ['/t/ffmpeg', '/t/gifski']);
  assert.ok(calls[0].args.includes(job.recording.path));
  assert.ok(calls.every((c) => !c.options.shell));
  assert.ok(calls[0].args.includes('crop=640:360:10:20,fps=25,scale=320:180:flags=lanczos,setsar=1'));
  assert.equal((await left()).length, 1);
});

test('the same job is made once, and a changed one again', async (t) => {
  const { media, job, calls } = await setUp(t, gifOnly);
  const first = await media.encode(job);
  assert.deepEqual(await media.encode(job), first);
  assert.equal(calls.length, 2);
  await media.encode({ ...job, end: 2.5 });
  assert.equal(calls.length, 4);
});

test('the loop sets gifski\'s repeat, turns the picture around, and is part of the cache key', async (t) => {
  const { media, job, calls } = await setUp(t, gifOnly);
  for (const plays of [0, 1, 3]) await media.encode({ ...job, loop: { plays, direction: 'forward' } });
  await media.encode({ ...job, loop: { plays: 3, direction: 'bounce' } });
  const gifski = calls.filter((call) => call.tool.endsWith('gifski')).map((call) => call.args);
  assert.deepEqual(gifski.map((args) => args.find((each) => each.startsWith('--repeat'))),
    ['--repeat=0', '--repeat=-1', '--repeat=2', '--repeat=2']);
  const filters = calls.filter((call) => call.tool.endsWith('ffmpeg')).map(({ args }) => args[args.indexOf('-vf') + 1]);
  assert.deepEqual(filters.map((filter) => filter.includes('reverse')), [false, false, false, true]);
});

test('an MP4 played back and forth is turned in every pass and has no sound', async (t) => {
  const { media, job, calls } = await setUp(t, mp4Only);
  const bounce = { ...job, format: 'mp4', sound: true, loop: { plays: 0, direction: 'bounce' } };
  await media.encode({ ...bounce, settings: { mode: 'quality', framesPerSecond: 60 } });
  await media.encode({ ...bounce, settings: { mode: 'size', videoBitrate: 1e6, framesPerSecond: 60 } });
  assert.equal(calls.length, 3);
  for (const { args } of calls) {
    assert.ok(args[args.indexOf('-vf') + 1].includes('reverse'));
    assert.ok(args.includes('-an') && !args.includes('0:a:0'));
  }
});

test('a failing tool stops the other one and leaves no file', async (t) => {
  const { media, job, calls, left } = await setUp(t, (tool) => (tool.endsWith('gifski') ? 1 : 'hang'));
  await assert.rejects(media.encode(job), { key: 'encoder.failed' });
  assert.ok(calls[0].child.killed);
  assert.deepEqual(await left(), []);
});

test('cancel stops the tools and leaves no file', async (t) => {
  const { media, job, calls, left } = await setUp(t, () => 'hang');
  const control = new AbortController();
  const encoding = media.encode(job, control.signal);
  while (calls.length < 2) await new Promise(setImmediate);
  control.abort();
  await assert.rejects(encoding, { name: 'AbortError' });
  assert.ok(calls.every((c) => c.child.killed));
  assert.deepEqual(await left(), []);
});

test('a missing tool is named', async (t) => {
  const folder = await scratchFolder(t);
  await writeFile(join(folder, 'a.mp4'), 'video');
  const media = new MediaTools({ tools: { ...tools, gifski: null }, cacheFolder: folder, startProcess: null });
  assert.deepEqual(media.missingTools(), ['gifski']);
  await assert.rejects(media.encode({ recording: { path: join(folder, 'a.mp4') }, format: 'gif' }), { key: 'tool.missing', tool: 'gifski' });
});

test('a recording that has gone is told apart from a failed encode', async (t) => {
  const { media, job } = await setUp(t);
  await assert.rejects(media.encode({ ...job, recording: { path: '/nowhere.mp4' } }), { key: 'recording.gone' });
});

test('tools are found in the first folder that has them', async (t) => {
  const folder = await scratchFolder(t);
  const [one, two] = [join(folder, 'one'), join(folder, 'two')];
  await mkdir(one);
  await mkdir(two);
  for (const file of [join(two, 'ffmpeg'), join(two, 'gifski'), join(one, 'gifski')]) {
    await writeFile(file, '');
    await chmod(file, 0o755);
  }
  assert.deepEqual(await findTools(two, [one]), { ffmpeg: join(two, 'ffmpeg'), ffprobe: null, gifski: join(one, 'gifski') });
});

test('facts are read from the picture, turned when the video is', () => {
  const video = { codec_type: 'video', width: 1920, height: 1080, avg_frame_rate: '60000/1001', duration: '12.5' };
  const facts = factsFrom('/a.mp4', JSON.stringify({ streams: [video, { codec_type: 'audio' }] }));
  assert.deepEqual({ ...facts, framesPerSecond: Math.round(facts.framesPerSecond * 100) },
    { path: '/a.mp4', width: 1920, height: 1080, seconds: 12.5, framesPerSecond: 5994, hasSound: true });
  const turned = factsFrom('/a.mp4', JSON.stringify({ streams: [{ ...video, side_data_list: [{ rotation: -90 }] }] }));
  assert.deepEqual([turned.width, turned.height, turned.hasSound], [1080, 1920, false]);
  assert.throws(() => factsFrom('/a.mp4', '{"streams":[{"codec_type":"audio"}]}'), { key: 'recording.noVideo' });
  assert.throws(() => factsFrom('/a.mp4', 'no'), { key: 'recording.unreadable' });
});

test('the frame rate is the grid the frames stand on, when that is a believable one', () => {
  const rate = (r_frame_rate, avg_frame_rate) => factsFrom('/a.mp4', JSON.stringify({
    streams: [{ codec_type: 'video', width: 2, height: 2, duration: '1', r_frame_rate, avg_frame_rate }],
  })).framesPerSecond;
  assert.equal(rate('60/1', '995625/70438'), 60);
  assert.equal(rate('120/1', '30/1'), 120);
  assert.equal(rate('1/1', '30/1'), 1);
  assert.equal(rate('90000/1', '30/1'), 30);
  assert.equal(rate('1/2', '30/1'), 30);
  assert.equal(rate('90000/1', '0/0'), 90000);
  assert.equal(rate('0/0', '25/1'), 25);
});

test('an MP4 is made once by quality, or in two passes by size', async (t) => {
  const { media, job, calls, left } = await setUp(t, mp4Only);
  const mp4 = { ...job, format: 'mp4', sound: true };
  await media.encode({ ...mp4, settings: { mode: 'quality', framesPerSecond: 60 } });
  assert.equal(calls.length, 1);
  assert.ok(calls[0].args.includes('0:a:0'));
  await media.encode({ ...mp4, sound: false, settings: { mode: 'size', videoBitrate: 1e6, framesPerSecond: 60 } });
  assert.deepEqual(calls.slice(1).map((c) => c.args[c.args.indexOf('-pass') + 1]), ['1', '2']);
  assert.ok(calls.slice(1).every((c) => !c.args.includes('0:a:0') && c.args.includes('-an')));
  assert.equal((await left()).length, 2);
});

test('a recording that is not there is told apart from one that cannot be read', async (t) => {
  const folder = await scratchFolder(t);
  const media = new MediaTools({ tools, cacheFolder: folder, startProcess: () => { throw new Error('not started'); } });
  await assert.rejects(media.probe(join(folder, 'gone.mp4')), { key: 'recording.missing' });
});
