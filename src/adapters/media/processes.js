// Runs the tools as processes with a list of arguments, never through a shell.
import { constants } from 'node:os';
const KEPT_ERROR = 4000;

// The same starting function, with every process moved behind what Tabu is doing.
export function atLowPriority(startProcess, setPriority) {
  return (...start) => {
    const child = startProcess(...start);
    try {
      // Without an id the call would lower this app itself.
      if (child.pid) setPriority(child.pid, constants.priority.PRIORITY_LOW);
    } catch {
      // It then runs as any other.
    }
    return child;
  };
}

function watch(child) {
  let detail = '';
  child.stderr?.on('data', (chunk) => { detail = (detail + chunk).slice(-KEPT_ERROR); });
  return new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(detail || `exit ${code}`))));
  });
}

function failed(cause) {
  return Object.assign(new Error('encoder.failed', { cause }), { key: 'encoder.failed' });
}

// Starts each command with its output going into the next. Resolves when all end well; when one
// fails or the signal aborts, the others are stopped and waited for first, so no file is still open.
export async function runChain(startProcess, commands, signal) {
  signal?.throwIfAborted();
  const children = commands.map(({ tool, args }, i) => startProcess(tool, args, {
    stdio: [i === 0 ? 'ignore' : 'pipe', i === commands.length - 1 ? 'ignore' : 'pipe', 'pipe'],
  }));
  const stop = () => children.forEach((child) => child.kill('SIGKILL'));
  children.slice(1).forEach((child, i) => {
    // A reader that ended early breaks the pipe; its own exit code tells the story.
    child.stdin.on('error', () => {});
    children[i].stdout.pipe(child.stdin);
  });
  signal?.addEventListener('abort', stop, { once: true });
  const ends = children.map(watch);
  try {
    await Promise.all(ends);
  } catch (error) {
    stop();
    await Promise.allSettled(ends);
    signal?.throwIfAborted();
    throw failed(error);
  } finally {
    signal?.removeEventListener('abort', stop);
  }
  signal?.throwIfAborted();
}

export async function readOutput(startProcess, tool, args) {
  const child = startProcess(tool, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  const chunks = [];
  child.stdout.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
  await watch(child);
  return Buffer.concat(chunks).toString('utf8');
}
