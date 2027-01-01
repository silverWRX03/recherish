/**
 * "Back", "Pause" and "Next" while somebody watches (`docs/phases/phase-look-over.md`, step 1): a photo at a time,
 * held down many at once, by hand or with the arrows, and never a picture that is still being put together.
 */
import { expect, type Page, test } from '@playwright/test';
import { openStandInBox, seek, watchDuration } from './helpers.ts';

const watch = (page: Page) => page.locator('.watch');
const clock = async (page: Page) => Number(await watch(page).getAttribute('data-t'));
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** When the camera is at each photo and home movie of the story. */
const photos = (page: Page) =>
  page.evaluate(() =>
    (window.__recherishWatch?.holds ?? []).flatMap((h) =>
      h.nodeId ? [{ t: h.start, nodeId: h.nodeId }] : [],
    ),
  );

async function watchBox(
  page: Page,
  asked: Parameters<typeof openStandInBox>[2] & { count?: number } = {},
) {
  const { count = 30, ...more } = asked;
  await openStandInBox(page, count, more);
  await button(page, 'Watch').click();
  await expect(watch(page)).toBeVisible();
  await expect.poll(() => clock(page)).toBeGreaterThan(0.3);
  // The buttons come when the mouse moves.
  await page.mouse.move(700, 450);
  await page.mouse.move(720, 460);
  return photos(page);
}

/** Paused at a moment, as if somebody had pressed "Pause" there. */
async function pausedAt(page: Page, t: number): Promise<void> {
  await seek(page, t);
  await expect(button(page, 'Play')).toBeVisible();
}

test('"Next" and "Back" go a photo at a time, and the story goes on from there', async ({
  page,
}) => {
  const all = await watchBox(page, { loves: 'soccer' });
  const [a, b, c] = all.slice(0, 3).map((p) => p.t) as [number, number, number];
  await expect(button(page, 'Back')).toHaveAttribute('aria-disabled', 'true');
  await button(page, 'Next').click();
  await expect.poll(() => clock(page)).toBeGreaterThanOrEqual(a);
  expect(await clock(page)).toBeLessThan(b);
  // It plays on by itself.
  await expect(button(page, 'Pause')).toBeVisible();
  const there = await clock(page);
  await expect.poll(() => clock(page)).toBeGreaterThan(there + 0.3);

  // Paused, it stays exactly where it is gone to.
  await button(page, 'Pause').click();
  await button(page, 'Next').click();
  await expect(watch(page)).toHaveAttribute('data-t', b.toFixed(3));
  await page.waitForTimeout(500);
  await button(page, 'Next').click();
  await expect(watch(page)).toHaveAttribute('data-t', c.toFixed(3));
  await page.waitForTimeout(500);
  await button(page, 'Back').click();
  await expect(watch(page)).toHaveAttribute('data-t', b.toFixed(3));
  await expect(button(page, 'Play')).toBeVisible();
});

test('the arrows do the same, and a held one lets the photos go by', async ({ page }) => {
  const all = await watchBox(page);
  const at = (i: number) => (all[i] as { t: number }).t.toFixed(3);
  await pausedAt(page, all[3]?.t as number);
  await page.keyboard.press('ArrowRight');
  await expect(watch(page)).toHaveAttribute('data-t', at(4));
  await page.waitForTimeout(500);
  await page.keyboard.press('ArrowLeft');
  await expect(watch(page)).toHaveAttribute('data-t', at(3));
  await page.waitForTimeout(500);

  // As a keyboard does it: the same key again and again until it is let go of.
  const passing = page.locator('.player-passing .print');
  await page.keyboard.down('ArrowRight');
  for (let i = 0; i < 40 && (await passing.count()) === 0; i++) {
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(40);
  }
  await expect(passing).toHaveCount(1);
  // The first press went to the next photo, and from there on they go by over that picture.
  await expect(watch(page)).toHaveAttribute('data-t', at(4));
  await page.waitForTimeout(700);
  await page.keyboard.up('ArrowRight');
  await expect(passing).toHaveCount(0);
  const landed = await clock(page);
  expect(landed).toBeGreaterThan(all[5]?.t as number);
  expect(all.some((p) => Math.abs(p.t - landed) < 0.002)).toBe(true);
});

