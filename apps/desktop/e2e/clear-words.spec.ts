/**
 * On a printed map a name stands free: roads and rivers break off softly round its letters. In Postcards the
 * ground is a map like that, and each part's name is lettered on it.
 */
import { fileURLToPath } from 'node:url';
import { expect, type Page, test } from '@playwright/test';
import { openStandInBox, sameBox, seek, settle } from './helpers.ts';

type MapPaint = typeof import('../../../packages/keepsake/src/show/mapPaint.ts');

/** The yellow of a main road, whatever sun and folds have made of it: nothing else on the map comes near. */
const ROAD = { red: 205, green: 170, overBlue: 70 };

const paint = fileURLToPath(
  new URL('../../../packages/keepsake/src/show/mapPaint.ts', import.meta.url),
).replaceAll('\\', '/');

test('no road and no river runs through a name, and the rest of the map is as it was', async ({
  page,
}) => {
  await page.goto('/');
  const maps = await page.evaluate(
    async ({ path, ROAD }) => {
      const { paintMap } = (await import(/* @vite-ignore */ path)) as MapPaint;
      const [wide, high] = [9000, 260];
      const names = [2000, 4700].flatMap((y) => [3300, 5500, 7700].map((x) => ({ x, y })));
      const plain = names.map((n) => ({ ...n, w: 900, h: 130 }));
      const lettered = plain.map((n) => ({
        ...n,
        lines: [
          { through: [-900, 0, 900].map((d) => [n.x + d, n.y + (d ? 60 : 0)] as const), high },
        ],
      }));
      const far = (x: number, y: number) =>
        Math.min(
          ...names.map((n) => {
            const dx = Math.min(Math.abs(x - n.x), 900);
            return Math.hypot(Math.abs(x - n.x) - dx, y - (n.y + (60 * dx) / 900));
          }),
        );
      const read = (c: HTMLCanvasElement) =>
        (c.getContext('2d') as CanvasRenderingContext2D).getImageData(0, 0, c.width, c.height);
      return [1, 2, 3].map((seed) => {
        const [before, after] = [plain, lettered].map((words) =>
          paintMap(wide, 6, 3, seed, '#ece4c8', words, 0.12),
        ) as [ReturnType<MapPaint['paintMap']>, ReturnType<MapPaint['paintMap']>];
        const piece = { x: 3800, y: 1200, w: 4500, h: 1600 };
        const pairs = [
          { a: read(before.image), b: read(after.image), q: after.q, x: 0, y: 0 },
          {
            a: read(before.closer(piece, 0.4)),
            b: read(after.closer(piece, 0.4)),
            q: 0.4,
            ...piece,
          },
        ];
        return pairs.map(({ a, b, q, x, y }) => {
          const found = {
            roadsBefore: 0,
            roadsAfter: 0,
            waterBefore: 0,
            waterAfter: 0,
            besideBefore: 0,
            besideAfter: 0,
            elsewhere: 0,
            all: 0,
          };
          const road = ({ data }: ImageData, i: number) =>
            (data[i] as number) > ROAD.red &&
            (data[i + 1] as number) > ROAD.green &&
            (data[i] as number) - (data[i + 2] as number) > ROAD.overBlue &&
            (data[i + 3] as number) > 250;
          const water = ({ data }: ImageData, i: number) =>
            (data[i + 2] as number) - (data[i] as number) > 25 && (data[i + 3] as number) > 250;
          for (let i = 0; i < a.data.length; i += 4) {
            const p = i / 4;
            const off = far(x + (p % a.width) / q, y + Math.floor(p / a.width) / q);
            if (off < high * 0.28) {
              if (road(a, i)) found.roadsBefore++;
              if (road(b, i)) found.roadsAfter++;
              if (water(a, i)) found.waterBefore++;
              if (water(b, i)) found.waterAfter++;
            } else if (off > high * 0.85 && off < high * 1.6) {
              if (road(a, i)) found.besideBefore++;
              if (road(b, i)) found.besideAfter++;
            } else if (off > high + 560) {
              // Farther off than a lake is wide: one that would lie half under a name is left out.
              const apart = [0, 1, 2].map((c) =>
                Math.abs((a.data[i + c] as number) - (b.data[i + c] as number)),
              );
              found.all++;
              if (Math.max(...apart) > 12) found.elsewhere++;
            }
          }
          return found;
        });
      });
    },
    { path: `/@fs/${paint}`, ROAD },
  );
  // Both ran through these names before, on the map and on the pieces painted for a close look.
  for (const k of [0, 1])
    for (const what of ['roadsBefore', 'waterBefore'] as const)
      expect(
        maps.reduce((sum, m) => sum + (m[k]?.[what] ?? 0), 0),
        what,
      ).toBeGreaterThan(200);
  for (const [seed, found] of maps.entries())
    for (const m of found) {
      expect(m.roadsAfter, `map ${seed + 1}`).toBe(0);
      expect(m.waterAfter, `map ${seed + 1}`).toBe(0);
      // Close beside the letters the same roads go on, and farther off nothing has moved.
      expect(Math.abs(m.besideAfter - m.besideBefore), `map ${seed + 1}`).toBeLessThan(
        5 + m.besideBefore * 0.02,
      );
      // (The edge of a line may come out a shade apart when it is painted again: a few dots in a million.)
      expect(m.elsewhere, `map ${seed + 1}`).toBeLessThan(5 + m.all * 0.0001);
    }
});

