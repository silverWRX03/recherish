/**
 * A keepsake drawn by what they love: its line, its ground, whoever runs along it, what all of it is made of and the
 * colors it has. How an activity is put into a stage of their life is in levels.spec.ts.
 */
import { expect, type Page, test } from '@playwright/test';
import { FAVORITES } from '@recherish/themes';
import {
  addActivity,
  BANNED,
  backToLevels,
  chooseActivity,
  chooseTheme,
  chosenOn,
  closeLevels,
  dress,
  inStages,
  levels,
  onCard,
  openLevels,
  openStandInBox,
  pixelDiff,
  sameBox,
  seek,
  settle,
  stageOn,
  surfaceText,
  watchDuration,
} from './helpers.ts';

/** The activities of this box, each once. */
async function chosen(page: Page): Promise<string[]> {
  await openLevels(page);
  const all = await inStages(page);
  await closeLevels(page);
  return [...new Set(all.filter(Boolean))];
}

async function watch(page: Page): Promise<number> {
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(page.locator('.watch')).toBeVisible();
  return watchDuration(page);
}

/** Every place and turn on the keepsake's world, and how far the line is drawn, as it is seen. */
function world(page: Page): Promise<string> {
  return page.evaluate(() =>
    [
      ...document.querySelectorAll<HTMLElement>(
        '.show-world, .show-print, .show-runner, .show-body',
      ),
    ]
      .map((e) => e.style.transform)
      .concat(
        [...document.querySelectorAll('.show-piece path')]
          .filter((e) => getComputedStyle(e).visibility === 'visible')
          .map((e) => e.getAttribute('stroke-dasharray') ?? ''),
      )
      .join('|'),
  );
}

test('an activity is chosen for all their life, and the keepsake is drawn by it', async ({
  page,
}) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await openStandInBox(page, 40);
  expect(await chosen(page)).toEqual([]);
  await chooseActivity(page, 'Soccer');
  expect(await chosen(page)).toEqual(['Soccer']);

  const duration = await watch(page);
  expect(duration).toBeGreaterThan(60);
  await expect(page.locator('.watch .show')).toHaveCount(1);
  await seek(page, 1);
  await expect(page.locator('.show-title--opening')).toBeVisible();
  expect(await surfaceText(page)).not.toMatch(BANNED);
  expect((await page.locator('.show').innerText()).toLowerCase()).not.toContain('recherish');

  // The same moment is the same picture, whatever was shown before it.
  const t = duration * 0.31;
  await seek(page, t);
  const once = await world(page);
  await seek(page, duration * 0.8);
  expect(await world(page)).not.toBe(once);
  await seek(page, t);
  expect(await world(page)).toBe(once);

  // The last view: the whole line is drawn to its round end, with every photo of the story round it.
  await seek(page, duration - 0.5);
  const undrawn = await page
    .locator('.show-piece path:not(.show-cap)')
    .evaluateAll((all) => all.filter((e) => e.getAttribute('stroke-dasharray') !== 'none').length);
  expect(undrawn).toBe(0);
  await expect(page.locator('.show-piece .show-cap').first()).toBeAttached();
  const story = await page.evaluate(() => window.__recherishWatch?.holds.length ?? 0);
  expect(await page.locator('.show-print').count()).toBeGreaterThan(Math.max(30, story));
  expect(problems).toEqual([]);
});

test('while it is painted there are a few words, and then it begins at the very beginning', async ({
  page,
}) => {
  await openStandInBox(page, 24);
  await chooseActivity(page, 'Drum kit', 'every', { made: 'Clay' });
  // Nothing outside can look while it is painted, so the page itself writes down what it showed.
  await page.evaluate(() => {
    const seen: { words: string; show: boolean; t: number }[] = [];
    (window as unknown as { seen: typeof seen }).seen = seen;
    const look = () => {
      const player = document.querySelector<HTMLElement>('.player');
      if (player)
        seen.push({
          words: document.querySelector('.player-moment')?.textContent ?? '',
          show: document.querySelector('.show-world') !== null,
          t: Number(player.dataset.t),
        });
      if (seen.length < 60) requestAnimationFrame(look);
    };
    look();
  });
  await watch(page);
  type Seen = { words: string; show: boolean; t: number }[];
  const all = () => page.evaluate(() => (window as unknown as { seen: Seen }).seen);
  await expect.poll(async () => (await all()).length, { timeout: 40_000 }).toBe(60);
  const seen = await all();
  expect(seen[0]).toEqual({ words: 'One moment…', show: false, t: 0 });
  const first = seen.findIndex((s) => s.show);
  // The picture it opens with is the first one, however long the painting took.
  expect(seen[first]).toEqual({ words: '', show: true, t: 0 });
  expect(seen.find((s) => s.t > 0)?.t).toBeLessThan(0.5);
});

