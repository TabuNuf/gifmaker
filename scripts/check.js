// Syntax check of every script file: the project's build step.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
let failed = 0;
let checked = 0;

for (const folder of ['src', 'test', 'scripts']) {
  if (!existsSync(join(root, folder))) continue;
  for (const name of readdirSync(join(root, folder), { recursive: true })) {
    if (!/\.(js|cjs|mjs)$/.test(name)) continue;
    const run = spawnSync(process.execPath, ['--check', join(root, folder, name)], { stdio: 'inherit' });
    checked += 1;
    if (run.status !== 0) failed += 1;
  }
}

console.log(`check: ${checked} files, ${failed} with errors`);
process.exitCode = failed ? 1 : 0;
