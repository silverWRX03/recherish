import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test as base, expect, type Locator, type Page } from '@playwright/test';
import { THEMES } from '@recherish/themes';

/**
 * What these buttons are called, said once for all tests: another name for one of them is changed here, and no
 * test fails because of it.
 */
export const SAYS = {
  shorten: 'Shorten',
  otherMoment: 'Other moment',
  wholeVideo: 'Whole video',
  soundOff: 'Sound off',
  leaveOut: 'Leave out',
  another: 'Another',
  lid: 'Name & dates',
  remove: 'Remove',
  everywhere: 'The same everywhere',
} as const;

/** What a test breaks itself says so. */
export const ON_PURPOSE = 'broken by the test';

const heard = new WeakSet<Page>();
/**
 * What nobody has caught fails the test, also where the screen looks right: a show goes on without what broke in it, and
 * nobody would hear of it.
 */
function failOnFaults(page: Page): void {
  if (heard.has(page)) return;
  heard.add(page);
  page.on('pageerror', (err) => {
    // Edge puts off telling of a size until its next picture, and calls that an error.
    if (err.message.includes('ResizeObserver') || err.message.includes(ON_PURPOSE)) return;
    throw err;
  });
}

/**
 * Opens a box of generated stand-in photos (never anyone's real photos) and waits for them. With
 * `movies`, a few stand-in home movies too, recorded in the page (as long as they last). `undated` is
 * how many old scans nobody dated, and `bundles` how many of them came together ('12,8').
 */
export async function openStandInBox(
  page: Page,
  count: number,
  { movies = 0, undated = 0, bundles = '', loves = '' } = {},
): Promise<void> {
  failOnFaults(page);
  const asked = [
    `standins=${count}`,
    movies ? `movies=${movies}` : '',
    undated ? `undated=${undated}` : '',
    bundles ? `bundles=${bundles}` : '',
    loves ? `loves=${loves}` : '',
  ];
  const address = `/?${asked.filter(Boolean).join('&')}`;
  await tipOut(page, address, count, movies);
  // On a full PC the browser may have had no turn to record anything, and the app rightly turns an empty
  // movie away. That isn't what is tried here, so it begins again with a new box.
  for (let again = 0; again < 2 && movies && (await anyTurnedAway(page, movies)); again++) {
    base.setTimeout(base.info().timeout + 60_000);
    await forgetEverything(page);
    await tipOut(page, address, count, movies);
  }
  await expect(page.locator('.print--video'), 'every stand-in movie is in the box').toHaveCount(
    movies,
  );
  await expect(page.getByRole('button', { name: 'Watch', exact: true })).toBeEnabled();
  // The camera glides over to show everything; wait until it has landed.
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const where = () => {
            const world = document.querySelector<HTMLElement>('.table-world')?.style.transform;
            return `${world}|${document.getAnimations().length}`;
          };
          const before = where();
          await new Promise((r) => setTimeout(r, 400));
          return before === where();
        }),
      { timeout: 20_000 },
    )
    .toBe(true);
}

/**
 * Puts one of the movies in `files` on the table: named as a camera names it, so that it lies in a part of the story.
 * They are made of nothing but light (`ffmpeg -f lavfi`), and get lighter from beginning to end.
 */
export async function bringMovie(
  page: Page,
  file: 'tape.mp4' | 'three-minutes.mp4',
): Promise<void> {
  const buffer = readFileSync(fileURLToPath(new URL(`./files/${file}`, import.meta.url)));
  await page
    .locator('input[type="file"]:not([webkitdirectory])')
    .setInputFiles([{ name: 'VID_20120714_101500.mp4', mimeType: 'video/mp4', buffer }]);
  await expect(page.locator('.print--video')).toHaveCount(1);
  await settle(page);
}

/** The same box every time: its name for itself and its seed are drawn by lot otherwise. Call it before the page opens. */
export const sameBox = (page: Page): Promise<unknown> =>
  page.addInitScript(() => {
    let n = 0;
    const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
    Object.defineProperty(crypto, 'randomUUID', { value: id });
    Object.defineProperty(crypto, 'getRandomValues', {
      value: (into: Uint32Array) => {
        for (let i = 0; i < into.length; i++) into[i] = 1234567 + i;
        return into;
      },
    });
  });

async function anyTurnedAway(page: Page, movies: number): Promise<boolean> {
  const there = page.locator('.print--video');
  const words = page.getByRole('status').filter({ hasText: /couldn’t be opened/ });
  await expect
    .poll(async () => (await there.count()) >= movies || (await words.count()) > 0)
    .toBe(true);
  return (await there.count()) < movies;
}

