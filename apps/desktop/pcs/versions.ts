/** Two versions of the app, one newer than the other (`two-versions.sh`), and how Windows puts one over the other. */
import { readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { name, own, ownLocal, powershell, usual } from '../store/real.ts';

type Which = 'older' | 'newer';
const lying = (which: Which, file: string) => resolve('two-versions', which, file);
/** Its number, as "About" says it. */
export const numberOf = (which: Which) => readFileSync(lying(which, 'version.txt'), 'utf8').trim();
export const setupFile = (which: Which) => lying(which, 'setup.exe');
/**
 * The Store's package. `waits`: as it is, and Windows 11 puts a newer one there only once the app is closed. `ends`: as
 * Windows understands it that doesn't know of this, from before 24H2.
 */
export const packageOf = (which: Which, kind: 'waits' | 'ends') =>
  lying(which, kind === 'waits' ? 'package.msix' : 'package-plain.msix');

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
  powershell('-Command', `Get-AppxPackage ${name} | Remove-AppxPackage`);
  for (const folder of [usual, own, ownLocal]) rmSync(folder, { recursive: true, force: true });
}
