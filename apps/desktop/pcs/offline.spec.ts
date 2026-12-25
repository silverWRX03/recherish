/** An evening without internet: neither the app nor its Edge gets out of the PC. */
import { expect, type Page, test } from '@playwright/test';
import { close, fromStore, open, powershell, runsFrom } from '../store/real.ts';
import { evening } from './evening.ts';
import { install, never, packageOf } from './versions.ts';

test.skip(!process.env.CI, 'it would install and take off Recherish on this PC');

/** Whether the app's page could reach something out there, if our own rules let it try. */
async function getsOut(page: Page): Promise<boolean> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Page.setBypassCSP', { enabled: true });
  await page.reload();
  const out = await page.evaluate(() =>
    fetch('https://example.com/', { mode: 'no-cors' }).then(
      () => true,
      () => false,
    ),
  );
  await cdp.send('Page.setBypassCSP', { enabled: false });
  await page.reload();
  return out;
}

/** How long it takes until the boxes are there, in seconds. */
async function opens(): Promise<number> {
  const began = performance.now();
  const page = await open(fromStore);
  await expect(page.getByRole('button', { name: 'New box' })).toBeVisible();
  const sec = (performance.now() - began) / 1000;
  await close();
  return Math.round(sec * 10) / 10;
}

/** The very first time, and three times more. */
async function times(): Promise<number[]> {
  never();
  expect(install(packageOf('older', 'waits'))).toBe('');
  return [await opens(), await opens(), await opens(), await opens()];
}

test('everything works, and it opens as fast as ever', async () => {
  const online = await times();
  let page = await open(fromStore);
  expect(await getsOut(page), 'before').toBe(true);
  const edge = `(Get-Process msedgewebview2).Path | Select-Object -Unique`;
  const programs = [runsFrom(), ...powershell('-Command', edge).split(/\r?\n/)];
  await close();
  powershell('-Command', 'Set-NetFirewallProfile -All -Enabled True -DefaultOutboundAction Allow');
  for (const program of programs) {
    console.log(`kept in: ${program}`);
    const rule = `-DisplayName 'no internet' -Direction Outbound -Action Block`;
    powershell('-Command', `New-NetFirewallRule ${rule} -Program '${program}'`);
  }

  const offline = await times();
  console.log(`seconds until the boxes are there: ${online.join(', ')} online`);
  console.log(`                                   ${offline.join(', ')} offline`);
  page = await open(fromStore);
  expect(await getsOut(page), 'afterwards').toBe(false);
  await close();
  for (const [n, sec] of offline.entries()) expect(sec).toBeLessThan((online[n] ?? 0) + 3);
  await evening(fromStore, 'Emma');
});
