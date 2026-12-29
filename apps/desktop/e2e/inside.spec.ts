/**
 * Photos inside things: in a long story the camera goes into a ball or a drawing, from one photo to the next in there,
 * and out again. From close by each is as large and sharp as any other; in the last view nobody sees that they are there.
 */
import { expect, type Page, test } from '@playwright/test';
import { openStandInBox, sameAgain, sameBox, seek, settle, watchDuration } from './helpers.ts';

/** How wide a photo is on the screen, how many dots its picture has across, and whether its middle is in view. */
const seen = (page: Page, nodeId: string) =>
  page.evaluate((id) => {
    const print = document.querySelector<HTMLElement>(`.watch .print[data-node-id="${id}"]`);
    const at = print?.querySelector('.print-photo')?.getBoundingClientRect();
    const image = print?.querySelector('img');
    if (!at || !print?.checkVisibility({ opacityProperty: true, visibilityProperty: true })) {
      return { wide: 0, dots: 0, middle: false };
    }
    const [x, y] = [at.left + at.width / 2, at.top + at.height / 2];
    return {
      wide: at.width,
      dots: image?.complete ? image.naturalWidth : 0,
      middle: x > innerWidth * 0.2 && x < innerWidth * 0.8 && y > 0 && y < innerHeight,
    };
  }, nodeId);

test('photos inside a ball and a drawing, and none of them to be seen at the end', async ({
  page,
}, info) => {
  test.setTimeout(240_000);
  await sameBox(page);
  await openStandInBox(page, 120, { loves: 'soccer' });
  await page.getByRole('button', { name: 'Look & songs, settings' }).click();
  await page.getByRole('menuitemradio', { name: 'Celebration', exact: true }).click();
  const fifteen = page.getByRole('menuitemradio', { name: 'About 15 minutes', exact: true });
  if (!(await fifteen.count())) {
    await page.getByRole('button', { name: 'Look & songs, settings' }).click();
  }
  await fifteen.click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(page.locator('.watch .show')).toBeVisible();

  const { nests, holds } = await page.evaluate(() => ({
    nests: window.__recherishWatch?.nests ?? [],
    holds: window.__recherishWatch?.holds ?? [],
  }));
  expect(nests.length).toBeGreaterThan(2);
  expect(nests.map((n) => n.name)).toContain('ball');
  const inside: string[] = [];
  for (const nest of nests.slice(0, 2)) {
    expect(nest.holds.length).toBeGreaterThan(2);
    for (const at of nest.holds.slice(0, 2)) {
      const hold = holds.find((h) => at >= h.start - 0.05 && at < h.start + h.dur);
      const id = hold?.nodeId as string;
      expect(id, `a photo at ${at.toFixed(1)} s in the ${nest.name}`).toBeTruthy();
      inside.push(id);
      await seek(page, (hold?.t ?? 0) + 0.01);
      await settle(page);
      const now = await seen(page, id);
      expect(now.middle, nest.name).toBe(true);
      expect(now.wide, nest.name).toBeGreaterThan(300);
      expect(now.dots, nest.name).toBeGreaterThan(600);
    }
    await page.screenshot({ path: info.outputPath(`in-the-${nest.name}.png`) });
  }
  expect(new Set(inside).size).toBe(4);
  // The same moment is always the same picture, in there too.
  const first = nests[0] as (typeof nests)[number];
  await sameAgain(page, (first.holds[1] as number) + 0.6, 1);

  await seek(page, (await watchDuration(page)) - 0.05);
  await settle(page);
  for (const id of inside) expect((await seen(page, id)).wide).toBeLessThan(3);
  await page.screenshot({ path: info.outputPath('at-the-end.png') });
});
