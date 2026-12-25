/**
 * Puts the built app into the kind of package the Microsoft Store takes (docs/phases/phase-release.md, step 1):
 * `node scripts/package.ts <folder of the built app> <where to put it>`. It needs `npm run build:app` before, and
 * Microsoft's own tools from the Windows SDK. It isn't signed: the Store does that, and a test for itself.
 *
 * `apps/desktop/store/identity.json` says whose it is. Until the owner has an account there, those are made-up
 * names; afterwards they have to be the Store's, letter by letter.
 */
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const store = join(root, 'apps/desktop/store');
const [built = '', into = ''] = process.argv.slice(2).map((path) => resolve(path));
if (!built || !into) throw new Error('say where the built app is, and where to put the package');

/** The newest tools there are. */
function tool(name: string): string {
  const kits = 'C:/Program Files (x86)/Windows Kits/10/bin';
  const found = readdirSync(kits)
    .filter((v) => existsSync(join(kits, v, 'x64', name)))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
    .at(-1);
  if (!found) throw new Error(`${name} is missing: it comes with the Windows SDK`);
  return join(kits, found, 'x64', name);
}
const run = (program: string, ...how: string[]) =>
  execFileSync(program, how, { windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] });

const version = /^version = "(.+)"$/m.exec(readFileSync(join(root, 'Cargo.toml'), 'utf8'))?.[1];
if (!version) throw new Error('Cargo.toml says no version');

const work = mkdtempSync(join(tmpdir(), 'recherish-package-'));
try {
  const inside = join(work, 'inside');
  mkdirSync(inside);
  for (const name of ['recherish.exe', 'ffmpeg', 'songs', 'LICENSE.txt', 'licenses.txt'])
    cpSync(join(built, name), join(inside, name), { recursive: true });

  // The box of photos, in each size Windows asks for. "Unplated": on the taskbar without a square behind it.
  const pictures = join(inside, 'pictures');
  const sizes = [16, 24, 32, 44, 48, 50, 88, 100, 150, 256, 300];
  const icon = join(root, 'apps/desktop/src-tauri/icons/icon.svg');
  const tauri = join(root, 'node_modules/@tauri-apps/cli/tauri.js');
  run(process.execPath, tauri, 'icon', icon, '-o', pictures, '-p', sizes.join(','));
  const drawn = (size: number) => join(pictures, `${size}x${size}.png`);
  const as: [number, string][] = [
    [50, 'StoreLogo.scale-100'],
    [100, 'StoreLogo.scale-200'],
    [150, 'Square150x150Logo.scale-100'],
    [300, 'Square150x150Logo.scale-200'],
    [44, 'Square44x44Logo.scale-100'],
    [88, 'Square44x44Logo.scale-200'],
    ...[16, 24, 32, 48, 256].flatMap((n): [number, string][] =>
      ['', '_altform-unplated', '_altform-lightunplated'].map((form) => [
        n,
        `Square44x44Logo.targetsize-${n}${form}`,
      ]),
    ),
  ];
  for (const [size, name] of as) cpSync(drawn(size), join(pictures, `${name}.png`));
  for (const size of sizes) rmSync(drawn(size));

  const said: Record<string, string> = {
    ...JSON.parse(readFileSync(join(store, 'identity.json'), 'utf8')),
    // The fourth number is the Store's own.
    version: `${version}.0`,
  };
  const manifest = readFileSync(join(store, 'AppxManifest.xml'), 'utf8').replace(
    /\{(\w+)\}/g,
    (_, what: string) => {
      const words = said[what];
      if (!words) throw new Error(`nothing says the ${what}`);
      return words.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
    },
  );
  writeFileSync(join(inside, 'AppxManifest.xml'), manifest);

  // Windows finds the right size through a list of them.
  const config = join(work, 'priconfig.xml');
  run(tool('makepri.exe'), 'createconfig', '/cf', config, '/dq', 'en-US', '/o');
  const list = join(inside, 'resources.pri');
  run(tool('makepri.exe'), 'new', '/pr', inside, '/cf', config, '/of', list, '/o');

  mkdirSync(into, { recursive: true });
  const name = `Recherish_${version}_x64.msix`;
  run(tool('makeappx.exe'), 'pack', '/d', inside, '/p', join(work, name), '/o');
  rmSync(join(into, name), { force: true });
  cpSync(join(work, name), join(into, name));
  console.log(join(into, name));
} finally {
  rmSync(work, { recursive: true, force: true });
}