test('every press counts, also while one picture goes over into the other', async ({ page }) => {
  const all = await watchBox(page);
  for (const gap of [90, 250, 400]) {
    await pausedAt(page, all[0]?.t as number);
    const next = await button(page, 'Next').boundingBox();
    if (!next) throw new Error('no "Next" to press');
    await page.mouse.move(next.x + next.width / 2, next.y + next.height / 2);
    for (let n = 0; n < 5; n++) {
      await page.mouse.down();
      await page.mouse.up();
      await page.waitForTimeout(gap);
    }
    const fifth = all[5] as { t: number };
    await expect(watch(page), `a press every ${gap} ms`).toHaveAttribute(
      'data-t',
      fifth.t.toFixed(3),
    );
  }
});

test('an arrow held as another window comes to the front is let go of there', async ({ page }) => {
  const all = await watchBox(page);
  await pausedAt(page, all[0]?.t as number);
  for (let n = 0; n < 12; n++) {
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(60);
  }
  await expect(page.locator('.player-passing')).toBeVisible();
  // The key's end goes to that other window: this one only hears that it isn't in front any more.
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator('.player-passing')).toHaveCount(0);
  await expect.poll(() => clock(page)).toBeGreaterThan(all[0]?.t as number);
  const there = await clock(page);
  expect(all.map((p) => p.t.toFixed(3))).toContain(there.toFixed(3));
  await page.waitForTimeout(700);
  expect(await clock(page)).toBe(there);
});

test('Tab goes round the buttons of the story, and never to the table under it', async ({
  page,
}) => {
  await watchBox(page);
  await button(page, 'Pause').click();
  const reached = new Set<string>();
  for (let n = 0; n < 25; n++) {
    await page.keyboard.press('Tab');
    reached.add(
      await page.evaluate(() => {
        const at = document.activeElement;
        if (!at || at === document.body) return 'nothing';
        return at.closest('.watch') ? 'the story' : `"${at.textContent}"`;
      }),
    );
  }
  reached.delete('nothing');
  expect([...reached]).toEqual(['the story']);
});

test('held down with the mouse it runs through the story, and lands on one photo', async ({
  page,
}) => {
  const all = await watchBox(page);
  await pausedAt(page, all[2]?.t as number);
  const box = await button(page, 'Next').boundingBox();
  await page.mouse.move((box?.x ?? 0) + 20, (box?.y ?? 0) + 20);
  await page.mouse.down();
  const seen = new Set<string | null>();
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(120);
    const print = page.locator('.player-passing .print');
    if (await print.count()) seen.add(await print.getAttribute('data-node-id'));
  }
  expect(seen.size).toBeGreaterThan(3);
  await page.mouse.up();
  await expect(page.locator('.player-passing')).toHaveCount(0);
  const landed = await clock(page);
  const i = all.findIndex((p) => Math.abs(p.t - landed) < 0.002);
  expect(i).toBeGreaterThan(5);
  // Letting go was no press of its own.
  await page.waitForTimeout(500);
  expect(await clock(page)).toBe(landed);
});

test('the new picture is only shown when its photo is there', async ({ page }) => {
  const all = await watchBox(page, { loves: 'guitar', count: 60 });
  await pausedAt(page, all[1]?.t as number);
  // Far from there, where no photo has been fetched yet.
  for (const i of [all.length - 4, 5, Math.floor(all.length / 2)]) {
    const to = all[i] as { t: number; nodeId: string };
    const before = all[i - 1] as { t: number };
    await seek(page, before.t);
    await page.evaluate((id) => {
      const w = window as unknown as { __first?: string };
      delete w.__first;
      const from = document.querySelector<HTMLElement>('.watch')?.dataset.t;
      const look = () => {
        const now = document.querySelector<HTMLElement>('.watch')?.dataset.t;
        if (now === from) return requestAnimationFrame(look);
        const photo = [
          ...document.querySelectorAll<HTMLImageElement>(`.watch [data-node-id="${id}"] img`),
        ];
        w.__first = photo.some((p) => p.complete && p.naturalWidth > 0) ? 'there' : 'missing';
      };
      requestAnimationFrame(look);
    }, to.nodeId);
    await button(page, 'Next').click();
    await expect(watch(page)).toHaveAttribute('data-t', to.t.toFixed(3));
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __first?: string }).__first))
      .toBe('there');
  }
});

test('its parts stand along the top while it is paused, and one of them is gone to', async ({
  page,
}) => {
  const all = await watchBox(page);
  const parts = page.getByRole('navigation', { name: 'Parts of the story' });
  // While it plays, nothing but what is asked for.
  await expect(button(page, 'Pause')).toBeVisible();
  await expect(parts).toHaveCount(0);
  await pausedAt(page, all[0]?.t as number);
  const names = parts.getByRole('button');
  expect(await names.count()).toBeGreaterThan(2);
  await expect(names.nth(0)).toHaveAttribute('aria-current', 'true');
  const second = (await page.evaluate(() => window.__recherishWatch?.chapterTimes[1])) as number;
  await names.nth(1).click();
  await expect(watch(page)).toHaveAttribute('data-t', second.toFixed(3));
  await page.waitForTimeout(500);
  await button(page, 'Next').click();
  const first = all.find((p) => p.t > second) as { t: number };
  await expect(watch(page)).toHaveAttribute('data-t', first.t.toFixed(3));
  await expect(names.nth(1)).toHaveAttribute('aria-current', 'true');
});

