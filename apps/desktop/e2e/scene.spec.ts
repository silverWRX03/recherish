/**
 * "Shorten" on the table: the strip of a home movie lies under it on the table, and what is chosen there is
 * what plays. The two-hour tape is made of nothing but light (files/tape.mp4, `ffmpeg -f lavfi`): it gets
 * lighter from beginning to end, so that every picture of it tells which moment it is from.
 */
import { expect, type Page, test } from '@playwright/test';
import {
  BANNED,
  bringMovie,
  openStandInBox,
  SAYS,
  settle,
  surfaceText,
  visiblePoint,
  whenSaved,
} from './helpers.ts';

const TAPE_SEC = 7200;

interface MovieOnTable {
  id: string;
  kind: string;
  videoPart?: { startSec: number; endSec: number };
  silent?: boolean;
}

/** The home movies as they are saved. */
const saved = (page: Page): Promise<MovieOnTable[]> =>
  whenSaved(page, () =>
    page.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      for await (const [, box] of (await root.getDirectoryHandle('boxes')).entries()) {
        if (box.kind !== 'directory') continue;
        const file = await (box as FileSystemDirectoryHandle).getFileHandle('project.json');
        const all = JSON.parse(await (await file.getFile()).text()).nodes as MovieOnTable[];
        return all.filter((n) => n.kind === 'video');
      }
      return [];
    }),
  );
const partOf = async (page: Page, id: string) =>
  (await saved(page)).find((n) => n.id === id)?.videoPart;

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const strip = (page: Page) => page.locator('.strip');
const end = (page: Page, name: 'Start' | 'End') =>
  page.getByRole('slider', { name: `${name} of the scene` });
const pictures = (page: Page) => page.locator('.strip-tile img');

/** Takes the first movie up and has its strip laid under it. Gives the print's id. */
async function chooseScene(page: Page): Promise<string> {
  const { id, x, y } = await visiblePoint(page, page.locator('.print--video').first());
  await page.mouse.click(x, y);
  await button(page, SAYS.shorten).click();
  await expect(strip(page)).toBeVisible();
  // Every picture of it is there.
  await expect
    .poll(async () => (await pictures(page).count()) - (await page.locator('.strip-tile').count()))
    .toBe(0);
  return id as string;
}

const withTape = async (page: Page) => {
  await openStandInBox(page, 12);
  await bringMovie(page, 'tape.mp4');
};

/** Where on the screen a place in the strip lies, from 0 to 1. */
async function at(page: Page, place: number) {
  const film = await page.locator('.strip-film').boundingBox();
  if (!film) throw new Error('no strip');
  return { x: film.x + film.width * place, y: film.y + film.height / 2 };
}

async function drag(page: Page, name: 'Start' | 'End', place: number, hold?: () => Promise<void>) {
  const box = await end(page, name).boundingBox();
  if (!box) throw new Error('no end');
  // Taken in the middle of its handle, it stays under the hand there.
  const off = name === 'Start' ? -box.width / 2 : box.width / 2;
  const to = await at(page, place);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + off, to.y, { steps: 8 });
  await hold?.();
  await page.mouse.up();
}

/** The movie in the hand: what is seen of it, and whether it plays. */
const playing = (page: Page, id: string) =>
  page.evaluate((wanted) => {
    const print = document.querySelector(`[data-node-id="${wanted}"]`);
    const v = print?.querySelector('video');
    if (!v) return null;
    const { currentTime: time, paused, muted } = v;
    return { time, paused, muted, seen: getComputedStyle(v).opacity !== '0' };
  }, id);

/**
 * Which moment of the tape a picture is from, by its light. A sharper one may take its place just then: the one
 * before is seen until that is there (tried in Edge), and so it is looked at again.
 */
