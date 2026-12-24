/**
 * Words are whole from far away too. On leaning ground the browser holds whatever is drawn at its full size at
 * least, and shrinks that without evening it out: held eight times too large, the thin strokes of a part's name
 * came and went in the last view. So in every look they are built at about the size they are seen.
 */
import { expect, type Page, test } from '@playwright/test';
import { openStandInBox, sameBox, seek, watchDuration } from './helpers.ts';

const LOOKS = [
  'Family Table',
  'Celebration',
  'Party',
  'Golden Hour',
  'Postcards',
  'Remembrance',
] as const;

for (const name of LOOKS) {
  test(`words are built as they are seen in the last view: ${name}`, async ({ page }) => {
    await openStandInBox(page, 24);
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('menuitemradio', { name, exact: true }).click();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Watch', exact: true }).click();
    await expect(page.locator('.watch')).toBeVisible();
    await seek(page, (await watchDuration(page)) - 1);
    const words = await page.evaluate(() =>
      [
        ...document.querySelectorAll<HTMLElement>(
          '.watch .show-title, .watch .lettering, .watch .table-far-words .print',
        ),
      ].map((e) => {
        const seen = e.getBoundingClientRect();
        return { words: e.textContent, times: (e.offsetWidth * e.currentCSSZoom) / seen.width };
      }),
    );
    expect(words.length).toBeGreaterThan(1);
    for (const w of words) expect(w.times, `${w.words}: held so many times larger`).toBeLessThan(2);
  });
}

/** The titles of the parts that are there: how high their letters are seen, and how much of the small line. */
const partTitles = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.watch .show-title--part')]
      .filter((e) => getComputedStyle(e).visibility !== 'hidden' && Number(e.style.opacity) > 0.5)
      .map((e) => {
        // Words are built smaller far away, and enlarged again.
        const seen = e.getBoundingClientRect().width / (e.offsetWidth * e.currentCSSZoom);
        const high = (q: Element) =>
          Number.parseFloat(getComputedStyle(q).fontSize) * q.currentCSSZoom * seen;
        const small = e.querySelector('em');
        return {
          words: e.textContent,
          high: high(e.querySelector('b') as Element),
          small: small && { high: high(small), shown: Number(getComputedStyle(small).opacity) },
        };
      }),
  );

for (const name of ['Celebration', 'Golden Hour', 'Postcards']) {
  test(`no words are left too small to read in the last view: ${name}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1280, height: 720 });
    await sameBox(page);
    await openStandInBox(page, 40);
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('menuitemradio', { name, exact: true }).click();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Watch', exact: true }).click();
    await expect(page.locator('.watch')).toBeVisible();
    const end = await watchDuration(page);
    const parts = await page.evaluate(() => window.__recherishWatch?.chapterTimes ?? []);
    expect(parts.length).toBeGreaterThan(2);

    // At its part the small line is there, and large enough. (Not every part has one.)
    let small = 0;
    for (const [n, t] of parts.entries()) {
      await seek(page, t + 1.9);
      const own = (await partTitles(page))[n];
      expect(own, `part ${n + 1}`).toBeDefined();
      if (!own?.small) continue;
      small++;
      expect(own.small.shown, own.words ?? '').toBe(1);
      expect(own.small.high, own.words ?? '').toBeGreaterThan(12);
    }
    expect(small).toBeGreaterThan(1);

    // In the last view every title is there, and nothing under it.
    await seek(page, end - 1);
    const last = await partTitles(page);
    expect(last).toHaveLength(parts.length);
    for (const { words, high, small } of last) {
      expect(high, words ?? '').toBeGreaterThan(8);
      if (small) expect(small.shown, words ?? '').toBe(0);
    }

    // It goes little by little on the way there, and a moment is the same from whichever side it is come to.
    const shown = async (t: number) => {
      await seek(page, t);
      return (await partTitles(page)).find((q) => q.small)?.small?.shown;
    };
    const there: [t: number, shown: number][] = [];
    for (let t = end - 14; t < end; t += 0.4) {
      // While a photo is held up, a title beside it steps aside.
      const now = await shown(t);
      if (now !== undefined) there.push([t, now]);
    }
    const all = there.map(([, now]) => now);
    expect(all[0]).toBeGreaterThan(0.5);
    expect(all).toEqual([...all].sort((a, b) => b - a));
    const between = there.filter(([, now]) => now > 0 && now < 1);
    expect(between.length).toBeGreaterThan(1);
    for (const [t, now] of between.reverse()) expect(await shown(t)).toBe(now);
  });
}
