/**
 * The look Party (L.3): a foil balloon writes the name over sheets of bright paper, the lights go down on
 * it, and a last balloon fills the picture between two rounds.
 */
import { expect, type Page } from '@playwright/test';
import { REST, roundLength } from '@recherish/engine';
import {
  frameState,
  openStandInBox,
  pixelDiff,
  seek,
  settle,
  test,
  watchDuration,
} from './helpers.ts';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** A box of stand-ins in this look, and with this favorite when there is one. */
async function party(page: Page, photos = 24, loves?: string, movies = 0): Promise<string[]> {
  const wrong: string[] = [];
  page.on('pageerror', (e) => wrong.push(String(e)));
  // Made in the spring of their last year, so that the box can tell the class year.
  await page.clock.setFixedTime('2026-05-20T10:00:00Z');
  await openStandInBox(page, photos, { movies });
  await button(page, 'Settings').click();
  await page.getByRole('menuitemradio', { name: 'Party', exact: true }).click();
  await page.keyboard.press('Escape');
  if (loves) {
    await button(page, 'Settings').click();
    await page
      .getByRole('group', { name: 'What they love' })
      .getByRole('menuitemradio', { name: loves })
      .click();
    await page.keyboard.press('Escape');
  }
  return wrong;
}

async function watch(page: Page): Promise<number> {
  await button(page, 'Watch').click();
  await expect(page.locator('.watch .show')).toHaveAttribute('data-look', 'party');
  return watchDuration(page);
}

interface Seen {
  left: number;
  top: number;
  right: number;
  bottom: number;
  says: string;
}

/** Where everything of this kind is that can be seen. */
const boxes = (page: Page, what: string): Promise<Seen[]> =>
  page.locator(what).evaluateAll((all) =>
    all.flatMap((e) => {
      let opacity = 1;
      for (let p: Element | null = e; p; p = p.parentElement)
        opacity *= Number(getComputedStyle(p).opacity);
      if (getComputedStyle(e).visibility === 'hidden' || opacity < 0.05) return [];
      const { left, top, right, bottom } = e.getBoundingClientRect();
      return right > left ? [{ left, top, right, bottom, says: e.textContent ?? '' }] : [];
    }),
  );

const over = (a: Seen, b: Seen) =>
  a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom;

test('it plays from the first moment to the last, and a moment always looks the same', async ({
  still: page,
}) => {
  const wrong = await party(page);
  const duration = await watch(page);
  for (const t of [0, 1.3, duration * 0.31, duration * 0.62, duration - 6, duration - 0.5]) {
    await seek(page, t);
    await settle(page);
    const state = await frameState(page);
    const shot = await page.screenshot();
    await page.waitForTimeout(200);
    expect((await pixelDiff(page, shot, await page.screenshot())).changed).toBe(0);
    await seek(page, (t + duration / 2) % duration);
    await settle(page);
    await seek(page, t);
    await settle(page);
    const where = `at ${t.toFixed(2)} s`;
    expect(await frameState(page), where).toEqual(state);
    const again = await pixelDiff(page, shot, await page.screenshot());
    expect(again.apart / again.total, where).toBeLessThan(0.002);
  }
  expect(wrong).toEqual([]);
});

test('it opens with their age in gold figures, and the words come after them', async ({ page }) => {
  await party(page);
  await watch(page);
  const words = page.locator('.watch .show-title--opening');
  const figures = page.locator('.watch .show-foil-part');
  await seek(page, 0);
  // They lie there flat from the first moment: nobody looks at bare paper.
  expect(
    await figures.evaluateAll(
      (all) => all.filter((e) => e.checkVisibility({ visibilityProperty: true })).length,
    ),
  ).toBeGreaterThan(0);
  await expect(words).toBeHidden();
  await seek(page, 3);
  await expect(words).toBeVisible();
});

test('wherever the camera rests, a title is whole or gone', async ({ page }) => {
  await party(page, 40);
  await watch(page);
  const { width, height } = page.viewportSize() as { width: number; height: number };
  const holds = await page.evaluate(() => window.__recherishWatch?.holds.map((h) => h.t) ?? []);
  expect(holds.length).toBeGreaterThan(20);
  const cut: string[] = [];
  for (const t of holds) {
    await seek(page, t);
    for (const b of await boxes(page, '.watch .show-title b, .watch .show-title em')) {
      const inside = b.left >= 0 && b.right <= width && b.top >= 0 && b.bottom <= height;
      const outside = b.right < 4 || b.left > width - 4 || b.bottom < 4 || b.top > height - 4;
      if (!inside && !outside) cut.push(`"${b.says}" at ${t.toFixed(1)} s`);
    }
  }
  expect(cut).toEqual([]);
});

for (const photos of [24, 200]) {
  test(`at the end every photo is whole and the words stand free: ${photos} photos`, async ({
    page,
  }) => {
    await party(page, photos);
    const duration = await watch(page);
    const { width, height } = page.viewportSize() as { width: number; height: number };
    await seek(page, duration);
    await settle(page);
    const words = await boxes(page, '.watch .show-title b');
    expect(words.map((w) => w.says).join(' ')).toContain('Class of');
    for (const p of await boxes(page, '.watch .print')) {
      expect(Math.min(p.left, p.top)).toBeGreaterThanOrEqual(0);
      expect(p.right).toBeLessThanOrEqual(width);
      expect(p.bottom).toBeLessThanOrEqual(height);
      for (const w of words) expect(over(p, w), `a photo on "${w.says}"`).toBe(false);
    }
    // While the balloons fall, none of them passes the words.
    for (let t = duration - 7; t <= duration; t += 0.5) {
      await seek(page, t);
      const now = await boxes(page, '.watch .show-title b');
      for (const b of await boxes(page, '.watch .show-balloon')) {
        for (const w of now)
          expect(over(b, w), `a balloon on "${w.says}" at ${t.toFixed(1)} s`).toBe(false);
      }
    }
  });
}