test('what they love can be made of clay or watercolor, or be the real thing', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await openStandInBox(page, 24);
  await openLevels(page);
  await addActivity(page, 'Hockey');
  await expect(chosenOn(page, 'made')).toHaveAccessibleName('Paper');
  await expect(onCard(page, 'made').getByRole('radio')).toHaveCount(4);
  await dress(page, { made: 'Clay' });
  await closeLevels(page);

  let duration = await watch(page);
  await seek(page, duration * 0.4);
  await expect(page.locator('.show')).toHaveAttribute('data-made', 'clay');
  // The same moment is the same picture, whatever was shown before it.
  const once = await world(page);
  await seek(page, duration * 0.8);
  await seek(page, duration * 0.4);
  expect(await world(page)).toBe(once);
  await page.keyboard.press('Escape');

  await openLevels(page);
  await stageOn(page, 0).click();
  await dress(page, { made: 'Watercolor' });
  await closeLevels(page);
  duration = await watch(page);
  await seek(page, duration - 0.5);
  await expect(page.locator('.show')).toHaveAttribute('data-made', 'watercolor');
  await page.keyboard.press('Escape');

  // Another one is made of the same.
  await openLevels(page);
  await addActivity(page, 'Soccer');
  await expect(chosenOn(page, 'made')).toHaveAccessibleName('Watercolor');

  // Or it is the real thing.
  await dress(page, { made: 'Real' });
  await closeLevels(page);
  duration = await watch(page);
  await expect(page.locator('.show')).toHaveAttribute('data-made', 'real');
  await seek(page, duration * 0.4);
  const real = await world(page);
  await seek(page, duration - 0.5);
  await seek(page, duration * 0.4);
  expect(await world(page)).toBe(real);
  expect(problems).toEqual([]);
});

test('each thing they love can be made of something else, in one keepsake', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await openStandInBox(page, 24, { loves: 'softball,dance,softball' });
  await openLevels(page);
  /** What the one in this stage is made of. */
  const madeIn = async (stage: number) => {
    await stageOn(page, stage).click();
    const made = await chosenOn(page, 'made').evaluate((e) => e.closest('label')?.textContent);
    await backToLevels(page);
    return made;
  };
  expect(await madeIn(0)).toBe('Paper');
  await stageOn(page, 0).click();
  await dress(page, { made: 'Clay' });
  await backToLevels(page);
  await stageOn(page, 1).click();
  await dress(page, { made: 'Real' });
  await backToLevels(page);
  // The one that comes back is the same one, and made of the same.
  expect([await madeIn(0), await madeIn(1), await madeIn(2)]).toEqual(['Clay', 'Real', 'Clay']);
  await closeLevels(page);

  const duration = await watch(page);
  const show = page.locator('.show');
  /** What draws at each moment, and what it is made of. */
  const seen = new Map<string | null, string | null>();
  for (let k = 0; k < 12; k++) {
    await seek(page, 1 + ((duration - 2) * k) / 11);
    seen.set(await show.getAttribute('data-act'), await show.getAttribute('data-made'));
  }
  expect(Object.fromEntries(seen)).toEqual({ 0: 'clay', 1: 'real', 2: 'clay' });
  // The same moment is the same picture, whatever was shown before it.
  await seek(page, duration * 0.5);
  const once = await world(page);
  await seek(page, duration - 0.5);
  await seek(page, duration * 0.5);
  expect(await world(page)).toBe(once);
  await page.keyboard.press('Escape');

  // Taken back like anything else.
  await page.keyboard.press('Control+z');
  await openLevels(page);
  expect([await madeIn(0), await madeIn(1)]).toEqual(['Clay', 'Paper']);
  expect(problems).toEqual([]);
});

