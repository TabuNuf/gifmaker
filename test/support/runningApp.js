// Starts the real app on a scratch home and drives its page over Chrome's debugging protocol.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const electron = createRequire(import.meta.url)('electron');
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

async function until(what, ask, ms = 15000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const answer = await ask();
    if (answer) return answer;
    await wait(50);
  }
  throw new Error(`waited too long for ${what}`);
}

class Page {
  #socket;
  #next = 0;
  #waiting = new Map();
  problems = [];

  constructor(socket) {
    this.#socket = socket;
    socket.addEventListener('message', ({ data }) => {
      const { id, method, params, result, error } = JSON.parse(data);
      if (method === 'Runtime.exceptionThrown') this.problems.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
      if (method === 'Log.entryAdded' && params.entry.level === 'error') this.problems.push(`${params.entry.text} ${params.entry.url ?? ''}`);
      const pending = this.#waiting.get(id);
      this.#waiting.delete(id);
      if (error) pending?.reject(new Error(error.message));
      else pending?.resolve(result);
    });
  }

  call(method, params = {}) {
    this.#next += 1;
    const id = this.#next;
    this.#socket.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => { this.#waiting.set(id, { resolve, reject }); });
  }

  async run(expression) {
    const { result, exceptionDetails } = await this.call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  }

  until(expression, ms) {
    return until(expression, () => this.run(expression).catch(() => false), ms);
  }

  async drop(path, x = 400, y = 300) {
    const data = { items: [], files: [path], dragOperationsMask: 1 };
    for (const type of ['dragEnter', 'dragOver', 'drop']) await this.call('Input.dispatchDragEvent', { type, x, y, data });
  }

  // Mouse from the first point through the others, let go at the last.
  drag(...points) {
    return this.dragWith({}, ...points);
  }

  // `button` is 'left' or 'right'; `modifiers` is 4 for Cmd.
  async dragWith({ button = 'left', modifiers = 0 }, ...points) {
    const held = button === 'right' ? 2 : 1;
    const send = (type, [x, y]) => this.call('Input.dispatchMouseEvent', { type, x, y, button, modifiers, buttons: type === 'mouseReleased' ? 0 : held, clickCount: 1 });
    await send('mousePressed', points[0]);
    for (const point of points.slice(1)) await send('mouseMoved', point);
    await send('mouseReleased', points.at(-1));
  }

  async key(key, { code = key, modifiers = 0, text } = {}) {
    const windowsVirtualKeyCode = { Enter: 13, Escape: 27, ArrowLeft: 37, ArrowRight: 39, ' ': 32 }[key] ?? key.toUpperCase().charCodeAt(0);
    await this.call('Input.dispatchKeyEvent', { type: 'keyDown', key, code, modifiers, windowsVirtualKeyCode, text: text ?? (key === 'Enter' ? '\r' : undefined) });
    await this.call('Input.dispatchKeyEvent', { type: 'keyUp', key, code, modifiers, windowsVirtualKeyCode });
  }

  // As the red button does it: the page is gone before it can answer.
  closeWindow() {
    this.call('Runtime.evaluate', { expression: 'window.close()' }).catch(() => {});
  }

  // As Quit in the menu does it.
  quit() {
    this.call('Browser.close').catch(() => {});
  }

  type(text) {
    return this.call('Input.insertText', { text });
  }

  async size(width, height) {
    await this.call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  }

  async picture() {
    const { data } = await this.call('Page.captureScreenshot', { format: 'png' });
    return Buffer.from(data, 'base64');
  }
}

// Windows behind others would otherwise stop drawing, and the preview with them.
const DRAWING = ['--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'];

export async function startApp(home, { port = 9300 + Math.floor(Math.random() * 600), env = {} } = {}) {
  const child = spawn(electron, [root, `--remote-debugging-port=${port}`, ...DRAWING], {
    env: { ...process.env, ...env, GIFMAKER_HOME: home }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => { log += chunk; });
  const ended = new Promise((resolve) => { child.on('exit', resolve); });
  // Fails when the app is still there after a quit it was asked for.
  const closed = (ms = 10000) => {
    let timer;
    const late = new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error(`the app did not close\n${log}`)), ms);
    });
    return Promise.race([ended, late]).finally(() => clearTimeout(timer));
  };
  const stop = async () => { child.kill(); await Promise.race([ended, wait(3000).then(() => child.kill('SIGKILL'))]); };
  // Each window is a page of its own, found by its address.
  const pageAt = async (address) => {
    const target = await until(`the page at ${address}`, async () => {
      const list = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).catch(() => []);
      return list.find((each) => each.type === 'page' && each.url.startsWith('file:') && each.url.includes(address));
    });
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
    const page = new Page(socket);
    await page.call('Runtime.enable');
    await page.call('Log.enable');
    await page.call('Page.enable');
    return page;
  };
  try {
    const page = await pageAt('/ui/main/');
    return { page, pageAt, stop, closed, log: () => log };
  } catch (error) {
    await stop();
    throw new Error(`${error.message}\n${log}`);
  }
}