test('a big box seen whole stays within what the browser can hold', async ({ page }) => {
  await party(page, 200);
  const duration = await watch(page);
  await seek(page, duration - 1);
  const client = await page.context().newCDPSession(page);
  let layers: { width: number; height: number; drawsContent: boolean }[] = [];
  client.on('LayerTree.layerTreeDidChange', (e) => {
    if (e.layers) layers = e.layers;
  });
  await client.send('DOM.enable');
  await client.send('LayerTree.enable');
  await seek(page, duration - 0.6);
  await expect.poll(() => layers.length).toBeGreaterThan(20);
  const drawn = layers.filter((l) => l.drawsContent);
  expect(drawn.reduce((s, l) => s + l.width * l.height, 0) / 1e6).toBeLessThan(80);
});

test('a balloon fills the picture between two rounds, instead of the dark', async ({ page }) => {
  const wrong = await party(page);
  const story = await watch(page);
  // The buttons show when the mouse moves.
  await page.mouse.move(400, 400);
  await page.mouse.move(420, 410);
  await button(page, 'Keep playing').click();
  await expect(page.locator('.watch')).toHaveAttribute('data-round', '0');
  const all = page.locator('.watch .show-balloon-all');
  await seek(page, story + REST.still / 2);
  await expect(all).toBeHidden();
  // On both sides of the middle, where one round ends and the next begins, all is one color.
  const middle = story + REST.still + REST.down + REST.dark / 2;
  const shots: Buffer[] = [];
  for (const [t, round] of [
    [middle - 0.1, '0'],
    [middle + 0.1, /0|1/],
  ] as const) {
    await seek(page, t);
    await settle(page);
    await expect(page.locator('.watch')).toHaveAttribute('data-round', round);
    await expect(all).toBeVisible();
    await expect(page.locator('.player-dark')).toHaveCount(0);
    shots.push(await page.screenshot());
  }
  const change = await pixelDiff(page, shots[0] as Buffer, shots[1] as Buffer);
  expect(change.largest).toBeLessThan(12);
  // The next round begins when it always does, with the balloon out of the way.
  await seek(page, roundLength(story) + 0.5);
  await expect(page.locator('.watch')).toHaveAttribute('data-round', '1');
  await expect(all).toBeHidden();
  expect(wrong).toEqual([]);
});

test('with something they love it plays on that ground, and still ends as a party', async ({
  page,
}) => {
  const wrong = await party(page, 24, 'Soccer');
  const duration = await watch(page);
  await expect(page.locator('.watch .show')).not.toHaveAttribute('data-surface', 'paper');
  await expect(page.locator('.watch .show-foil-part')).toHaveCount(0);
  await seek(page, duration);
  await settle(page);
  expect((await boxes(page, '.watch .show-balloon')).length).toBeGreaterThan(10);
  expect((await boxes(page, '.watch .show-mirror-spots')).length).toBe(3);
  expect(wrong).toEqual([]);
});

test('a home movie plays at a party with its own sound, and nothing falls in front of it', async ({
  page,
}) => {
  const wrong = await party(page, 24, undefined, 2);
  await watch(page);
  const { width, height } = page.viewportSize() as { width: number; height: number };
  const windows = await page.evaluate(() => window.__recherishWatch?.movies ?? []);
  expect(windows).toHaveLength(2);
  for (const w of windows) {
    const video = page.locator(`.show [data-node-id="${w.nodeId}"] video`);
    const now = () =>
      video.evaluate((v: HTMLVideoElement & { webkitAudioDecodedByteCount?: number }) => ({
        t: Number(document.querySelector<HTMLElement>('.watch')?.dataset.t),
        time: v.currentTime,
        paused: v.paused,
        muted: v.muted,
        volume: v.volume,
        heard: v.webkitAudioDecodedByteCount ?? 0,
      }));
    await seek(page, w.start - 1);
    await page.evaluate(() => window.__recherishWatch?.play());
    await expect(video).toHaveCount(1);
    await expect
      .poll(async () => (await now()).t, { timeout: 20_000 })
      .toBeGreaterThan(w.start + 1);
    const first = await now();
    let last = first;
    while (last.t < Math.min(w.end - 0.5, w.start + 5)) {
      expect(last).toMatchObject({ paused: false, muted: false, volume: 1 });
      expect(Math.abs(last.time - (w.from + last.t - w.start))).toBeLessThan(0.3);
      const [movie] = await boxes(page, `.show [data-node-id="${w.nodeId}"] video`);
      if (!movie) throw new Error(`no movie to be seen at ${last.t.toFixed(1)} s`);
      expect(Math.min(movie.left, movie.top)).toBeGreaterThanOrEqual(0);
      expect(movie.right).toBeLessThanOrEqual(width);
      expect(movie.bottom).toBeLessThanOrEqual(height);
      for (const b of await boxes(page, '.watch .show-balloon'))
        expect(over(b, movie), `a balloon on the movie at ${last.t.toFixed(1)} s`).toBe(false);
      await page.waitForTimeout(250);
      last = await now();
    }
    expect(last.heard).toBeGreaterThan(first.heard);
  }
  expect(wrong).toEqual([]);
});