const momentIn = (page: Page, picture: string) =>
  page.evaluate(async (wanted) => {
    for (;;) {
      const img = [...document.querySelectorAll<HTMLImageElement>(wanted)].at(-1);
      if (!img) return Number.NaN;
      const { src } = img;
      try {
        await img.decode();
      } catch (err) {
        if (img.src === src && img.isConnected) throw err;
        continue;
      }
      const ctx = new OffscreenCanvas(1, 1).getContext('2d');
      if (!ctx) return Number.NaN;
      ctx.drawImage(img, 0, 0, 1, 1);
      const light = ctx.getImageData(0, 0, 1, 1).data[1] as number;
      return (light / 1.164 + 16 - 30) * 40;
    }
  }, picture);

test('an end is dragged, the scene plays once, and one Undo takes it back', async ({ page }) => {
  await openStandInBox(page, 12, { movies: 1 });
  const id = await chooseScene(page);
  const before = await partOf(page, id);
  expect(BANNED.exec(await surfaceText(page))?.[0]).toBeUndefined();
  // The strip has its own words under it, and the print none.
  await expect(button(page, 'Show longer')).toHaveCount(0);

  await drag(page, 'End', 0.5, async () => {
    // While it is held the print shows a still, and nothing plays.
    await expect.poll(async () => (await playing(page, id))?.seen).toBe(false);
  });
  await expect.poll(async () => (await partOf(page, id))?.endSec).toBeGreaterThan(3);
  const part = await partOf(page, id);
  if (!part) throw new Error('no scene');

  // Let go, it plays from its beginning, is heard, and rests at its end.
  await expect.poll(async () => (await playing(page, id))?.seen).toBe(true);
  const now = await playing(page, id);
  expect(now).toMatchObject({ paused: false, muted: false });
  expect(now?.time).toBeLessThan(part.endSec);
  await expect.poll(async () => (await playing(page, id))?.paused, { timeout: 20_000 }).toBe(true);
  expect(Math.abs(((await playing(page, id))?.time ?? 0) - part.endSec)).toBeLessThan(0.4);
  await page.waitForTimeout(900);
  expect((await playing(page, id))?.paused).toBe(true);

  await button(page, 'Undo').click();
  await expect.poll(() => partOf(page, id)).toEqual(before);
  // The movie is still in the hand, with its strip.
  await expect(strip(page)).toBeVisible();
});

test('as short as it can be, a scene still has two ends to take hold of', async ({ page }) => {
  await withTape(page);
  const id = await chooseScene(page);
  const { x, y } = await at(page, 0.5);
  await page.mouse.click(x, y);
  await expect(end(page, 'End')).toBeVisible();
  await settle(page);
  const lasts = async () => {
    const p = await partOf(page, id);
    return Math.round(((p?.endSec ?? 0) - (p?.startSec ?? 0)) * 100) / 100;
  };
  // Its end is brought to its start, and past it: a second is left.
  await drag(page, 'End', 0.02);
  await expect.poll(lasts).toBe(1);
  await settle(page);
  const [a, b] = [await end(page, 'Start').boundingBox(), await end(page, 'End').boundingBox()];
  if (!a || !b) throw new Error('no ends');
  // Neither lies on the other, and a press on the middle of each takes that one.
  expect(a.x + a.width).toBeLessThanOrEqual(b.x + 0.5);
  for (const box of [a, b]) expect(box.width).toBeGreaterThanOrEqual(20);
  const taken = (box: typeof a) =>
    page.evaluate(
      ([px, py]) =>
        document.elementFromPoint(px, py)?.closest<HTMLElement>('[data-end]')?.dataset.end,
      [box.x + box.width / 2, box.y + box.height / 2] as const,
    );
  expect(await taken(a)).toBe('start');
  expect(await taken(b)).toBe('end');
  const film = await page.locator('.strip-film').boundingBox();
  const place = (px: number) => (px - (film?.x ?? 0)) / (film?.width ?? 1);
  await drag(page, 'Start', place(a.x) - 0.1);
  await expect.poll(lasts).toBeGreaterThan(5);
  await button(page, 'Undo').click();
  await expect.poll(lasts).toBe(1);
  await settle(page);
  await drag(page, 'End', place(b.x) + 0.1);
  await expect.poll(lasts).toBeGreaterThan(5);
});

