// Builds dist/GifMaker.app from Electron and the code: `npm run app`. Built beside, and moved in place when whole.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const { productName, version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const electron = join(root, 'node_modules/electron/dist/Electron.app');
const dist = join(root, 'dist');
const building = join(dist, `${productName}-building.app`);
const finished = join(dist, `${productName}.app`);
const run = (tool, ...args) => execFileSync(tool, args, { stdio: 'pipe' });

if (!existsSync(electron)) throw new Error('Electron is not installed. Run: npm install');
mkdirSync(dist, { recursive: true });
rmSync(building, { recursive: true, force: true });
// ditto keeps the links inside the frameworks.
run('ditto', electron, building);

const contents = join(building, 'Contents');
const code = join(contents, 'Resources/app');
mkdirSync(code);
cpSync(join(root, 'src'), join(code, 'src'), { recursive: true });
cpSync(join(root, 'package.json'), join(code, 'package.json'));
cpSync(join(root, 'scripts/GifMaker.icns'), join(contents, 'Resources/GifMaker.icns'));
renameSync(join(contents, 'MacOS/Electron'), join(contents, 'MacOS', productName));

const facts = {
  CFBundleName: productName,
  CFBundleDisplayName: productName,
  CFBundleExecutable: productName,
  CFBundleIdentifier: 'local.gifmaker',
  CFBundleIconFile: 'GifMaker.icns',
  CFBundleShortVersionString: version,
  CFBundleVersion: version,
};
for (const [key, value] of Object.entries(facts)) run('plutil', '-replace', key, '-string', value, join(contents, 'Info.plist'));
run('codesign', '--force', '--deep', '--sign', '-', building);
run('codesign', '--verify', '--deep', '--strict', building);

rmSync(finished, { recursive: true, force: true });
renameSync(building, finished);
console.log(`Built ${finished}`);
