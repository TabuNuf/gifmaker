// Adapter: reads recordings and makes GIF, MP4 and PNG files with ffmpeg and gifski.
import { createHash, randomUUID } from 'node:crypto';
import { access, constants, mkdir, readdir, rename, rm, stat, utimes } from 'node:fs/promises';
import { delimiter, join } from 'node:path';
import { gifCommands, mp4Steps, pngCommand } from './commands.js';
import { factsFrom, probeArgs } from './probe.js';
import { atLowPriority, readOutput, runChain } from './processes.js';

export const TOOL_NAMES = Object.freeze(['ffmpeg', 'ffprobe', 'gifski']);
// An app started from Finder does not get the shell's PATH, so Homebrew's folders are always looked in.
const HOMEBREW = ['/opt/homebrew/bin', '/usr/local/bin'];
const CACHE_LIMIT = 2_000_000_000;

// { ffmpeg, ffprobe, gifski }, each a path or null when it is not installed.
export async function findTools(searchPath = '', folders = HOMEBREW) {
  const places = [...folders, ...searchPath.split(delimiter).filter(Boolean)];
  const find = async (name) => {
    for (const place of places) {
      const path = join(place, name);
      if (await access(path, constants.X_OK).then(() => true, () => false)) return path;
    }
    return null;
  };
  return Object.fromEntries(await Promise.all(TOOL_NAMES.map(async (name) => [name, await find(name)])));
}

export class MediaTools {
  #tools;
  #folder;
  #startProcess;
  #setPriority;
  #cacheLimit;

  constructor({ tools, cacheFolder, startProcess, setPriority, cacheLimit = CACHE_LIMIT }) {
    this.#tools = tools;
    this.#folder = join(cacheFolder, 'results');
    this.#startProcess = startProcess;
    this.#setPriority = setPriority;
    this.#cacheLimit = cacheLimit;
  }

  missingTools() {
    return TOOL_NAMES.filter((name) => !this.#tools[name]);
  }

  async probe(path) {
    this.#require('ffprobe');
    // A recording that is gone is told apart from one that cannot be read.
    await stat(path).catch((cause) => {
      if (cause.code !== 'ENOENT' && cause.code !== 'ENOTDIR') return;
      throw Object.assign(new Error('recording.missing', { cause }), { key: 'recording.missing' });
    });
    let text;
    try {
      text = await readOutput(this.#startProcess, this.#tools.ffprobe, probeArgs(path));
    } catch (cause) {
      throw Object.assign(new Error('recording.unreadable', { cause }), { key: 'recording.unreadable' });
    }
    return factsFrom(path, text);
  }

  // The same job on an unchanged recording gives the file made before.
  async encode(job, signal) {
    signal?.throwIfAborted();
    const file = join(this.#folder, `${await this.#key(job)}.${job.format}`);
    const made = await stat(file).catch(() => null);
    if (made) {
      // Used again, so it is the last to go when the folder is full.
      const now = new Date();
      await utimes(file, now, now).catch(() => {});
      return { file, bytes: made.size };
    }
    await mkdir(this.#folder, { recursive: true });
    const working = `working-${randomUUID()}`;
    const part = join(this.#folder, `${working}.${job.format}`);
    try {
      await this.#make(job, part, join(this.#folder, working), signal);
      const { size } = await stat(part);
      await rename(part, file);
      await this.#prune(file);
      return { file, bytes: size };
    } finally {
      await this.#clean(working);
    }
  }

  async clearCache() {
    await rm(this.#folder, { recursive: true, force: true });
  }

  async #make(job, part, passLog, signal) {
    this.#require('ffmpeg');
    const start = job.background ? atLowPriority(this.#startProcess, this.#setPriority) : this.#startProcess;
    if (job.format === 'gif') {
      this.#require('gifski');
      return runChain(start, gifCommands(job, this.#tools, part), signal);
    }
    if (job.format === 'png') return runChain(start, [pngCommand(job, this.#tools, part)], signal);
    for (const step of mp4Steps(job, this.#tools, part, passLog)) {
      await runChain(start, [step], signal);
    }
    return undefined;
  }

  // The oldest results go when together they pass the limit; the one just made stays.
  async #prune(newest) {
    const names = await readdir(this.#folder).catch(() => []);
    const found = await Promise.all(names.filter((name) => !name.startsWith('working-')).map(async (name) => {
      const path = join(this.#folder, name);
      const facts = await stat(path).catch(() => null);
      return facts && { path, size: facts.size, time: path === newest ? Infinity : facts.mtimeMs };
    }));
    let total = 0;
    for (const { path, size, time } of found.filter(Boolean).sort((a, b) => b.time - a.time)) {
      total += size;
      if (total > this.#cacheLimit && time !== Infinity) await rm(path, { force: true }).catch(() => {});
    }
  }

  // Unfinished files and the two-pass log all start with the job's working name.
  async #clean(working) {
    const names = await readdir(this.#folder).catch(() => []);
    await Promise.all(names.filter((name) => name.startsWith(working))
      .map((name) => rm(join(this.#folder, name), { force: true })));
  }

  async #key({ recording, crop, start, end, format, size, settings, sound, loop }) {
    const { size: bytes, mtimeMs } = await stat(recording.path).catch((cause) => {
      throw Object.assign(new Error('recording.gone', { cause }), { key: 'recording.gone' });
    });
    const facts = [recording.path, bytes, mtimeMs, crop, start, end, format, size, settings, sound, loop];
    return createHash('sha256').update(JSON.stringify(facts)).digest('hex').slice(0, 32);
  }

  #require(name) {
    if (!this.#tools[name]) throw Object.assign(new Error('tool.missing'), { key: 'tool.missing', tool: name });
  }
}
