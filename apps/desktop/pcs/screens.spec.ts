/**
 * The app on small screens, and where Windows shows everything larger: the window is on the screen with all of it, and on
 * every page each button can be reached and no word is cut off.
 */
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { walk } from '../e2e/walk.ts';
import { emptyBox } from '../e2e-app/app.ts';
import { addPhotos, close, fromStore, letUsIn, open, powershell } from '../store/real.ts';
import { install, never, packageOf } from './versions.ts';

test.skip(!process.env.CI, 'it would install and take off Recherish on this PC');

const windows = (...how: (string | number)[]) =>
  powershell('-File', join(import.meta.dirname, 'screen.ps1'), ...how.map(String));

test.beforeAll(async () => {
  never();
  expect(install(packageOf('older', 'waits'))).toBe('');
});

/** `edge`: Windows doesn't offer so much on GitHub's screen. Then Edge is told, and the window's own title stays small. */
for (const { width, height, percent, edge } of [
  { width: 1366, height: 768, percent: 100 },
  { width: 1366, height: 768, percent: 125 },
  { width: 1920, height: 1080, percent: 150 },
  { width: 1920, height: 1080, percent: 175 },
  { width: 1920, height: 1080, percent: 200, edge: true },
  { width: 800, height: 600, percent: 100 },
  { width: 640, height: 480, percent: 100 },
]) {
  const larger = `${percent}%${edge ? ', as far as Edge does it' : ''}`;
  test(`${width} by ${height} at ${larger}`, async () => {
    const info = test.info();
    letUsIn(edge ? `--force-device-scale-factor=${percent / 100}` : '');
    console.log(windows('-Width', width, '-Height', height, '-Percent', edge ? 100 : percent));
    const page = await open(fromStore);
    if (!(await page.getByRole('button', { name: /For Emma/ }).count())) {
      await emptyBox(page, 'Emma');
      await addPhotos(page, 'Emma', 12);
      await page.getByRole('button', { name: 'Boxes' }).click();
    }
    const at = await page.evaluate(() => ({
      larger: devicePixelRatio,
      page: [screenX, screenY, innerWidth, innerHeight],
      free: [screen.availWidth, screen.availHeight],
    }));
    console.log(JSON.stringify(at));
    windows('-Picture', info.outputPath('the whole screen.png'));
    expect.soft(at.larger).toBeCloseTo(percent / 100, 2);
    let n = 0;
    const amiss = await walk(page, 'For Emma', (name) =>
      page.screenshot({ path: info.outputPath(`${++n} ${name}.png`), animations: 'disabled' }),
    );
    await close();
    expect(amiss).toEqual([]);
  });
}
