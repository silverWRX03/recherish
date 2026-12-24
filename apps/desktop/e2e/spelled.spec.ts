/**
 * The photos themselves spell the name ("Spell Emma" in the gear menu). In a look with a world of its
 * own they lie on that look's ground, in its light and its frames, and nothing else writes the name.
 */
import { expect, type Page, test } from '@playwright/test';
import {
  BANNED,
  frameState,
  openStandInBox,
  pixelDiff,
  seek,
  settle,
  surfaceText,
  watchDuration,
} from './helpers.ts';

const OWN = [
  { look: 'Party', id: 'party', surface: 'paper', frame: null },
  { look: 'Golden Hour', id: 'golden-hour', surface: 'plaster', frame: 'print--pinned' },
  { look: 'Postcards', id: 'postcards', surface: 'map', frame: null },
] as const;

/** A box in this look with the name made of its photos, in Watch. */
async function spelled(page: Page, look: string, photos: number) {
  const wrong: string[] = [];
  page.on('pageerror', (e) => wrong.push(e.message));
  await openStandInBox(page, photos);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('menuitemradio', { name: look }).click();
  if (!(await page.getByRole('menu').count()))
    await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('menuitemcheckbox', { name: 'Spell Emma' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(page.locator('.watch')).toBeVisible();
  const duration = await watchDuration(page);
  await page.addStyleTag({ content: '.player-chrome{display:none!important}' });
  const at = await page.evaluate(() => {
    const w = window.__recherishWatch;
    if (!w) throw new Error('nothing is playing');
    const photos = w.holds.filter((h) => h.nodeId !== null);
    return { photo: photos[Math.floor(photos.length / 3)]?.t ?? 0, part: w.chapterTimes[1] ?? 0 };
  });
  return { wrong, duration, ...at };
}

/** Megapixels of everything the browser holds as layers, at each of these moments. */
async function layersAt(page: Page, moments: readonly number[]): Promise<number[]> {
  const client = await page.context().newCDPSession(page);
  let all: { width: number; height: number; drawsContent: boolean }[] = [];
  client.on('LayerTree.layerTreeDidChange', (e) => {
    if (e.layers) all = e.layers;
  });
  await client.send('DOM.enable');
  await client.send('LayerTree.enable');
  const held: number[] = [];
  for (const t of moments) {
    all = [];
    await seek(page, t - 0.3);
    await seek(page, t);
    await settle(page);
    await expect.poll(() => all.length).toBeGreaterThan(5);
    held.push(all.filter((l) => l.drawsContent).reduce((s, l) => s + l.width * l.height, 0) / 1e6);
  }
  return held;
}

for (const { look, id, surface, frame } of OWN) {
  test(`${look}: the name lies on the look's own ground, and a moment always looks the same`, async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const { wrong, duration, photo, part } = await spelled(page, look, 90);
    const show = page.locator('.watch .show');
    await seek(page, 2);
    await settle(page);
    await expect(show).toHaveAttribute('data-look', id);
    await expect(show).toHaveAttribute('data-surface', surface);
    // All of it is there from the first moment, and wider than it is tall.
    const shape = await page.evaluate(() => {
      const seen = [...document.querySelectorAll<HTMLElement>('.watch .show-print')].filter(
        (e) => getComputedStyle(e).visibility !== 'hidden',
      );
      const rects = seen.map((e) => (e.querySelector('.print') as Element).getBoundingClientRect());
      const wide = Math.max(...rects.map((r) => r.right)) - Math.min(...rects.map((r) => r.left));
      const high = Math.max(...rects.map((r) => r.bottom)) - Math.min(...rects.map((r) => r.top));
      const out = rects.filter(
        (r) => r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight,
      );
      return { count: seen.length, aspect: wide / high, out: out.length };
    });
    expect(shape.count).toBeGreaterThan(80);
    expect(shape.aspect).toBeGreaterThan(2.2);
    expect(shape.out).toBe(0);
    if (frame) await expect(page.locator(`.watch .${frame}`).first()).toBeVisible();
    // The parts are named on cards among the photos, and no line writes anything.
    await expect(page.locator('.watch .print--chapter_card').first()).toContainText('Before Emma');
    await expect(
      page.locator('.watch .show-title--name, .watch .show-runner, .watch .show-ink path'),
    ).toHaveCount(0);
    expect(await surfaceText(page)).not.toMatch(BANNED);
    expect((await show.innerText()).toLowerCase()).not.toContain('recherish');

    for (const t of [2, photo, part - 0.9, duration - 5, duration - 0.5]) {
      await seek(page, t);
      await settle(page);
      const state = await frameState(page);
      const shot = await page.screenshot();
      await page.waitForTimeout(250);
      expect((await pixelDiff(page, shot, await page.screenshot())).changed).toBe(0);
      await seek(page, (t + duration / 2) % duration);
      await settle(page);
      await seek(page, t);
      await settle(page);
      expect(await frameState(page), `at ${t.toFixed(2)} s`).toEqual(state);
      const again = await pixelDiff(page, shot, await page.screenshot());
      // The same places, the same files. The browser may only scale a photo, or the pin it hangs on, from
      // the size it last drew it at: fine edges come out a shade apart, and nothing has moved.
      expect(again.apart / again.total, `at ${t.toFixed(2)} s`).toBeLessThan(0.005);
      expect(again.largest, `at ${t.toFixed(2)} s`).toBeLessThan(40);
    }
    expect(wrong).toEqual([]);
  });

  for (const photos of [90, 300]) {
    test(`${look}: ${photos} photos that are all there stay within what the browser can hold`, async ({
      page,
    }) => {
      test.setTimeout(420_000);
      const { wrong, duration, photo, part } = await spelled(page, look, photos);
      const held = await layersAt(page, [2, photo, part + 1, duration - 0.6]);
      for (const m of held) expect(m, held.map((q) => q.toFixed(0)).join(' ')).toBeLessThan(80);
      expect(wrong).toEqual([]);
    });
  }
}

for (const look of ['Celebration', 'Remembrance', 'Family Table']) {
  test(`${look} keeps its name on paper or wood`, async ({ page }) => {
    test.setTimeout(240_000);
    const { wrong, duration, part } = await spelled(page, look, 60);
    await seek(page, 2);
    await expect(page.locator('.watch .table')).toBeVisible();
    await expect(page.locator('.watch .show')).toHaveCount(0);

    // A part's card lies over the photos that touch it, from far away and from close by.
    await page.addStyleTag({
      content: '.watch .print,.watch .print *{pointer-events:auto!important}',
    });
    for (const t of [2, part + 1.6, duration - 1]) {
      await seek(page, t);
      await settle(page);
      const cards = await page.evaluate(() =>
        [...document.querySelectorAll('.watch .print--chapter_card')].flatMap((card) => {
          // Points on the card itself: on leaning ground the box round it is larger than it is.
          const on = [6, 30, 50, 70, 94].flatMap((left) =>
            [8, 50, 92].map((top) => {
              const e = document.createElement('i');
              e.style.cssText = `position:absolute;left:${left}%;top:${top}%`;
              card.append(e);
              const { x, y } = e.getBoundingClientRect();
              e.remove();
              return [x, y] as const;
            }),
          );
          if (on.some(([a, b]) => a < 0 || b < 0 || a >= innerWidth || b >= innerHeight)) return [];
          const over = on.filter(
            ([a, b]) => document.elementFromPoint(a, b)?.closest('.print') !== card,
          );
          return [{ words: card.textContent, under: over.length }];
        }),
      );
      expect(cards.length, `at ${t.toFixed(1)} s`).toBeGreaterThan(0);
      expect(
        cards.filter((c) => c.under > 0),
        `at ${t.toFixed(1)} s`,
      ).toEqual([]);
    }
    expect(wrong).toEqual([]);
  });

  test(`${look} comes to rest on the whole name, in any window`, async ({ page }) => {
    test.setTimeout(240_000);
    const { duration } = await spelled(page, look, 60);
    for (const [width, height] of [
      [1920, 1080],
      [1440, 900],
      [900, 1400],
    ] as const) {
      await page.setViewportSize({ width, height });
      await seek(page, duration - 1);
      await settle(page);
      const { count, air } = await page.evaluate(() => {
        const all = [...document.querySelectorAll('.watch .print')].map((e) =>
          e.getBoundingClientRect(),
        );
        return {
          count: all.length,
          air: Math.min(
            ...all.map((r) =>
              Math.min(
                r.left / innerWidth,
                1 - r.right / innerWidth,
                r.top / innerHeight,
                1 - r.bottom / innerHeight,
              ),
            ),
          ),
        };
      });
      expect(count).toBeGreaterThan(50);
      expect(air, `${width} x ${height}`).toBeGreaterThan(0.05);
      // And no light has gone over it, but for the evening of the look that has one.
      if (look !== 'Remembrance')
        await expect(page.locator('.watch .table-horizon')).toHaveCSS('opacity', '0');
    }
  });
}