/** The boxes kept in this browser, which only this test has seen. */
async function forgetEverything(page: Page): Promise<void> {
  await page.evaluate(async () => {
    sessionStorage.clear();
    const kept = await navigator.storage.getDirectory();
    // One that is still being written to stays, and nobody minds.
    for await (const [name] of kept.entries())
      await kept.removeEntry(name, { recursive: true }).catch(() => undefined);
  });
}

/** With more prints than this in view, they are drawn as stamps (`Prints.tsx`). */
const SMALL_FROM = 700;

async function tipOut(page: Page, address: string, count: number, movies: number): Promise<void> {
  await page.goto(address);
  // The stand-ins are drawn (and movies recorded) before they are added; without a graphics card that
  // takes a while. They say so themselves once every one has been added and the sample notes are written.
  // ("Adding photos…" can come and go too quickly to be seen with a few stand-ins.)
  await expect(page.locator('html[data-stand-ins="there"]')).toBeAttached({
    timeout: 60_000 + count * 500 + (movies ? 30_000 : 0),
  });
  // Not before: an empty box shows no table, and drawing eighty photos has taken longer than any other wait here.
  await expect(page.locator('.table')).toBeVisible();
  // On a very full table each print is as small as a stamp and has no back, so no note is there to be found.
  if (count + movies <= SMALL_FROM)
    await expect.poll(() => page.locator('.back-note').count()).toBeGreaterThan(0);
  await expect(page.getByText('Adding photos…')).toBeHidden();
}

/** The gear, at the table or beside the boxes: whatever words stand on it, it is "settings" to whoever looks for that. */
export const gear = (page: Page): Locator => page.getByRole('button', { name: /\bsettings$/i });

/** How long the story is to be: a row of numbers in the gear's menu. */
export const about = (page: Page, minutes: number): Locator =>
  page.getByRole('menuitemradio', { name: `About ${minutes} minutes`, exact: true });

/** The whole way, from the table and back to it. */
export async function chooseLength(page: Page, minutes: number): Promise<void> {
  await gear(page).click();
  await about(page, minutes).click();
  await expect(about(page, minutes)).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await expect(about(page, minutes)).toHaveCount(0);
}

// ---- Reason, theme and activities ----------------------------------------------------------------

/** Whom the box is for, as it stands at the table. */
export const boxName = (page: Page): Locator => page.locator('.box-name-title');

/** The sheet with all three levels on it. Every activity there is, and the card of one, lie on the same sheet. */
export const levels = (page: Page): Locator => page.locator('.sheet');

/** Opens it from the line at the table. */
export async function openLevels(page: Page): Promise<Locator> {
  await page.locator('.box-name').click();
  await expect(levels(page).locator('[data-look]').first()).toBeVisible();
  return levels(page);
}

/** Puts it away, whatever lies on it: a card first goes back to the page it came from. */
export async function closeLevels(page: Page): Promise<void> {
  for (let i = 0; i < 2 && (await levels(page).count()); i++) await page.keyboard.press('Escape');
  await expect(levels(page)).toHaveCount(0);
}

/**
 * From a card, or from every activity there is, back to the page with all of them. By the button, not by Esc: the same
 * stage pressed again right after is half a double-click otherwise, and does nothing (`twice.ts`).
 */
export async function backToLevels(page: Page): Promise<void> {
  await levels(page).locator('.sheet-foot button').last().click();
  await expect(levels(page).locator('[data-look]').first()).toBeVisible();
}

/** A theme on that page, by its id or its name. */
export function themeOn(page: Page, which: string): Locator {
  const theme = THEMES.find((t) => t.id === which || t.name === which);
  if (!theme) throw new Error(`there is no theme ${which}`);
  return levels(page).locator(`[data-look="${theme.id}"]`);
}

/** The whole way, from the table and back to it. */
export async function chooseTheme(page: Page, which: string): Promise<void> {
  await openLevels(page);
  await themeOn(page, which).click();
  await expect(themeOn(page, which)).toHaveAttribute('aria-pressed', 'true');
  await closeLevels(page);
}

/** A stage of their life on that page: the first is 0, the last -1. */
export const stageOn = (page: Page, n: number): Locator =>
  levels(page).locator('[data-stage]').nth(n);

