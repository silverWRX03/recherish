/**
 * Every screen in the windows that small screens leave, and those where Windows shows everything larger. The app itself
 * on such screens: `pcs/screens.spec.ts`, before a release.
 */
import { expect, test } from '@playwright/test';
import { onMadeUpPC } from './pc.ts';
import { walk } from './walk.ts';

/** What is left for the page beside the window's title and the taskbar. */
for (const [screen, width, height] of [
  ['1366 by 768', 1366, 688],
  ['1366 by 768 at 150%', 911, 432],
  ['1920 by 1080 at 200%', 960, 460],
] as const) {
  test(`everything can be read and reached on ${screen}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await onMadeUpPC(page, { photos: 24 });
    await page.goto('/');
    let n = 0;
    const see = (name: string) =>
      page.screenshot({ path: info.outputPath(`${++n} ${name}.png`), animations: 'disabled' });
    expect(await walk(page, 'Emma', see)).toEqual([]);
  });
}
