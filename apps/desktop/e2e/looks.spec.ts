/**
 * The new choices of the three looks, in made-up looks that stand in for Celebration: each loads, plays
 * from its first moment to its last, and shows the same moment the same way.
 */
import { expect, type Page } from '@playwright/test';
import { MADE_UP } from '../../../packages/themes/test/madeUpLooks.ts';
import { openStandInBox, sameAgain, seek, test, watchDuration } from './helpers.ts';

type Which = keyof typeof MADE_UP;

/** The app with one of them in Celebration's place. */
async function dressed(page: Page, which: Which, photos = 24): Promise<string[]> {
  const wrong: string[] = [];
  page.on('pageerror', (e) => wrong.push(String(e)));
  for (const file of ['theme', 'line'] as const) {
    await page.route(`**/themes/celebration/${file}.json*`, (route) =>
      route.fulfill({
        contentType: 'text/javascript',
        body: `export default ${JSON.stringify(MADE_UP[which][file])}`,
      }),
    );
  }
  await openStandInBox(page, photos);
  return wrong;
}

async function watch(page: Page): Promise<number> {
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(page.locator('.watch .show')).toBeVisible();
  return watchDuration(page);
}

/** Megapixels of everything the browser holds as layers. */
async function layers(page: Page, look: () => Promise<void>): Promise<number> {
  const client = await page.context().newCDPSession(page);
  let all: { width: number; height: number; drawsContent: boolean }[] = [];
  client.on('LayerTree.layerTreeDidChange', (e) => {
    if (e.layers) all = e.layers;
  });
  await client.send('DOM.enable');
  await client.send('LayerTree.enable');
  await look();
  await expect.poll(() => all.length).toBeGreaterThan(20);
  return all.filter((l) => l.drawsContent).reduce((s, l) => s + l.width * l.height, 0) / 1e6;
}

for (const which of Object.keys(MADE_UP) as Which[]) {
  test(`every new choice plays, and a moment always looks the same: ${which}`, async ({
    still: page,
  }) => {
    // At GitHub it takes up to two minutes.
    test.setTimeout(300_000);
    const wrong = await dressed(page, which);
    const duration = await watch(page);
    for (const t of [1.5, duration * 0.31, duration * 0.72, duration - 6.5, duration - 0.5])
      await sameAgain(page, t, (t + duration / 2) % duration);
    expect(wrong).toEqual([]);
  });

  test(`a big box stays within what the browser can hold: ${which}`, async ({ page }) => {
    await dressed(page, which, 200);
    const duration = await watch(page);
    await seek(page, duration - 1);
    expect(await layers(page, () => seek(page, duration - 0.6))).toBeLessThan(80);
  });
}

test('a pattern all over the ground and a wide glow stay within it too, on the way', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.goto('/?standins=200&loves=esports');
  await expect(page.locator('.print--photo').first()).toBeVisible({ timeout: 90_000 });
  await expect(page.getByText('Adding photos…')).toBeHidden({ timeout: 90_000 });
  const duration = await watch(page);
  await seek(page, duration * 0.29);
  // What they love comes a moment after the photos.
  await expect(page.locator('.watch .show-glow').first()).toBeAttached();
  // Between 71 and 82, by which photos the story has: every run makes a box of its own (measured 2026-12-31).
  expect(await layers(page, () => seek(page, duration * 0.3))).toBeLessThan(85);
});

test('each part has its own ground, and all of it turns to evening at the end', async ({
  page,
}) => {
  await dressed(page, 'loud');
  const duration = await watch(page);
  const behind = () =>
    page.locator('.watch .show').evaluate((e) => getComputedStyle(e).backgroundColor);
  const seen = new Set<string>();
  for (let t = 1; t < duration - 14; t += 4) {
    await seek(page, t);
    seen.add(await behind());
  }
  expect(seen).toEqual(new Set(['rgb(240, 78, 58)', 'rgb(36, 62, 190)', 'rgb(255, 184, 32)']));
  const evening = page.locator('.watch .show-dusk-ground').first();
  await expect(evening).toBeHidden();
  await seek(page, duration - 0.5);
  await expect(evening).toHaveCSS('opacity', '1');
});

for (const look of ['Party', 'Golden Hour']) {
  test(`the torn edge between two grounds is whole in the evening, and as dark as they are: ${look}`, async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.goto('/?standins=24&loves=soccer,basketball');
    await expect(page.locator('.print--photo').first()).toBeVisible({ timeout: 90_000 });
    await expect(page.getByText('Adding photos…')).toBeHidden({ timeout: 90_000 });
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('menuitemradio', { name: look, exact: true }).click();
    await page.keyboard.press('Escape');
    const duration = await watch(page);
    // What they love comes a moment after the photos.
    const edge = page.locator('.watch .show-seam path[fill]');
    await expect(edge.first()).toBeAttached();
    await seek(page, 1);
    await expect(edge.first()).toHaveAttribute('fill', 'rgb(243,235,219)');
    await seek(page, duration - 0.5);
    const { light, over } = await edge.first().evaluate((e) => {
      const grounds = e.closest('.show-grounds') as Element;
      const all = [...grounds.children];
      const first = all.findIndex((q) => q.classList.contains('show-seam'));
      // Each ground's evening is as wide as that ground: any of them over the edge would cut it in half.
      const evenings = '.show-dusk-ground, .show-night';
      return {
        light: Math.max(...(e.getAttribute('fill')?.match(/\d+/g) ?? []).map(Number)),
        over: all.slice(first).filter((q) => q.matches(evenings)).length,
      };
    });
    expect(over).toBe(0);
    expect(light).toBeLessThan(130);
    await expect(page.locator('.watch .show-grounds > .show-night').first()).toBeVisible();
  });
}