/** What is in each stage, as it stands on the page: the name of an activity, or nothing where the theme has it. */
export const inStages = (page: Page): Promise<string[]> =>
  levels(page)
    .locator('[data-stage]')
    .evaluateAll((all) =>
      all.map((e) =>
        e.classList.contains('stage--empty')
          ? ''
          : (e.querySelector('.stage-does')?.firstChild?.textContent ?? '').trim(),
      ),
    );

/** The lines on an activity's card. */
const CARD = {
  first: 'First color',
  second: 'Second color',
  when: 'When they did it',
  made: 'Made of',
  figure: 'Figure',
  hair: 'Hair',
  hairColor: 'Hair color',
  skin: 'Skin',
} as const;
type Line = keyof typeof CARD;

export const onCard = (page: Page, line: Line): Locator =>
  levels(page).getByRole('group', { name: CARD[line], exact: true });

/** What is chosen on a line of the card, and on "when" every stage it is in. */
export const chosenOn = (page: Page, line: Line): Locator =>
  onCard(page, line).getByRole(line === 'made' ? 'radio' : 'button', {
    ...(line === 'made' ? { checked: true } : { pressed: true }),
  });

/** Chooses on the card that lies open, one thing on a line: `{ first: 'Navy', made: 'Clay' }`. */
export async function dress(page: Page, as: Partial<Record<Line, string>>): Promise<void> {
  for (const [line, name] of Object.entries(as) as [Line, string][]) {
    await onCard(page, line)
      .getByRole(line === 'made' ? 'radio' : 'button', { name, exact: true })
      .click();
    await expect(chosenOn(page, line)).toHaveAccessibleName(name);
  }
}

/**
 * On the open page: puts an activity into one stage, or into the first and from its card into every other. What was
 * there makes room. Its card stays open.
 */
export async function addActivity(
  page: Page,
  name: string,
  stage: number | 'every' = 'every',
): Promise<void> {
  const to = stageOn(page, stage === 'every' ? 0 : stage);
  await to.click();
  const remove = levels(page).getByRole('button', { name: SAYS.remove, exact: true });
  if (await remove.count()) {
    await remove.click();
    await to.click();
  }
  await levels(page).getByRole('button', { name, exact: true }).click();
  await expect(chosenOn(page, 'when').first()).toBeVisible();
  if (stage !== 'every') return;
  const others = onCard(page, 'when').getByRole('button', { pressed: false });
  for (let left = await others.count(); left > 0; left--) {
    await others.first().click();
    await expect(others).toHaveCount(left - 1);
  }
}

/** The whole way, from the table and back to it, dressed if asked to. */
export async function chooseActivity(
  page: Page,
  name: string,
  stage: number | 'every' = 'every',
  as: Parameters<typeof dress>[1] = {},
): Promise<void> {
  await openLevels(page);
  await addActivity(page, name, stage);
  await dress(page, as);
  await closeLevels(page);
}

/** The lid of the box on the table: the name, the dates, and the way to throw it away. */
export async function openLid(page: Page): Promise<Locator> {
  await openLevels(page);
  await levels(page).getByRole('button', { name: SAYS.lid, exact: true }).click();
  await expect(page.locator('.lid')).toBeVisible();
  return page.locator('.lid');
}

/** How many pictures are still laid over what was there before them: at their very edge that can be told, by a hair. */
export const changing = () =>
  [...document.querySelectorAll('.print-photo[data-changing]')].filter((e) =>
    [...e.querySelectorAll('img')].some((i) => i.complete && i.naturalWidth > 0),
  ).length;

/** Waits until every photo on screen has loaded, the surface is painted and nothing is changing. */
export async function settle(page: Page): Promise<void> {
  await expect
    .poll(
      async () => {
        const still = await page.evaluate(async () => {
          const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
          const snap = () =>
            [...document.querySelectorAll<HTMLImageElement>('.print img')]
              .map((i) => `${i.src}:${i.complete && i.naturalWidth > 0}`)
              .join('|') +
            // The view may still be gliding somewhere.
            (document.querySelector<HTMLElement>('.table-world')?.style.transform ?? '');
          const images = [...document.querySelectorAll<HTMLImageElement>('.print img')];
          await Promise.all(images.map((i) => i.decode().catch(() => undefined)));
          const photos = document.querySelectorAll('.print--photo').length;
          const withImage = document.querySelectorAll('.print--photo img').length;
          const before = snap();
          await frame();
          await new Promise((r) => setTimeout(r, 250));
          await frame();
          const after = snap();
          const moving = document.getAnimations().some((a) => a.playState === 'running');
          const loading = (window.__recherishMedia?.pending ?? 0) > 0;
          // The wood or the paper under the photos is painted once, a moment after it first shows.
          const painting = document.querySelector('.table[data-wood="painting"]') !== null;
          if (loading || painting) return false;
          return photos === withImage && before === after && !after.includes(':false') && !moving;
        });
        return still && (await page.evaluate(changing)) === 0;
      },
      { timeout: 30_000, intervals: [100, 250, 500] },
    )
    .toBe(true);
}