test('at the end "Back" plays the ending, or the last photo, once more', async ({ page }) => {
  const all = await watchBox(page);
  const duration = await watchDuration(page);
  await seek(page, duration);
  await expect(button(page, 'Watch again')).toBeVisible();
  await expect(button(page, 'Next')).toHaveAttribute('aria-disabled', 'true');
  await button(page, 'Back').click();
  const last = all.at(-1) as { t: number };
  await expect(watch(page)).not.toHaveAttribute('data-t', duration.toFixed(3));
  expect(await clock(page)).toBeGreaterThanOrEqual(last.t - 0.001);
  expect(await clock(page)).toBeLessThan(last.t + 3);
  await expect(button(page, 'Pause')).toBeVisible();
});

test('a home movie gone to plays from its beginning, and only that one is heard', async ({
  page,
}) => {
  await watchBox(page, { count: 14, movies: 2 });
  const movies = await page.evaluate(() => window.__recherishWatch?.movies ?? []);
  const w = movies[0] as { nodeId: string; start: number; from: number };
  const all = await photos(page);
  const i = all.findIndex((p) => p.nodeId === w.nodeId);
  await pausedAt(page, all[i - 1]?.t as number);
  await button(page, 'Play').click();
  await button(page, 'Next').click();
  const now = () =>
    page.evaluate((id) => {
      const v = document.querySelector<HTMLVideoElement>(`video[data-movie="${id}"]`);
      return {
        t: Number(document.querySelector<HTMLElement>('.watch')?.dataset.t),
        time: v?.currentTime ?? -1,
        paused: v?.paused ?? true,
        volume: v?.volume ?? 0,
        playing: [...document.querySelectorAll('video')].filter((q) => !q.paused).length,
      };
    }, w.nodeId);
  await expect.poll(async () => (await now()).paused).toBe(false);
  await expect.poll(async () => (await now()).t).toBeGreaterThan(w.start + 0.5);
  const at = await now();
  expect(Math.abs(at.time - (w.from + (at.t - w.start)))).toBeLessThan(0.3);
  expect(at.volume).toBeGreaterThan(0.5);
  expect(at.playing).toBe(1);
  // And gone from again, it is no longer heard.
  await button(page, 'Next').click();
  await expect.poll(async () => (await now()).playing).toBe(0);
});

test('the buttons go by themselves, and never lie over one another, however small the window', async ({
  page,
}) => {
  const all = await watchBox(page);
  await expect(page.locator('.player-chrome--on')).toHaveCount(1);
  await page.mouse.move(700, 300);
  await expect(page.locator('.player-chrome--on')).toHaveCount(0, { timeout: 5000 });
  for (const [width, height] of [
    [1920, 1080],
    [1024, 640],
    [820, 560],
  ] as const) {
    await page.setViewportSize({ width, height });
    await pausedAt(page, all[6]?.t as number);
    const off = await page.evaluate(() => {
      const of = (e: Element) => e.getBoundingClientRect();
      const row = document.querySelector('.player-parts') as Element;
      // The parts may be more than fit: they are cut off at the ends of their row.
      const all = [
        ...document.querySelectorAll('.watch .player-button:not(.player-part)'),
        row,
      ].map((e) => ({ what: e === row ? 'the parts' : e.textContent, r: of(e) }));
      return all.flatMap(({ what, r }, i) => [
        ...(r.left < 0 || r.right > innerWidth + 0.5 || r.top < 0 || r.bottom > innerHeight + 0.5
          ? [`${what} hangs out of the window`]
          : []),
        ...(what !== 'the parts' && r.height > 60 ? [`${what} is ${r.height} px high`] : []),
        ...all
          .slice(i + 1)
          .filter(
            (o) =>
              o.r.left < r.right - 0.5 &&
              o.r.right > r.left + 0.5 &&
              o.r.top < r.bottom - 0.5 &&
              o.r.bottom > r.top + 0.5,
          )
          .map((o) => `${what} lies over ${o.what}`),
      ]);
    });
    expect(off, `${width} × ${height}`).toEqual([]);
  }
});
