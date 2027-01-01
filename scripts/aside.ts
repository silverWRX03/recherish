/**
 * Runs Playwright where nobody sees it: `node scripts/aside.ts test …`. Each Edge without a window still leaves six of
 * the 10,000 places to draw in that Windows gives Explorer, and never hands them back. After some 1,600 of them, a night
 * of testing, the wallpaper and the icons are gone and no folder opens (1 January 2027). On a desktop of its own it
 * leaves nothing there, and no window can flash. On GitHub's machines nobody sits, so it just runs.
 */
import { spawnSync } from 'node:child_process';

const how = ['node_modules/@playwright/test/cli.js', ...process.argv.slice(2)];
const aside = process.platform === 'win32' && !process.env.CI;
const done = aside
  ? spawnSync(
      'powershell',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'scripts/aside.ps1'],
      {
        env: { ...process.env, RECHERISH_ASIDE: [process.execPath, ...how].map(quoted).join(' ') },
        stdio: 'inherit',
        windowsHide: true,
      },
    )
  : spawnSync(process.execPath, how, { stdio: 'inherit' });
if (done.error) throw done.error;
process.exitCode = done.status ?? 1;

/** As Windows takes a command line apart again. */
function quoted(one: string): string {
  return `"${one.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1')}"`;
}
