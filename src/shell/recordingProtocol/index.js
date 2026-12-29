// Serves the open recording and its results to the pages, in ranges so a video can seek.
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';

export const SCHEME = 'recording';
// Told to Electron before it is ready.
export const PRIVILEGES = { scheme: SCHEME, privileges: { standard: true, secure: true, stream: true } };

const RESULT_TYPES = { gif: 'image/gif', mp4: 'video/mp4' };

const refused = (status, headers) => new Response(null, { status, headers });

// First and last byte for a Range header; undefined when it asks for all, null when it cannot be met.
export function readRange(header, size) {
  if (!header) return undefined;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return null;
  const first = match[1] ? Number(match[1]) : Math.max(size - Number(match[2]), 0);
  const last = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return first <= last && first < size ? { first, last } : null;
}

export class RecordingProtocol {
  #fileFor;
  #resultFor;

  // `fileFor(id)` gives the path of the open recording when the id is its own, and null for any other.
  // `resultFor(id)` gives { path, format } of a made file, or null.
  constructor({ fileFor, resultFor }) {
    this.#fileFor = fileFor;
    this.#resultFor = resultFor;
  }

  // Answers recording://open/<id> and recording://result/<id>. The page never names a path.
  async answer(request) {
    const { host, pathname } = new URL(request.url);
    const { path, type } = this.#find(host, decodeURIComponent(pathname.slice(1)));
    const facts = path && await stat(path).catch(() => null);
    if (!facts?.isFile()) return refused(404);
    const range = readRange(request.headers.get('range'), facts.size);
    if (range === null) return refused(416, { 'Content-Range': `bytes */${facts.size}` });
    const { first, last } = range ?? { first: 0, last: facts.size - 1 };
    const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': String(last - first + 1) };
    if (range) headers['Content-Range'] = `bytes ${first}-${last}/${facts.size}`;
    const body = Readable.toWeb(createReadStream(path, { start: first, end: last }));
    return new Response(body, { status: range ? 206 : 200, headers });
  }

  #find(host, id) {
    if (host === 'open') return { path: this.#fileFor(id), type: 'video/mp4' };
    const result = host === 'result' ? this.#resultFor(id) : null;
    return { path: result?.path, type: RESULT_TYPES[result?.format] };
  }
}
