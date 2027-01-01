/**
 * A letter on the back of a photo. Some write three words there and some write to their child for the
 * first time in years: all of it is on the paper, and stays in sight for as long as it takes to read.
 */
import { expect, type Locator, type Page, test } from '@playwright/test';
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

/** Where the first and the last letter of each line stand that somebody wrote, and how far the line could reach. */
const lines = (words: Locator) =>
  words.evaluate((e) => {
    const all = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const paper = e.getBoundingClientRect();
    const out: { first: number; last: number; before: number; from: number; to: number }[] = [];
    for (let node = all.nextNode(); node; node = all.nextNode()) {
      const text = node.textContent ?? '';
      const at = (i: number) => {
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const box = range.getBoundingClientRect();
        return (box.left + box.right) / 2;
      };
      for (const { index, 0: line } of text.matchAll(/[^\n]+/g)) {
        const end = index + line.length - 1;
        out.push({
          first: at(index),
          last: at(end),
          before: at(end - 1),
          from: paper.left,
          to: paper.right,
        });
      }
    }
    return out;
  });

for (const [language, note, name] of [
  ['Hebrew', 'נסענו כל הלילה.', 'אמא'],
  ['Arabic', 'سافرنا طوال الليل.', 'أمي'],
] as const)
  test(`${language} begins on the right, and its full stop stands on the left`, async ({
    page,
  }) => {
    await openStandInBox(page, 24);
    const print = page.locator('.print--photo:not(:has(.back-note))').first();
    const id = (await print.getAttribute('data-node-id')) as string;
    const { x, y } = await visiblePoint(page, page.locator(`[data-node-id="${id}"]`));
    await page.mouse.click(x, y);
    // A line of English among it begins on the left, as it always does.
    const words = page.locator('.back-input');
    await words.fill(`${note}\nWe drove all night.`);
    await page.getByLabel('Who wrote this?').fill(name);
    // So it is while it is written, too.
    expect(await words.evaluate((e) => getComputedStyle(e).direction)).toBe('rtl');
    const sign = page.getByLabel('Who wrote this?');
    expect(await sign.evaluate((e) => getComputedStyle(e).direction)).toBe('rtl');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(words).toHaveCount(0);
    await settle(page);

    await page.getByRole('button', { name: 'Watch', exact: true }).click();
    const holds = await page.evaluate(() => window.__recherishWatch?.holds ?? []);
    await seek(page, holds.find((h) => h.nodeId === id)?.t ?? 0);
    await settle(page);
    const [theirs, english] = await lines(page.locator(`.watch [data-node-id="${id}"] .back-note`));
    const [signed] = await lines(page.locator(`.watch [data-node-id="${id}"] .back-author`));
    if (!theirs || !english || !signed) throw new Error('All of it is on the paper.');
    const middle = (theirs.from + theirs.to) / 2;
    // The full stop is the last thing on the line, to the left of every letter.
    expect(theirs.last).toBeLessThan(theirs.before);
    expect(theirs.last).toBeLessThan(theirs.first);
    expect(theirs.to - theirs.first).toBeLessThan((theirs.to - theirs.from) * 0.2);
    expect(english.last).toBeGreaterThan(english.before);
    expect(english.first - english.from).toBeLessThan((english.to - english.from) * 0.2);
    // A name stands under the end of the lines.
    expect(signed.first).toBeLessThan(middle);
  });
