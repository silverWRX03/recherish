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
          '.watch .show-title, .watch .lettering, .watch .print-moved .print:not(.print--photo, .print--video)',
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
        const { x, y, width, height } = e.getBoundingClientRect();
        const [across, down] = [x + width / 2, y + height / 2];
        return {
          words: e.textContent,
          inPicture: across > 0 && across < innerWidth && down > 0 && down < innerHeight,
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
    for (let t = end - 14; t < end; t += 0.2) {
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

for (const loves of ['', 'loves=soccer']) {
  test(`the titles get larger beside the photos as the camera pulls back, all alike: ${loves || 'the look itself'}`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1280, height: 720 });
    await sameBox(page);
    await page.goto(`/?standins=40&${loves}`);
    // The notes come when every photo is there.
    await expect(page.locator('.back-note').first()).toBeAttached({ timeout: 90_000 });
    await expect(page.getByText('Adding photos…')).toBeHidden({ timeout: 90_000 });
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('menuitemradio', { name: 'Celebration', exact: true }).click();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Watch', exact: true }).click();
    await expect(page.locator('.watch')).toBeVisible();
    // What they love comes a moment after the photos.
    await expect(page.locator('.watch .show-title--part').first()).toHaveClass(
      loves ? /show-title--block/ : /show-title--serif/,
    );
    const end = await watchDuration(page);
    const parts = await page.evaluate(() => window.__recherishWatch?.chapterTimes ?? []);
    expect(parts.length).toBeGreaterThan(2);
    /** How high each title is seen at a moment, and how many times as large as it was lettered. */
    const at = async (t: number) => {
      await seek(page, t);
      const titles = await partTitles(page);
      const grown = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('.watch .show-title--part')].map((e) => {
          const enlarged = Number(/scale\(([\d.]+)\)/.exec(e.style.transform)?.[1] ?? 1);
          return enlarged * Number((e.firstElementChild as HTMLElement).style.zoom || 1);
        }),
      );
      return { titles, grown };
    };

    // The camera sets off for the last view when the music has room for its last note: not always as long before the end.
    const still = await page.evaluate(() => {
      const last = (window.__recherishWatch?.holds ?? []).findLast((h) => h.nodeId);
      return last ? last.start + last.dur - 1.5 : 0;
    });
    expect(end - still).toBeGreaterThan(12);
    expect(end - still).toBeLessThan(25);

    // At the parts, and until the camera sets off, they are as they were lettered.
    for (const t of [...parts.map((p) => p + 1.9), still])
      for (const g of (await at(t)).grown) expect(g).toBeCloseTo(1, 3);

    // On the way every one of them gets smaller all the time, only less so than the photos.
    const way: Awaited<ReturnType<typeof at>>[] = [];
    const step = (end - 6.5 - still) / 35;
    const times = Array.from({ length: 36 }, (_, i) => still + i * step);
    for (const t of times) way.push(await at(t));
    let seen = 0;
    for (const [i, now] of way.entries()) {
      const before = way[i - 1];
      expect(now.titles).toHaveLength(parts.length);
      expect(Math.max(...now.grown) - Math.min(...now.grown), `at ${times[i]}`).toBeLessThan(0.002);
      for (const [n, title] of now.titles.entries()) {
        const was = before?.titles[n];
        expect(now.grown[n]).toBeGreaterThanOrEqual((before?.grown[n] ?? 1) - 0.002);
        // Outside the picture one may be right under the camera, and seem as large as anything.
        if (!was?.inPicture || !title.inPicture) continue;
        expect(title.high, `title ${n + 1} at ${times[i]}`).toBeLessThan(was.high + 0.15);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(30);
    const last = await at(end - 1);
    for (const g of last.grown) expect(g).toBeGreaterThan(1.19);

    // And a moment is the same from whichever side it is come to.
    for (const i of [30, 22, 16]) expect(await at(times[i] as number)).toEqual(way[i]);
  });
}
