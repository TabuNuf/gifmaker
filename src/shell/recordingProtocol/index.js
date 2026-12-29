// Serves the open recording to the pages, in ranges so the video can seek.
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';

export const SCHEME = 'recording';
// Told to Electron before it is ready.
export const PRIVILEGES = { scheme: SCHEME, privileges: { standard: true, secure: true, stream: true } };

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

  // `fileFor(id)` gives the path of the open recording when the id is its own, and null for any other.
  constructor({ fileFor }) {
    this.#fileFor = fileFor;
  }

  // Answers recording://open/<id>. The page never names a path.
  async answer(request) {
    const { host, pathname } = new URL(request.url);
    const path = host === 'open' ? this.#fileFor(decodeURIComponent(pathname.slice(1))) : null;
    const facts = path && await stat(path).catch(() => null);
    if (!facts?.isFile()) return refused(404);
    const range = readRange(request.headers.get('range'), facts.size);
    if (range === null) return refused(416, { 'Content-Range': `bytes */${facts.size}` });
    const { first, last } = range ?? { first: 0, last: facts.size - 1 };
    const headers = { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': String(last - first + 1) };
    if (range) headers['Content-Range'] = `bytes ${first}-${last}/${facts.size}`;
    const body = Readable.toWeb(createReadStream(path, { start: first, end: last }));
    return new Response(body, { status: range ? 206 : 200, headers });
  }
}
