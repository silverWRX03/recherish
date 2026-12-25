/** Two versions of the app, one newer than the other (`two-versions.sh`), and how Windows puts one over the other. */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { release } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fromSetup, name, own, ownLocal, powershell, usual } from '../store/real.ts';

type Which = 'older' | 'newer';
const lying = (which: Which, file: string) => resolve('two-versions', which, file);
/** Its number, as "About" says it. */
export const numberOf = (which: Which) => readFileSync(lying(which, 'version.txt'), 'utf8').trim();
const WAITS = { windowsHide: true, timeout: 180_000 };
export const setupFile = (which: Which) => lying(which, 'setup.exe');
/** Puts the setup file's app there without a word. */
export const setUp = (which: Which) => void execFileSync(setupFile(which), ['/S'], WAITS);
/**
 * The Store's package. `waits`: as it is, and Windows 11 puts a newer one there only once the app is closed. `ends`: as
 * Windows understands it that doesn't know of this, from before 24H2.
 */
export const packageOf = (which: Which, kind: 'waits' | 'ends') =>
  lying(which, kind === 'waits' ? 'package.msix' : 'package-plain.msix');
/** Whether this Windows can wait. One from before 24H2 passes over that line, so there the real package ends the app. */
export const canWait = Number(release().split('.')[2]) >= 26100;
export const ends = canWait ? 'ends' : 'waits';

/** Has Windows install a package. Nothing when it did, or why it didn't. */
export function install(file: string, how = ''): string {
  const no = '$_.Exception.Message';
  const did = `try { Add-AppxPackage '${file}' ${how} -ErrorAction Stop } catch { ${no} }`;
  const [why = ''] = powershell('-Command', did).split(/\s+NOTE:/);
  console.log(`installing ${how || 'as it is'}: ${why || 'done'}`);
  return why;
}

/** The version of the package that opens the next time. */
export const installed = () =>
  powershell('-Command', `(Get-AppxPackage ${name}).Version`).replace(/\.0$/, '');

/** As on a PC that never had it. */
export function never(): void {
  const takeOff = join(fromSetup, '..', 'uninstall.exe');
  // It goes on from a copy of itself, so nobody could wait for it.
  if (existsSync(takeOff)) execFileSync(takeOff, ['/S', `_?=${dirname(fromSetup)}`], WAITS);
  powershell('-Command', `Get-AppxPackage ${name} | Remove-AppxPackage`);
  for (const folder of [usual, own, ownLocal]) rmSync(folder, { recursive: true, force: true });
}