/** Dots the yellow of a road where the letters of the names stand, with the names themselves put away. */
async function roadsBehind(page: Page): Promise<{ letters: number; roads: number }> {
  const letters = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.watch .show-title--part')]
      .filter((e) => getComputedStyle(e).visibility !== 'hidden' && Number(e.style.opacity) > 0.5)
      .flatMap((e) => [...e.querySelectorAll('i, em > span')])
      .map((e) => e.getBoundingClientRect())
      .filter((r) => r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight)
      .map(({ x, y, width, height }) => ({ x, y, w: width, h: height })),
  );
  const away = await page.addStyleTag({
    content:
      '.watch :is(.show-title,.show-print,.show-ink,.show-runner,.player-chrome){visibility:hidden!important}',
  });
  const shot = (await page.screenshot()).toString('base64');
  await away.evaluate((e) => (e as HTMLStyleElement).remove());
  const roads = await page.evaluate(
    async ({ shot, letters, ROAD }) => {
      const picture = await createImageBitmap(
        await (await fetch(`data:image/png;base64,${shot}`)).blob(),
      );
      const c = new OffscreenCanvas(picture.width, picture.height);
      const g = c.getContext('2d') as OffscreenCanvasRenderingContext2D;
      g.drawImage(picture, 0, 0);
      let n = 0;
      for (const { x, y, w, h } of letters) {
        const [x0, y0] = [Math.max(0, Math.round(x)), Math.max(0, Math.round(y + h * 0.2))];
        const wide = Math.min(innerWidth, Math.round(x + w)) - x0;
        const high = Math.min(innerHeight, Math.round(y + h * 0.8)) - y0;
        if (wide < 1 || high < 1) continue;
        const { data } = g.getImageData(x0, y0, wide, high);
        for (let i = 0; i < data.length; i += 4)
          if (
            (data[i] as number) > ROAD.red &&
            (data[i + 1] as number) > ROAD.green &&
            (data[i] as number) - (data[i + 2] as number) > ROAD.overBlue
          )
            n++;
      }
      return n;
    },
    { shot, letters, ROAD },
  );
  return { letters: letters.length, roads };
}

test('the letters of every part stand where the map was left free', async ({ page }) => {
  test.setTimeout(240_000);
  await sameBox(page);
  await openStandInBox(page, 40);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('menuitemradio', { name: 'Postcards', exact: true }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(page.locator('.watch')).toBeVisible();
  const parts = await page.evaluate(() => window.__recherishWatch?.chapterTimes ?? []);
  expect(parts.length).toBeGreaterThan(2);
  for (const [n, t] of parts.entries()) {
    await seek(page, t + 1.6);
    await settle(page);
    const { letters, roads } = await roadsBehind(page);
    expect(letters, `part ${n + 1}`).toBeGreaterThan(3);
    // Hundreds, where a road ran through; what is left is the soft end of one beside a letter.
    expect(roads, `part ${n + 1}`).toBeLessThan(12);
  }
});