test('the arrows move the end that has the focus, and all of it is one step', async ({ page }) => {
  await openStandInBox(page, 12, { movies: 1 });
  const id = await chooseScene(page);
  const before = await partOf(page, id);
  await drag(page, 'End', 0.6);
  await expect.poll(() => partOf(page, id)).toBeDefined();
  const dragged = await partOf(page, id);
  await end(page, 'Start').focus();
  const said = await end(page, 'Start').getAttribute('aria-valuetext');
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  await expect(end(page, 'Start')).not.toHaveAttribute('aria-valuetext', said as string);
  await expect(end(page, 'Start')).toHaveAttribute('aria-valuetext', /second/);
  // While the keys are used the print shows where the end is. Then the scene plays.
  await expect.poll(async () => (await playing(page, id))?.seen).toBe(true);
  await expect
    .poll(async () => (await partOf(page, id))?.startSec)
    .toBeCloseTo((dragged?.startSec ?? 0) + 2, 1);
  await button(page, 'Undo').click();
  await expect.poll(() => partOf(page, id)).toEqual(dragged);
  await button(page, 'Undo').click();
  await expect.poll(() => partOf(page, id)).toEqual(before);

  // Escape while an end is held lets go of it, and only the next one takes the strip away.
  const { x, y } = await at(page, 0.4);
  await drag(page, 'End', 0.9, async () => page.keyboard.press('Escape'));
  await expect.poll(() => partOf(page, id)).toEqual(before);
  await page.mouse.move(x, y);
  await expect(strip(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(strip(page)).toHaveCount(0);
  await expect(button(page, SAYS.shorten)).toBeVisible();
});

test('"Sound off", and another scene of the same movie beside the first', async ({ page }) => {
  await openStandInBox(page, 12, { movies: 1 });
  const id = await chooseScene(page);
  await drag(page, 'End', 0.4);
  await button(page, SAYS.soundOff).click();
  await expect(button(page, SAYS.soundOff)).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await playing(page, id))?.muted).toBe(true);
  await expect.poll(async () => (await saved(page))[0]?.silent).toBe(true);
  const first = await partOf(page, id);

  await button(page, 'Another scene').click();
  await expect(page.locator('.print--video')).toHaveCount(2);
  // The second one is in the hand now, with a strip of its own. What nobody is to hear may go on in it, so
  // it is silent too, until they say otherwise.
  const second = `${id}-2`;
  await expect.poll(async () => (await playing(page, second))?.muted).toBe(true);
  await expect(strip(page)).toBeVisible();
  await expect(button(page, SAYS.soundOff)).toHaveAttribute('aria-pressed', 'true');
  await button(page, SAYS.soundOff).click();
  await expect.poll(async () => (await playing(page, second))?.muted).toBe(false);
  const its = await end(page, 'End').getAttribute('aria-valuenow');
  await drag(page, 'End', 0.95);
  await expect(end(page, 'End')).not.toHaveAttribute('aria-valuenow', its as string);
  await expect
    .poll(async () => Math.round((await partOf(page, second))?.endSec ?? 0))
    .toBe(Number(await end(page, 'End').getAttribute('aria-valuenow')));
  const parts = await saved(page);
  expect(parts.map((n) => n.silent ?? false)).toEqual([true, false]);
  expect(parts.find((n) => n.id === id)?.videoPart).toEqual(first);
  const other = parts.find((n) => n.id === second)?.videoPart;
  expect(other?.startSec).toBeGreaterThanOrEqual(first?.endSec ?? Number.NaN);

  await button(page, 'Done').click();
  await expect(strip(page)).toHaveCount(0);
  await expect(page.locator('video')).toHaveCount(0);
  // Both are told in the story, each with its own part.
  await button(page, 'Watch').click();
  await expect(page.locator('.watch')).toBeVisible();
  const told = await page.evaluate(() => window.__recherishWatch?.movies ?? []);
  expect(told.map((m) => [m.nodeId, m.from, m.to])).toEqual([
    [id, first?.startSec, first?.endSec],
    [second, other?.startSec, other?.endSec],
  ]);
});

