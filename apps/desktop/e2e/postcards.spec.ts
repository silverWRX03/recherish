/** The look Postcards: a road map that unfolds, a marker driven over it, and what the box knows of its days. */
import { expect, type Page } from '@playwright/test';
import {
  BANNED,
  frameState,
  pixelDiff,
  seek,
  surfaceText,
  test,
  watchDuration,
} from './helpers.ts';

/** Opens the made-up family trip: ten days in June, in the look a trip begins with. */
async function openTrip(page: Page, photos: number, asked = ''): Promise<string[]> {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto(`/?standins=${photos}&life=trip${asked}`);
  await expect(page.locator('.print--photo').first()).toBeVisible({ timeout: 90_000 });
  await expect(page.getByText('Adding photos…')).toBeHidden({ timeout: 60_000 + photos * 500 });
  const watch = page.getByRole('button', { name: 'Watch', exact: true });
  await expect(watch).toBeEnabled();
  // They are laid out by date once the last has come: wait until nothing on the table moves any more.
  const table = () =>
    page.evaluate(
      () =>
        `${document.querySelector<HTMLElement>('.table-world')?.style.transform}|${document.querySelectorAll('.print').length}`,
    );
  await expect
    .poll(
      async () => {
        const before = await table();
        await page.waitForTimeout(1200);
        return before === (await table());
      },
      { timeout: 40_000 },
    )
    .toBe(true);
  await watch.click();
  await expect(page.locator('.watch .show')).toHaveCount(1);
  return problems;
}

const plan = (page: Page) =>
  page.evaluate(() => {
    const w = window.__recherishWatch;
    return {
      chapters: [...(w?.chapterTimes ?? [])],
      holds: (w?.holds ?? []).filter((h) => h.nodeId),
    };
  });

/** Every photo that is due is there and drawn. */
async function drawn(page: Page) {
  await page.evaluate(async () => {
    const all = [...document.querySelectorAll<HTMLImageElement>('.watch img')];
    await Promise.all(all.map((i) => i.decode().catch(() => undefined)));
  });
  // A sharper copy of one may still be on its way.
  await expect.poll(() => page.evaluate(() => window.__recherishMedia?.pending ?? 0)).toBe(0);
  await page.waitForTimeout(250);
}

test('a trip opens on a folded map, which unfolds and lies flat', async ({ page }) => {
  const problems = await openTrip(page, 20);
  await seek(page, 1);
  const cover = page.locator('.show-cover-words');
  await expect(cover).toBeVisible();
  await expect(cover.locator('b')).toHaveText(['Ten', 'days,', 'one road']);
  await expect(cover.locator('em')).toHaveText('June 2026');
  // Only the panel under the cover is there; the rest stands on edge behind it.
  const open = () =>
    page
      .locator('.show-leaf')
      .evaluateAll((all) => all.filter((e) => getComputedStyle(e).visibility !== 'hidden').length);
  const columns = await page.locator('.show-leaf').count();
  expect(columns).toBeGreaterThanOrEqual(4);
  expect(await open()).toBe(1);

  const { chapters } = await plan(page);
  await seek(page, (chapters[0] as number) - 0.5);
  expect(await open()).toBe(columns);
  await expect(cover).toBeHidden();
  // Flat again, it is one plane: nothing of the folding is left in it.
  const leans = await page
    .locator('.show-leaf')
    .evaluateAll(
      (all) => all.filter((e) => /rotate/.test((e as HTMLElement).style.transform)).length,
    );
  expect(leans).toBe(0);
  expect(await surfaceText(page)).not.toMatch(BANNED);
  expect(problems).toEqual([]);
});

test('each part has its name and its day, and the end says how long it was', async ({ page }) => {
  await openTrip(page, 30);
  const { chapters } = await plan(page);
  const stamps = page.locator('.show-stamp');
  const seen = () =>
    stamps.evaluateAll((all) =>
      all
        .filter((e) => getComputedStyle(e).visibility !== 'hidden')
        .map((e) => e.textContent ?? ''),
    );
  const first = chapters[0] as number;
  await seek(page, first);
  expect(await seen()).toEqual([]);
  await seek(page, first + 1.2);
  expect(await seen()).toHaveLength(1);
  expect((await seen())[0]).toContain('2026');

  // The name stands clear of the words under it.
  const clear = await page.evaluate(() => {
    const title = [...document.querySelectorAll<HTMLElement>('.show-title--part')].find(
      (e) => getComputedStyle(e).visibility !== 'hidden',
    );
    const letters = [...(title?.querySelectorAll('i') ?? [])].map((e) => e.getBoundingClientRect());
    const sub = title?.querySelector('em')?.getBoundingClientRect();
    if (!sub) return 0;
    // A letter's box has room under it: its feet are at about four fifths.
    const over = letters.filter((r) => r.right > sub.left && r.left < sub.right);
    return Math.min(...over.map((r) => sub.top + sub.height * 0.22 - (r.top + r.height * 0.8)));
  });
  expect(clear).toBeGreaterThan(0);

  const duration = await watchDuration(page);
  await seek(page, duration - 0.5);
  const last = (await seen()).pop();
  expect(last).toContain('10');
  expect(last).toContain('DAYS');
  // The days say it all: no years under the name besides.
  await expect(page.locator('.show-title--years')).toHaveCount(0);
  expect((await page.locator('.show').innerText()).toLowerCase()).not.toContain('recherish');
});