/** One whose theme always had a line of its own, and the two that lay a life out another way when nothing is chosen. */
for (const theme of ['Celebration', 'Remembrance', 'Family Table'])
  test(`one stage is made of something, and the others stay the theme’s: ${theme}`, async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const problems: string[] = [];
    page.on('pageerror', (e) => problems.push(e.message));
    await sameBox(page);
    await openStandInBox(page, 24);
    await chooseTheme(page, theme);
    await openLevels(page);
    await addActivity(page, 'Soccer', 1);
    await closeLevels(page);

    /** Each stage in Watch: its ground, what it is made of, and its picture. */
    const look = async () => {
      await watch(page);
      const times = await page.evaluate(() => window.__recherishWatch?.chapterTimes ?? []);
      const seen: { ground: string; made: string; picture: Buffer }[] = [];
      for (const t of times) {
        await seek(page, t + 4);
        await settle(page);
        const { surface = '', made = '' } = await page
          .locator('.watch .show')
          .evaluate((e: HTMLElement) => ({ ...e.dataset }));
        seen.push({ ground: surface, made, picture: await page.screenshot() });
      }
      await page.keyboard.press('Escape');
      await expect(page.locator('.watch')).toHaveCount(0);
      return seen;
    };
    /** How much of the picture is another, from none of it to all. */
    const other = async (a?: { picture: Buffer }, b?: { picture: Buffer }) => {
      const { apart, total } = await pixelDiff(page, a?.picture as Buffer, b?.picture as Buffer);
      return apart / total;
    };

    const paper = await look();
    expect(paper.map((s) => s.ground === 'grass')).toEqual([false, true, false]);
    let before = paper;
    for (const [name, made] of [
      ['Clay', 'clay'],
      ['Watercolor', 'watercolor'],
    ]) {
      await openLevels(page);
      await stageOn(page, 1).click();
      await dress(page, { made: name });
      await closeLevels(page);
      const now = await look();
      // Only soccer says it, and only its stage is drawn in it.
      expect(now.map((s) => s.made === made)).toEqual([false, true, false]);
      expect(now.map((s) => s.ground)).toEqual(paper.map((s) => s.ground));
      expect(
        await other(now[1], before[1]),
        `soccer in ${name} is another picture`,
      ).toBeGreaterThan(0.2);
      for (const i of [0, 2])
        expect
          .soft(await other(now[i], paper[i]), `stage ${i + 1} beside ${name}`)
          .toBeLessThan(0.02);
      before = now;
    }
    expect(problems).toEqual([]);
  });

test('beside clay it stays day at the end on paper too', async ({ page }) => {
  await openStandInBox(page, 24, { loves: 'softball,dance' });
  await chooseTheme(page, 'Golden Hour');
  // All in paper: the sun goes on both.
  await watch(page);
  await expect(page.locator('.show-night')).not.toHaveCount(0);
  await page.keyboard.press('Escape');
  await openLevels(page);
  await stageOn(page, 1).click();
  await dress(page, { made: 'Clay' });
  await closeLevels(page);
  await watch(page);
  await expect(page.locator('.show')).toHaveCount(1);
  await expect(page.locator('.show-night')).toHaveCount(0);
});

test('jumping away while the runner goes by leaves nothing of it behind', async ({ page }) => {
  await openStandInBox(page, 24);
  await chooseActivity(page, 'Hockey');
  const duration = await watch(page);
  const near = page.locator('.show-close .show-runner');
  const gaps = await page.evaluate(() => {
    const holds = window.__recherishWatch?.holds ?? [];
    return holds.slice(1).map((b, i) => {
      const a = holds[i] as (typeof holds)[number];
      return (a.start + a.dur + b.start) / 2;
    });
  });
  const seen = () =>
    near.evaluateAll(
      (all) => all.filter((e) => getComputedStyle(e).visibility === 'visible').length,
    );
  let by = 0;
  for (const t of gaps) {
    await seek(page, t);
    if (!(await seen())) continue;
    by++;
    await seek(page, duration - 1);
    expect(await seen(), `after ${t.toFixed(1)} s`).toBe(0);
  }
  expect(by).toBeGreaterThan(1);
});