/** Holds Watch at an exact moment (development builds only). */
export async function seek(page: Page, t: number): Promise<void> {
  await page.evaluate((time) => window.__recherishWatch?.seek(time), t);
  await expect(page.locator('.watch')).toHaveAttribute('data-t', t.toFixed(3));
}

export async function watchDuration(page: Page): Promise<number> {
  return page.evaluate(() => window.__recherishWatch?.duration ?? 0);
}

/** Everything seekTo decides, as drawn: the camera and each print's place, lift and turn. */
export function frameState(page: Page) {
  return page.evaluate(() => ({
    camera: document.querySelector<HTMLElement>('.watch .table-world, .watch .show-world')?.style
      .transform,
    horizon: document.querySelector<HTMLElement>('.watch .table-horizon, .watch .show-horizon')
      ?.style.opacity,
    prints: [...document.querySelectorAll<HTMLElement>('.watch .print')].map((el) => [
      el.dataset.nodeId,
      el.style.transform,
      el.closest<HTMLElement>('.show-print')?.style.transform,
      el.style.getPropertyValue('--lift'),
      el.querySelector<HTMLElement>('.print-card')?.style.transform,
      el.querySelector('img')?.getAttribute('src'),
    ]),
  }));
}

/** Reads what the app has saved. It may be writing it anew at this very moment: then once more. */
export async function whenSaved<T>(page: Page, read: () => Promise<T>): Promise<T> {
  for (let tries = 0; ; tries++) {
    try {
      return await read();
    } catch (err) {
      if (tries >= 8 || !/NotReadable|NotFound/.test(String(err))) throw err;
      await page.waitForTimeout(120);
    }
  }
}

/**
 * `test`, with one more kind of page: `still`, for a test in which not one dot may differ while a moment is held.
 * The page is the same each time, but a graphics card may round a few dots one step (of 255) up or down each
 * time it lays tilted, half-clear layers over each other. Windows' own drawing, which `still` has, doesn't:
 * docs/measurements/same-moment.md. It is slow, so only for those tests.
 */
export const test = base.extend<{ still: Page }>({
  still: async ({ playwright, channel, headless, baseURL, viewport }, use) => {
    const args = ['--use-angle=d3d11-warp'];
    const browser = await playwright.chromium.launch({ channel, headless, args });
    await use(await browser.newPage({ baseURL, viewport }));
    await browser.close();
  },
});

/** The browser may round a soft shade one step up or down (of 255) when it joins its layers. */
const ROUNDING = 2;

/**
 * Compares two screenshots inside the page: how many pixels changed at all, how many by more than
 * rounding (`apart`), and by how much at most.
 */
export function pixelDiff(page: Page, a: Buffer, b: Buffer) {
  return page.evaluate(
    async ({ one, two, rounding }) => {
      const read = async (b64: string) => {
        const blob = await (await fetch(`data:image/png;base64,${b64}`)).blob();
        const bmp = await createImageBitmap(blob);
        const ctx = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d');
        if (!ctx) throw new Error('no 2d context');
        ctx.drawImage(bmp, 0, 0);
        return ctx.getImageData(0, 0, bmp.width, bmp.height).data;
      };
      const [x, y] = await Promise.all([read(one), read(two)]);
      let changed = 0;
      let apart = 0;
      let largest = 0;
      for (let i = 0; i < x.length; i += 4) {
        const d = Math.max(
          Math.abs((x[i] as number) - (y[i] as number)),
          Math.abs((x[i + 1] as number) - (y[i + 1] as number)),
          Math.abs((x[i + 2] as number) - (y[i + 2] as number)),
        );
        if (d > 0) changed++;
        if (d > rounding) apart++;
        if (d > largest) largest = d;
      }
      return { changed, apart, largest, total: x.length / 4 };
    },
    { one: a.toString('base64'), two: b.toString('base64'), rounding: ROUNDING },
  );
}