test('the same moment is the same picture, and a held one stands still', async ({
  still: page,
}) => {
  await openTrip(page, 20);
  const duration = await watchDuration(page);
  const { chapters } = await plan(page);
  // Held at a moment the player shows its buttons, which come up softly over the picture.
  await page.addStyleTag({ content: '.player-chrome { visibility: hidden !important }' });
  for (const t of [1, 5.2, (chapters[0] as number) + 1.2, duration - 0.5]) {
    await seek(page, t);
    await drawn(page);
    const lies = await frameState(page);
    const once = await page.locator('.show').screenshot();
    await page.waitForTimeout(300);
    const still = await pixelDiff(page, once, await page.locator('.show').screenshot());
    expect(still.changed, `held at ${t}`).toBe(0);
    const back = async () => {
      await seek(page, duration * 0.6);
      await drawn(page);
      await seek(page, t);
      await drawn(page);
      expect(await frameState(page), `back at ${t}`).toEqual(lies);
      return {
        page: await page.locator('.show').evaluate((e) => e.outerHTML),
        picture: await page.locator('.show').screenshot(),
      };
    };
    const [again, anew] = [await back(), await back()];
    // What is ours is the same to the letter. The browser may still draw the soft edge of a shadow by a hair
    // otherwise, in up to 1,800 dots of 1.3 million so far: nobody can see it.
    expect(anew.page === again.page, `the page at ${t}, once more`).toBe(true);
    for (const picture of [again.picture, anew.picture]) {
      const off = await pixelDiff(page, once, picture);
      expect(off.apart / off.total, `back at ${t}`).toBeLessThan(0.002);
    }
  }
});

test('a favorite brings its own ground, and the look keeps its hands off', async ({ page }) => {
  await openTrip(page, 20, '&loves=soccer');
  await seek(page, 1);
  await expect(page.locator('.show')).toHaveAttribute('data-surface', 'grass');
  await expect(page.locator('.show-title--opening')).toBeVisible();
  await expect(page.locator('.show-leaf, .show-stamp, .show-cover')).toHaveCount(0);
});

/** Megapixels of everything the browser holds as layers, at a moment. */
async function heldAt(page: Page): Promise<(t: number) => Promise<number>> {
  const client = await page.context().newCDPSession(page);
  let layers: { width: number; height: number; drawsContent: boolean }[] = [];
  client.on('LayerTree.layerTreeDidChange', (e) => {
    if (e.layers) layers = e.layers;
  });
  await client.send('DOM.enable');
  await client.send('LayerTree.enable');
  return async (t) => {
    await seek(page, t);
    await page.waitForTimeout(700);
    await expect.poll(() => layers.length).toBeGreaterThan(20);
    return layers.filter((l) => l.drawsContent).reduce((s, l) => s + l.width * l.height, 0) / 1e6;
  };
}

test('three hundred photos on one map stay within what the browser can hold', async ({ page }) => {
  await openTrip(page, 300);
  const duration = await watchDuration(page);
  const held = await heldAt(page);
  expect(await held(duration - 0.6)).toBeLessThan(80);
});

test('a map with a favorite in the middle of it stays within that too', async ({ page }) => {
  await openTrip(page, 60, '&loves=,soccer,');
  const duration = await watchDuration(page);
  const { chapters } = await plan(page);
  const held = await heldAt(page);
  await seek(page, 1);
  await expect(page.locator('.show')).toHaveAttribute('data-surface', 'map');
  await seek(page, (chapters[1] as number) + 1.5);
  await expect(page.locator('.show')).toHaveAttribute('data-surface', 'grass');
  // On the way out to the map, over to the other ground and through it, and all of it at the end.
  const over = chapters[1] as number;
  for (const t of [6.5, over - 3, over - 1.5, over + 1.5, over + 9, duration - 1])
    expect(await held(t), `at ${t.toFixed(1)}`).toBeLessThan(80);
});