test('each stage of their life can have its own, and it can all be undone', async ({ page }) => {
  await openStandInBox(page, 40);
  await openLevels(page);
  await addActivity(page, 'Soccer', 0);
  for (const n of [1, 2]) await onCard(page, 'when').getByRole('button').nth(n).click();
  await backToLevels(page);
  await addActivity(page, 'Guitar', -1);
  await onCard(page, 'when').getByRole('button').nth(-2).click();
  await backToLevels(page);
  expect(await inStages(page)).toEqual(['Soccer', 'Soccer', 'Soccer', 'Guitar', 'Guitar']);
  await closeLevels(page);

  const duration = await watch(page);
  await seek(page, 1);
  await expect(page.locator('.show')).toHaveAttribute('data-surface', 'grass');
  await seek(page, duration - 0.5);
  await expect(page.locator('.show')).toHaveAttribute('data-surface', 'boards');
  // Without the copies that lie in the very first picture, for the graphics card.
  await expect(page.locator('.show-world .show-runner:not(.show-readied)')).toHaveCount(2);
  await page.keyboard.press('Escape');

  // One step for each stage it was put into, and there is none again.
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Undo' }).click();
  expect(await chosen(page)).toEqual([]);
});

test('they can look like themselves: colors, figure, hair and skin', async ({ page }) => {
  await openStandInBox(page, 24);
  await openLevels(page);
  // Only where somebody is drawn.
  await addActivity(page, 'Guitar', 0);
  for (const line of ['figure', 'hair', 'skin'] as const)
    await expect(onCard(page, line)).toHaveCount(0);
  await backToLevels(page);
  await addActivity(page, 'Diving');

  const drawnAs = (what: string) => levels(page).locator('.ground').locator(what);
  const blue = '#5aa9e6';
  await dress(page, { first: 'Light blue' });
  await expect(drawnAs(`stop[stop-color="${blue}"], path[fill="${blue}"]`)).not.toHaveCount(0);
  await dress(page, { skin: 'Light brown' });
  await expect(drawnAs('path[fill="#a9693f"]')).not.toHaveCount(0);
  // Another figure brings the suit of the sport, and hair that goes with it until that is chosen.
  await expect(chosenOn(page, 'figure')).toHaveText('Female');
  await dress(page, { figure: 'Male' });
  await expect(chosenOn(page, 'hair')).toHaveText('Short');
  await dress(page, { hair: 'Long', hairColor: 'Red' });
  await expect(drawnAs('path[fill="#a8431f"]')).not.toHaveCount(0);
  expect(await surfaceText(page)).not.toMatch(BANNED);
  await closeLevels(page);

  // Watch draws them just so.
  await watch(page);
  await seek(page, 6);
  const drawn = page.locator('.show-world .show-runner');
  await expect(drawn.locator('path[fill="#a9693f"]')).not.toHaveCount(0);
  await expect(drawn.locator('path[fill="#a8431f"]')).not.toHaveCount(0);
  await expect(page.locator('.show')).toHaveCount(1);
  await page.keyboard.press('Escape');

  // Each choice is one step back.
  await page.getByRole('button', { name: 'Undo' }).click();
  await openLevels(page);
  await stageOn(page, 0).click();
  await expect(chosenOn(page, 'hairColor')).toHaveAccessibleName('Paper');
  await expect(chosenOn(page, 'hair')).toHaveText('Long');
  await expect(chosenOn(page, 'skin')).toHaveAccessibleName('Light brown');
});

test('the goal stands there before anyone gets to it, and the puck is in it after', async ({
  page,
}) => {
  const hockey = FAVORITES.find((f) => f.id === 'hockey');
  const { picture = '', hit = '' } = hockey?.finish ?? {};
  const [net, puck] = [picture, hit].map((name) => hockey?.pictures[name]?.shapes[1]?.d ?? '');
  await openStandInBox(page, 24);
  await chooseActivity(page, 'Hockey');
  const duration = await watch(page);
  /** How much of it can be seen, with everything it lies in. */
  const seen = (d: string | undefined) =>
    page.locator(`.show path[d="${d}"]`).evaluate((e) => {
      let all = 1;
      for (let at: Element | null = e.parentElement; at; at = at.parentElement)
        all *= Number(getComputedStyle(at).opacity);
      return all;
    });
  await seek(page, duration - 16);
  expect(await seen(net)).toBe(1);
  expect(await seen(puck)).toBe(0);
  await seek(page, duration - 1);
  expect(await seen(net)).toBe(1);
  expect(await seen(puck)).toBe(1);
});

