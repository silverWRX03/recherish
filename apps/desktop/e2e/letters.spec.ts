/**
 * A letter on the back of a photo. Some write three words there and some write to their child for the
 * first time in years: all of it is told, in letters that can be read, and for as long as that takes.
 */
import { expect, type Locator, type Page, test } from '@playwright/test';
import { openStandInBox, seek, settle, visiblePoint } from './helpers.ts';

const LINE =
  'We drove all night to get there, and you slept the whole way with your hand in mine. ';
const NOTES = [
  LINE.trim(),
  `Dear Emma,\n\n${LINE.repeat(4)}\n\nLove,\nMom`,
  Array.from({ length: 16 }, (_, i) => `${i + 1}. a thing I love about you`).join('\n'),
  // As much as a back takes, and no two sheets of it the same.
  Array.from({ length: 44 }, (_, i) => `${i + 1}: ${LINE}`)
    .join('')
    .trim(),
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
      // Nobody reads faster than twenty-three letters a second, and nobody waits four minutes for one photo.
      expect(hold.dur).toBeGreaterThan(note.length / 23 + 3);
      expect(hold.dur).toBeLessThan(210);
      // A long letter is on several sheets, one after the other. All of it comes.
      const words = page.locator(
        `.watch [data-node-id="${id}"] .back-sheet:not(.back-sheet--next) .back-note`,
      );
      const told: string[] = [];
      const often = Math.max(1, Math.round(hold.dur / 8));
      for (let n = 0; n < often; n++) {
        await seek(page, hold.start + ((n + 0.5) / often) * hold.dur);
        await settle(page);
        const sheet = await words.innerText();
        if (told.at(-1) === sheet) continue;
        told.push(sheet);
        const room = await words.evaluate((e: HTMLElement) => {
          const face = e.closest('.back-face') as HTMLElement;
          const onScreen = e.getBoundingClientRect().height / e.offsetHeight;
          return {
            needs: e.scrollHeight,
            has: face.clientHeight,
            size: (Number.parseFloat(getComputedStyle(e).fontSize) * onScreen) / innerHeight,
          };
        });
        expect(room.needs, `${sheet.length} letters`).toBeLessThanOrEqual(room.has);
        // On one sheet the longest was at 0.014 of the window's height.
        expect(room.size, `${sheet.length} letters`).toBeGreaterThan(0.02);
      }
      const plain = (text: string) => text.replace(/\s+/g, ' ').trim();
      expect(plain(told.join(' '))).toBe(plain(note));
    }
  });

test('a letter the story has no time for: it is said, on the table and while watching', async ({
  page,
}) => {
  await openStandInBox(page, 24);
  const print = page.locator('.print--photo:not(:has(.back-note))').first();
  const id = (await print.getAttribute('data-node-id')) as string;
  const { x, y } = await visiblePoint(page, page.locator(`[data-node-id="${id}"]`));
  await page.mouse.click(x, y);
  const said = page.getByText('The story shows only the beginning.');
  await page.locator('.back-input').fill('We drove all night to get there. '.repeat(120));
  await expect(page.getByLabel('Who wrote this?')).toBeVisible();
  await expect(said).toHaveCount(0);
  // Only in letters that each stand for a word can a back hold that much.
  await page.locator('.back-input').fill('');
  await page
    .locator('.back-input')
    .fill('那天晚上我们开了一整夜的车才到，你一路都睡着。'.repeat(120));
  await expect(said).toBeVisible();
  const choice = page.getByLabel('In the story');
  await choice.uncheck();
  await expect(said).toHaveCount(0);
  await choice.check();
  await page.keyboard.press('Escape');
  await settle(page);
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  const holds = await page.evaluate(() => window.__recherishWatch?.holds ?? []);
  const hold = holds.find((h) => h.nodeId === id);
  if (!hold) throw new Error('A photo with words on its back is in the story.');
  const more = page.locator('.watch').getByText('There is more on the back.');
  await seek(page, hold.start + hold.dur * 0.3);
  await expect(more).toHaveCount(0);
  await seek(page, hold.start + hold.dur * 0.9);
  await expect(more).toBeVisible();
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
