/**
 * The same moment is the same page, however one got there: played up to it, jumped to it, or come back from
 * later. Pixels can't say that alone, as the browser may keep a photo as sharp as it was a moment ago.
 */
import { expect, type Page, test } from '@playwright/test';
import { seek, watchDuration } from './helpers.ts';

// A graphics card paints a canvas a hair differently each time.
test.use({ launchOptions: { args: ['--use-angle=d3d11-warp'] } });

/** One thing on the page: what is said of it, and for a canvas how its picture looks from afar. */
interface Piece {
  says: string;
  ink?: number[];
}

/**
 * Everything that can be seen, piece by piece, from the back to the front. What is hidden is left out: the
 * show leaves it as it last was, and sets it anew before it is seen again.
 */
const pageNow = (page: Page): Promise<Piece[]> =>
  page.evaluate(async () => {
    const pictures = [...document.querySelectorAll<HTMLImageElement>('.watch .show img')];
    await Promise.all(pictures.map((i) => i.decode().catch(() => undefined)));
    const small = document.createElement('canvas');
    [small.width, small.height] = [24, 24];
    const g = small.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
    const inkOf = (c: HTMLCanvasElement) => {
      g.clearRect(0, 0, 24, 24);
      if (c.width && c.height) g.drawImage(c, 0, 0, 24, 24);
      // As it lies there: what is clear has no color.
      const d = g.getImageData(0, 0, 24, 24).data;
      return Array.from(d, (v, i) => (i % 4 === 3 ? v : (v * (d[i | 3] as number)) / 255));
    };
    const out: Piece[] = [];
    const depthOf = (e: Element) => Number.parseInt(getComputedStyle(e).zIndex, 10) || 0;
    const add = (e: Element, depth: number): void => {
      const all = [e, ...e.querySelectorAll('*')];
      if (all.every((q) => getComputedStyle(q).visibility === 'hidden')) return;
      if (e.hasAttribute('hidden') || getComputedStyle(e).opacity === '0') return;
      if (e.getAttribute('d') === '') return;
      const said = [...e.attributes].map(({ name, value }) => {
        if (name !== 'style') return `${name}=${value}`;
        // The order in which a style says things means nothing, and an empty one is none.
        const things = value.split(/; */).filter(Boolean).sort();
        return things.length ? `style=${things.join('; ')}` : '';
      });
      const words = e.childElementCount ? '' : (e.textContent ?? '');
      const says = `${' '.repeat(depth)}${e.tagName} ${said.filter(Boolean).sort().join(' ')} ${words}`;
      out.push(e instanceof HTMLCanvasElement ? { says, ink: inkOf(e) } : { says });
      const children = [...e.children].sort((a, b) => depthOf(a) - depthOf(b));
      for (const child of children) add(child, depth + 1);
    };
    const show = document.querySelector('.watch .show');
    if (show) add(show, 0);
    return out;
  });

/** What is on one page and not on the other, or painted otherwise (by more than rounding). */
function apart(now: Piece[], first: Piece[]): string[] {
  const off = now.flatMap(({ says, ink }, i) => {
    const was = first[i];
    if (says !== was?.says) return [`${says.slice(0, 600)}\n  was: ${was?.says.slice(0, 600)}`];
    const most = Math.max(0, ...(ink ?? []).map((v, n) => Math.abs(v - (was.ink?.[n] ?? 0))));
    return most > 6 ? [`painted otherwise, by ${most.toFixed(0)}: ${says.slice(0, 300)}`] : [];
  });
  if (now.length !== first.length) off.push(`${now.length} pieces, not ${first.length}`);
  return off.slice(0, 5);
}

const LOOKS = [
  { look: 'celebration', name: 'Celebration', box: '' },
  { look: 'party', name: 'Party', box: '' },
  { look: 'golden-hour', name: 'Golden Hour', box: '&life=couple' },
  { look: 'postcards', name: 'Postcards', box: '&life=trip' },
];

for (const { look, name, box } of LOOKS) {
  test(`the same moment is the same page, from wherever one comes: ${name}`, async ({ page }) => {
    test.setTimeout(300_000);
    await page.goto(`/?standins=24${box}`);
    await expect
      .poll(() => page.locator('.print--photo').count(), { timeout: 90_000 })
      .toBeGreaterThanOrEqual(24);
    await expect(page.getByText('Adding photos…')).toBeHidden();
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('menuitemradio', { name, exact: true }).click();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Watch', exact: true }).click();
    await expect(page.locator('.watch .show')).toHaveAttribute('data-look', look);

    const end = await watchDuration(page);
    // The opening, the first photos, the turn to another part, the pull-back, and the ending.
    const moments = [2.5, end * 0.16, end * 0.33, end * 0.48, end * 0.7, end - 9, end - 1];
    // First each is jumped to, and nothing later has been shown yet.
    const jumped: Piece[][] = [];
    for (const t of moments) {
      await seek(page, t);
      jumped.push(await pageNow(page));
      expect(jumped.at(-1)?.length).toBeGreaterThan(40);
    }
    const same = async (i: number, how: string) => {
      const t = moments[i] as number;
      const now = await pageNow(page);
      expect(apart(now, jumped[i] as Piece[]), `${how}, at ${t.toFixed(2)} s`).toEqual([]);
    };
    // Then from the end, backwards.
    await seek(page, end);
    for (let i = moments.length - 1; i >= 0; i--) {
      await seek(page, moments[i] as number);
      await same(i, 'come back to');
    }
    // And in steps, as when it is played or filmed.
    for (const [i, t] of moments.entries()) {
      for (let k = 12; k >= 0; k--) await seek(page, t - k * 0.2);
      await same(i, 'played up to');
    }
  });
}