test('each ground has its own light from the window, turning softly into the other at the torn edge', async ({
  page,
}) => {
  test.setTimeout(180_000);
  // The first part is the look's own wall, and the rest a field.
  await page.goto('/?standins=24&loves=,soccer');
  await expect(page.locator('.print--photo').first()).toBeVisible({ timeout: 90_000 });
  await expect(page.getByText('Adding photos…')).toBeHidden({ timeout: 90_000 });
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('menuitemradio', { name: 'Golden Hour', exact: true }).click();
  await page.keyboard.press('Escape');
  await watch(page);
  const edges = page.locator('.watch .show-seam path[fill]');
  await expect(edges.first()).toBeAttached();
  // Light has its place from when it is first seen.
  const parts = await page.evaluate(() => window.__recherishWatch?.chapterTimes ?? []);
  for (const t of [1, ...parts.flatMap((p) => [p + 1, p + 4])]) await seek(page, t);
  const { edge, pieces } = await page.evaluate(async () => {
    const seam = document.querySelector<SVGPathElement>('.watch .show-seam path[fill]');
    if (!seam) throw new Error('no edge');
    const { x, width } = seam.getBBox();
    /** How much greener than red a picture of the light is: leaves are on a field, and not on the wall. */
    const known = new Map<string, Promise<number>>();
    const green = (address: string) => {
      const read = async () => {
        const image = new Image();
        image.src = address;
        await image.decode();
        const g = new OffscreenCanvas(60, 50).getContext('2d') as OffscreenCanvasRenderingContext2D;
        g.drawImage(image, 0, 0, 60, 50);
        const { data } = g.getImageData(0, 0, 60, 50);
        let [more, all] = [0, 0];
        for (let i = 0; i < data.length; i += 4) {
          const there = data[i + 3] as number;
          more += ((data[i + 1] as number) - (data[i] as number)) * there;
          all += there;
        }
        return more / all;
      };
      const now = known.get(address) ?? read();
      known.set(address, now);
      return now;
    };
    const scaled = (e: HTMLElement) => new DOMMatrix(getComputedStyle(e).transform).a;
    const lights = document.querySelectorAll<HTMLElement>('.watch .show-grounds .show-sunlight');
    const all = await Promise.all(
      [...lights].map(async (e, i) => {
        const half = e.closest<HTMLElement>('.show-half-light');
        const set = /translate\((-?[\d.]+)px.*scale\(([\d.]+)\)/.exec(e.style.transform);
        const [, at = 0, k = 1] = (set ?? []).map(Number);
        // What holds a half is built smaller, and enlarged again.
        const times = half ? scaled(half) : 1;
        const from = at * times + (half?.offsetLeft ?? 0);
        const image = e.style.background.match(/url\("(.+?)"\)/)?.[1] as string;
        return {
          // The sun, and the shade of far and near leaves in it.
          sun: i % 3 === 0,
          green: await green(image),
          placed: e.style.transform !== '',
          from,
          to: from + e.offsetWidth * k * times,
          half: half && { from: half.offsetLeft, times, mask: getComputedStyle(half).maskImage },
        };
      }),
    );
    return { edge: x + width / 2, pieces: all };
  });
  // Both kinds are there, each on its own side.
  const whole = pieces.filter((p) => !p.half && p.placed);
  for (const p of whole) {
    const where = `from ${p.from.toFixed(0)} to ${p.to.toFixed(0)}, sun: ${p.sun}`;
    expect(p.from > edge || p.to < edge, `on two grounds in one piece: ${where}`).toBe(true);
    if (p.sun) continue;
    if (p.from > edge) expect(p.green, `on the field, ${where}`).toBeGreaterThan(0);
    else expect(p.green, `on the wall, ${where}`).toBeLessThan(0);
  }
  expect(whole.some((p) => p.from > edge)).toBe(true);
  expect(whole.some((p) => p.to < edge)).toBe(true);
  // Over the edge there are two, the wall's and the field's, and each goes on its own side, little by little.
  const halves = pieces.flatMap((p) => (p.half ? [{ sun: p.sun, green: p.green, ...p.half }] : []));
  const leaves = halves.filter((p) => !p.sun);
  expect(leaves.length).toBeGreaterThan(0);
  expect(leaves.filter((p) => p.green > 0).length).toBe(leaves.length / 2);
  const suns = halves.filter((p) => p.sun);
  for (let i = 0; i < suns.length; i += 2) {
    const [wall, field] = suns.slice(i, i + 2);
    expect(field?.from).toBe(wall?.from);
    expect(field?.green, 'the sun on the field').toBeGreaterThan((wall?.green ?? 0) + 10);
  }
  for (const { green, from, times, mask } of leaves) {
    const stops = [...mask.matchAll(/rgba?\(([^)]+)\) (-?[\d.]+)px/g)].map(
      ([, color = '', at]) => ({
        much: Number(color.split(',')[3] ?? 1),
        at: from + Number(at) * times,
      }),
    );
    expect(stops.map((s) => s.much)).toEqual(green > 0 ? [0, 0.7, 1] : [1, 0.7, 0]);
    expect(Math.abs((stops[1]?.at ?? 0) - edge)).toBeLessThan(40);
    expect((stops[2]?.at ?? 0) - (stops[0]?.at ?? 0)).toBeGreaterThan(150);
  }
});
