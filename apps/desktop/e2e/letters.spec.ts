/**
 * A letter on the back of a photo. Some write three words there and some write to their child for the
 * first time in years: all of it is on the paper, and stays in sight for as long as it takes to read.
 */
import { expect, type Page, test } from '@playwright/test';
import { openStandInBox, seek, settle, visiblePoint } from './helpers.ts';

const LINE =
  'We drove all night to get there, and you slept the whole way with your hand in mine. ';
const NOTES = [
  LINE.trim(),
  `Dear Emma,\n\n${LINE.repeat(4)}\n\nLove,\nMom`,
  Array.from({ length: 16 }, (_, i) => `${i + 1}. a thing I love about you`).join('\n'),
  LINE.repeat(46).trim(),
];

async function write(page: Page, id: string, note: string) {
  const { x, y } = await visiblePoint(page, page.locator(`[data-node-id="${id}"]`));
  await page.mouse.click(x, y);
  await page.locator('.back-input').fill(note);
  await page.keyboard.press('Escape');
  await expect(page.locator('.back-input')).toHaveCount(0);
  await settle(page);
}

for (const look of ['Celebration', 'Family Table', 'Remembrance'])
  test(`a letter on a back is all there, and can be read to its end: ${look}`, async ({ page }) => {
    await openStandInBox(page, 24);
    const ids = await page
      .locator('.print--photo:not(:has(.back-note))')
      .evaluateAll((all) => all.map((e) => (e as HTMLElement).dataset.nodeId as string));
    // Upright photos and wide ones.
    const wide = async (id: string) =>
      page
        .locator(`[data-node-id="${id}"]`)
        .evaluate((e) => (e as HTMLElement).offsetWidth > (e as HTMLElement).offsetHeight);
    const [across, upright]: string[][] = [[], []];
    for (const id of ids) ((await wide(id)) ? across : upright)?.push(id);
    const on = [across?.[0], upright?.[0], across?.[1], across?.[2]] as string[];
    for (const [i, id] of on.entries()) await write(page, id, NOTES[i] as string);
    if (look !== 'Celebration') {
      await page.getByRole('button', { name: 'Settings' }).click();
      await page.getByRole('menuitemradio', { name: look }).click();
    }
    await page.getByRole('button', { name: 'Watch', exact: true }).click();
    const holds = await page.evaluate(() => window.__recherishWatch?.holds ?? []);
    for (const [i, id] of on.entries()) {
      const note = NOTES[i] as string;
      const hold = holds.find((h) => h.nodeId === id);
      if (!hold) throw new Error('A photo with words on its back is in the story.');
      expect(hold.flip).toBe(true);
      // Nobody reads faster than twenty letters a second.
      expect(hold.dur).toBeGreaterThan(note.length / 20 + 3);
      await seek(page, hold.t);
      await settle(page);
      const words = page.locator(`.watch [data-node-id="${id}"] .back-note`);
      await expect(words).toHaveText(note);
      const room = await words.evaluate((e: HTMLElement) => {
        const face = e.closest('.back-face') as HTMLElement;
        return { needs: e.scrollHeight, has: face.clientHeight, size: e.style.fontSize };
      });
      expect(room.needs, `${note.length} letters at ${room.size}`).toBeLessThanOrEqual(room.has);
    }
  });