/** One thing on the page: what is said of it, and for a canvas how its picture looks from afar. */
export interface Piece {
  says: string;
  ink?: number[];
}

/**
 * Everything that can be seen, piece by piece, from the back to the front. What is hidden is left out: the
 * show leaves it as it last was, and sets it anew before it is seen again.
 */
export const pageNow = (page: Page): Promise<Piece[]> =>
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
      // A picture that only stays until the sharper one over it is surely painted, and the word that it does.
      if (e.matches('.print-photo > :is(img, .print-cell):has(~ img)')) return;
      const said = [...e.attributes].map(({ name, value }) => {
        if (name === 'data-changing') return '';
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
export function pagesApart(now: Piece[], first: Piece[]): string[] {
  const off = now.flatMap(({ says, ink }, i) => {
    const was = first[i];
    if (says !== was?.says) return [`${says.slice(0, 600)}\n  was: ${was?.says.slice(0, 600)}`];
    const most = Math.max(0, ...(ink ?? []).map((v, n) => Math.abs(v - (was.ink?.[n] ?? 0))));
    return most > 6 ? [`painted otherwise, by ${most.toFixed(0)}: ${says.slice(0, 300)}`] : [];
  });
  if (now.length !== first.length) off.push(`${now.length} pieces, not ${first.length}`);
  return off.slice(0, 5);
}

/**
 * Holds a moment, goes to another one and comes back. All that can be seen has to be the same page then, to the
 * letter. How the browser draws that may differ by a hair, at the soft edge of a shadow or along the lines in a photo
 * that it had in another size just before: in up to 0.3 % of the dots so far, which nobody can see. Says how the two
 * pictures differ.
 */
export async function sameAgain(page: Page, t: number, away: number, { ready = settle } = {}) {
  const where = `at ${t.toFixed(2)} s`;
  const come = async (to: number) => {
    await seek(page, to);
    await ready(page);
  };
  const look = async () => ({
    pieces: await pageNow(page),
    picture: await page.screenshot(),
  });
  await come(t);
  const first = await look();
  expect(first.pieces.length, where).toBeGreaterThan(5);
  await page.waitForTimeout(250);
  const held = await pixelDiff(page, first.picture, await page.screenshot());
  expect(held.changed, `held ${where}`).toBe(0);
  await come(away);
  await come(t);
  const again = await look();
  expect(pagesApart(again.pieces, first.pieces), where).toEqual([]);
  const off = await pixelDiff(page, first.picture, again.picture);
  expect(off.apart / off.total, where).toBeLessThan(0.005);
  return off;
}

/** Every word a person can see or hear from a screen reader, plus the page title. */
export async function surfaceText(page: Page): Promise<string> {
  return page.evaluate(() => {
    const attrs = [
      ...document.querySelectorAll('[title],[aria-label],[placeholder],[alt]'),
    ].flatMap((el) =>
      ['title', 'aria-label', 'placeholder', 'alt'].map((a) => el.getAttribute(a) ?? ''),
    );
    // biome-ignore lint/performance/useDomNodeTextContent: only the text a person can see counts here.
    return [document.title, document.body.innerText, ...attrs].join('\n');
  });
}

/**
 * AGENTS.md, UI hard rule 5: none of these outside Settings → Advanced. A home movie is a "movie",
 * never its kind of file.
 */
export const BANNED =
  /\b(EXIF|HEIC|HEVC|MP4|FFmpeg|H\.?264|JSON|MCP|Proxy|CORS|Keyframes?|Shaders?|WebView|Codecs?)\b/i;

/** A point on screen where the print is on top, so a click lands on it and not on its neighbor. */
export async function visiblePoint(page: Page, print: Locator) {
  const id = await print.getAttribute('data-node-id');
  const point = await page.evaluate((wanted) => {
    const el = document.querySelector<HTMLElement>(`[data-node-id="${wanted}"]`);
    const r = el?.getBoundingClientRect();
    if (!r || r.width === 0) return null;
    for (const fy of [0.5, 0.3, 0.7, 0.15, 0.85]) {
      for (const fx of [0.5, 0.3, 0.7, 0.15, 0.85]) {
        const x = r.left + r.width * fx;
        const y = r.top + r.height * fy;
        const top = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-node-id]');
        if (top?.dataset.nodeId === wanted) return { x, y };
      }
    }
    return null;
  }, id);
  if (!point || !id) throw new Error('the print is hidden under others');
  return { id, ...point };
}