test('a home movie plays in its place on the line, with its own sound', async ({ page }) => {
  await openStandInBox(page, 24, { movies: 2 });
  await chooseActivity(page, 'Guitar');
  await watch(page);
  const windows = await page.evaluate(() => window.__recherishWatch?.movies ?? []);
  expect(windows).toHaveLength(2);
  for (const w of windows) {
    const mid = w.start + 1.5;
    await seek(page, mid);
    const video = page.locator(`.show [data-node-id="${w.nodeId}"] video`);
    await expect(video).toHaveCount(1);
    await expect
      .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
      .toBeCloseTo(w.from + 1.5, 1);
    expect(await video.evaluate((v: HTMLVideoElement) => v.muted)).toBe(false);
    // Big enough to see, and whole: inside the picture on every side.
    const r = await video.evaluate((v) => {
      const b = v.getBoundingClientRect();
      return { x: b.left, y: b.top, w: b.width, h: b.height, sw: innerWidth, sh: innerHeight };
    });
    expect(Math.max(r.w / r.sw, r.h / r.sh)).toBeGreaterThan(0.5);
    expect(r.x).toBeGreaterThanOrEqual(0);
    expect(r.y).toBeGreaterThanOrEqual(0);
    expect(r.x + r.w).toBeLessThanOrEqual(r.sw);
    expect(r.y + r.h).toBeLessThanOrEqual(r.sh);
  }
});

test('with nothing chosen, Celebration draws the name with its own line', async ({ page }) => {
  await openStandInBox(page, 40);
  expect(await chosen(page)).toEqual([]);
  const duration = await watch(page);
  await expect(page.locator('.watch .show')).toHaveCount(1);

  // Confetti falls as a part of the life begins, and is gone before the camera rests on a face.
  const plan = await page.evaluate(() => {
    const w = window.__recherishWatch;
    return { chapters: w?.chapterTimes ?? [], holds: (w?.holds ?? []).filter((h) => h.nodeId) };
  });
  expect(plan.chapters.length).toBeGreaterThan(1);
  const pieces = () =>
    page.locator('.air-throw').evaluateAll(
      (all) =>
        all
          .map((e) => e.getAttribute('d') ?? '')
          .join('')
          .split('M').length - 1,
    );
  for (const at of plan.chapters.slice(0, 2)) {
    await seek(page, at + 0.3);
    expect(await pieces()).toBeGreaterThan(20);
    const face = plan.holds.find((h) => h.start > at);
    await seek(page, (face?.start ?? 0) + 0.1);
    expect(await pieces()).toBe(0);
  }

  // It ends on the finished name, then offers to watch again. Under a graduate's name there may be their class, but
  // never from which year to which: that would read like a headstone.
  await seek(page, duration);
  const under = await page.locator('.show-title--years').allTextContents();
  expect(under.join(' ')).not.toMatch(/\d{4}\D+\d{4}/);
  await expect(page.getByRole('button', { name: 'Watch again' })).toBeVisible();
});

test('the whole name seen from afar is written bolder, however they got there', async ({
  page,
}) => {
  await openStandInBox(page, 12);
  await chooseActivity(page, 'Football');
  const duration = await watch(page);
  /** The colors of the strokes that are seen, each look of the line on its own. */
  const looks = () =>
    page.evaluate(() => {
      const seen = [...document.querySelectorAll<SVGElement>('.show-piece')].filter(
        (e) => getComputedStyle(e).visibility === 'visible' && e.style.opacity !== '0',
      );
      const paint = (e: Element) =>
        [...e.querySelectorAll('path:not(.show-cap)')].map((p) => p.getAttribute('stroke')).join();
      return [...new Set(seen.map(paint))].sort();
    });
  await seek(page, duration * 0.5);
  const near = await looks();
  expect(near).toHaveLength(1);
  await seek(page, duration - 0.5);
  const far = await looks();
  const end = await world(page);
  expect(far).toHaveLength(1);
  expect(far).not.toEqual(near);
  await seek(page, duration * 0.5);
  expect(await looks()).toEqual(near);
  await seek(page, duration - 0.5);
  expect(await looks()).toEqual(far);
  expect(await world(page)).toBe(end);
});

test('a big box seen whole stays within what the browser can hold', async ({ page }) => {
  // Past about 120 megapixels of layers, pieces of the picture go missing (docs/design/how-it-plays.md).
  await openStandInBox(page, 200);
  await chooseActivity(page, 'Basketball');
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
  await expect.poll(() => layers.length).toBeGreaterThan(100);
  const megapixels =
    layers.filter((l) => l.drawsContent).reduce((s, l) => s + l.width * l.height, 0) / 1e6;
  expect(megapixels).toBeLessThan(80);
});