test('"Whole video" has all of it told, and pressed again the scene is back', async ({ page }) => {
  await openStandInBox(page, 12);
  await bringMovie(page, 'three-minutes.mp4');
  const id = await chooseScene(page);
  const first = await partOf(page, id);
  await button(page, SAYS.wholeVideo).click();
  await expect.poll(async () => Math.round((await partOf(page, id))?.endSec ?? 0)).toBe(180);
  await expect(button(page, SAYS.wholeVideo)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('3 minutes', { exact: true })).toBeVisible();
  await button(page, SAYS.wholeVideo).click();
  await expect.poll(() => partOf(page, id)).toEqual(first);

  // The frame is brought to a moment: as long as it was, and somewhere else.
  const place = await at(page, 0.5);
  await page.mouse.click(place.x, place.y);
  await expect.poll(async () => (await partOf(page, id))?.startSec ?? 0).toBeGreaterThan(70);
  const chosen = await partOf(page, id);
  expect((chosen?.endSec ?? 0) - (chosen?.startSec ?? 0)).toBeCloseTo(8, 1);
  await button(page, SAYS.wholeVideo).click();
  await expect.poll(async () => Math.round((await partOf(page, id))?.endSec ?? 0)).toBe(180);
  await button(page, SAYS.wholeVideo).click();
  await expect.poll(() => partOf(page, id)).toEqual(chosen);
});

test('a two-hour tape opens up around the place that is pressed', async ({ page }) => {
  await withTape(page);
  const id = await chooseScene(page);
  // All of it lies there, from the first minutes to the last, and has no ends to drag.
  await expect(end(page, 'Start')).toHaveCount(0);
  await expect(page.getByText('Press near the moment you want.')).toBeVisible();
  expect(await momentIn(page, '.strip-tile:first-child img')).toBeLessThan(TAPE_SEC * 0.12);
  expect(await momentIn(page, '.strip-tile img')).toBeGreaterThan(TAPE_SEC * 0.85);

  const place = await at(page, 0.5);
  await page.mouse.move(place.x, place.y);
  await page.mouse.down();
  // The print shows the moment under the finger.
  await expect
    .poll(() => momentIn(page, `[data-node-id="${id}"] img`))
    .toBeGreaterThan(TAPE_SEC / 2 - 400);
  expect(await momentIn(page, `[data-node-id="${id}"] img`)).toBeLessThan(TAPE_SEC / 2 + 400);
  await page.mouse.up();
  await expect(end(page, 'Start')).toBeVisible();
  await expect
    .poll(async () => Math.abs(((await partOf(page, id))?.startSec ?? 0) - TAPE_SEC / 2))
    .toBeLessThan(10);
  // Every picture is from close by now.
  await expect
    .poll(() => momentIn(page, '.strip-tile:first-child img'))
    .toBeGreaterThan(TAPE_SEC / 2 - 300);

  // An end held at the edge lets more of the movie in, up to ten minutes.
  await drag(page, 'End', 1.04, async () => {
    // Let go of any sooner, it stays as long as it is by then.
    const now = async (which: 'Start' | 'End') =>
      Number(await end(page, which).getAttribute('aria-valuenow'));
    await expect.poll(async () => (await now('End')) - (await now('Start'))).toBeGreaterThan(599);
  });
  await expect
    .poll(async () => {
      const p = await partOf(page, id);
      return Math.round((p?.endSec ?? 0) - (p?.startSec ?? 0));
    })
    .toBe(600);

  // And one press goes back to all of it.
  await button(page, SAYS.otherMoment).click();
  await expect(end(page, 'Start')).toHaveCount(0);
  await expect(page.getByText('Press near the moment you want.')).toBeVisible();
  // Taken up another time, it is opened up around its scene at once.
  await button(page, 'Done').click();
  await settle(page);
  await chooseScene(page);
  await expect(end(page, 'Start')).toBeVisible();
});
