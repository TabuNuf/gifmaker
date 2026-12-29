// Adapter: reads recordings and makes GIF and MP4 files with ffmpeg and gifski.
import { createHash, randomUUID } from 'node:crypto';
import { access, constants, mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import { delimiter, join } from 'node:path';
import { gifCommands, mp4Steps } from './commands.js';
import { factsFrom, probeArgs } from './probe.js';
import { readOutput, runChain } from './processes.js';

export const TOOL_NAMES = Object.freeze(['ffmpeg', 'ffprobe', 'gifski']);
// An app started from Finder does not get the shell's PATH, so Homebrew's folders are always looked in.
const HOMEBREW = ['/opt/homebrew/bin', '/usr/local/bin'];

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

  constructor({ tools, cacheFolder, startProcess }) {
    this.#tools = tools;
    this.#folder = join(cacheFolder, 'results');
    this.#startProcess = startProcess;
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
    if (made) return { file, bytes: made.size };
    await mkdir(this.#folder, { recursive: true });
    const working = `working-${randomUUID()}`;
    const part = join(this.#folder, `${working}.${job.format}`);
    try {
      await this.#make(job, part, join(this.#folder, working), signal);
      const { size } = await stat(part);
      await rename(part, file);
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
    if (job.format === 'gif') {
      this.#require('gifski');
      return runChain(this.#startProcess, gifCommands(job, this.#tools, part), signal);
    }
    for (const step of mp4Steps(job, this.#tools, part, passLog)) {
      await runChain(this.#startProcess, [step], signal);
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
