/**
 * Photos stay where they lie on the PC, and a box gets what its keepsake shows by itself (docs/phases/phase-photos-stay.md,
 * Decided #62). Their folder may be moved, a stick pulled out, a zip thrown away: the story plays and is saved all the
 * same, and what is added again is whole once more.
 */
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
} from 'node:fs';
import { basename, join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { BANNED, gear, surfaceText, visiblePoint } from '../e2e/helpers.ts';
import {
  added,
  copiedIn,
  copiesAll,
  drawn,
  emptyBox,
  files,
  type HomePC,
  openBox,
  PASSING,
  prints,
  read,
  test,
  whole,
} from './app.ts';
import { ffmpeg, film } from './films.ts';
import { type MadeUpFile, madeUpPhotos, zipped } from './photos.ts';

test.describe.configure({ timeout: 240_000 });
test.afterEach(() => {
  delete process.env.RECHERISH_TEST_STICK;
});

const box = (pc: HomePC) => join(pc.home, 'Recherish', 'Emma');
const words = (page: Page) => page.locator('.gentle');
const hash = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');

const all = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? all(join(folder, d.name)) : [join(folder, d.name)],
  );
/** All that must never change about the family's own files. */
const asTheyAre = (folder: string) =>
  all(folder).map((path) => [path, statSync(path).mtimeMs, hash(path)]);

/** Gone for good. Windows lets go of files a moment after the programs that used them have ended. */
const away = (path: string) => rmSync(path, { recursive: true, maxRetries: 40, retryDelay: 250 });

/** A picture of a screen starts in "Left out", so it is in the box and not in the story. */
const SCREEN = 'Screenshot_20120615-120000.png';
const onePicture = (name: string, nth: number): MadeUpFile => ({
  ...(madeUpPhotos(nth + 1)[nth] as MadeUpFile),
  name,
});
const phoneFilm = (sec: number) =>
  film(
    'VID_20090704_150000.mp4',
    sec,
    'size=640x360:rate=30',
    '-c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac',
  );

const assetOf = (pc: HomePC, called: string) => {
  const asset = read(box(pc)).assets.find((a) => a.originalName === called);
  if (!asset) throw new Error(`${called} is in the box`);
  return asset;
};
const fileOf = (pc: HomePC, called: string) => assetOf(pc, called).path.split('/').at(-1) as string;
const filesOf = (pc: HomePC) =>
  read(box(pc))
    .assets.map((a) => a.path.split('/').at(-1) as string)
    .sort();
/** All of the box but the picture of a screen. */
const storyOf = (pc: HomePC) => filesOf(pc).filter((file) => file !== fileOf(pc, SCREEN));

/** Drops a folder and waits until so many photos and movies are on the table, each with its picture. */
async function tips(page: Page, pc: HomePC, folder: string, many: number): Promise<void> {
  await pc.drops(page, folder);
  await expect(prints(page)).toHaveCount(many, { timeout: 60_000 });
  await added(page);
  await expect.poll(() => drawn(page)).toBe(many);
}

/** Takes the picture of a screen out of "Left out", and so into the story. */
async function putsBack(page: Page, pc: HomePC): Promise<void> {
  const print = page.locator(`[data-node-id="n-${assetOf(pc, SCREEN).id}"]`);
  const { x, y } = await visiblePoint(page, print);
  await page.mouse.click(x, y);
  await page.locator('.print-tools').getByRole('button', { name: 'Put back' }).click();
  await page.keyboard.press('Escape');
}

/** The next time they open it. Whatever is done in between is done with nobody looking. */
async function anotherDay(pc: HomePC, meanwhile: () => void): Promise<Page> {
  await pc.close();
  meanwhile();
  const page = await pc.open();
  await openBox(page, 'Emma');
  return page;
}

/** Presses Save & Share and one of its two cards, and waits. Gives what there is then in a folder of its own. */
async function saves(page: Page, pc: HomePC, what: RegExp, as: string): Promise<string> {
  const place = join(pc.home, '..', as);
  mkdirSync(place);
  pc.picks(place);
  await page.getByRole('button', { name: 'Save & Share', exact: true }).click();
  await page.getByRole('button', { name: what }).click();
  await expect(page.locator('.saving')).toContainText(/ is saved\./, { timeout: 500_000 });
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  return place;
}

test('photos stay in their folder, and the box gets those its story shows by itself', async ({
  pc,
}) => {
  const page = await pc.open();
  await emptyBox(page, 'Emma');
  const folder = pc.puts('Pictures of Tobias', [
    ...madeUpPhotos(5),
    phoneFilm(8),
    onePicture(SCREEN, 5),
  ]);
  const before = asTheyAre(folder);
  await tips(page, pc, folder, 7);
  expect(await copiedIn(pc, 6)).toEqual(storyOf(pc));
  // Of the one that isn't shown there is a small copy, for another PC.
  const small = () => files(box(pc), 'media', 'small');
  await expect.poll(small).toEqual([expect.stringContaining(assetOf(pc, SCREEN).id)]);

  // Put into the story, it comes in as well.
  await putsBack(page, pc);
  expect(await copiedIn(pc, 7)).toEqual(filesOf(pc));
  expect(asTheyAre(folder)).toEqual(before);
  await expect(words(page)).toHaveCount(0);
  // A box may be given away: where they lie, and so whose they are, isn't in it.
  await pc.close();
  for (const path of all(box(pc))) expect(readFileSync(path).includes('Tobias'), path).toBe(false);
});

test('their folder is moved: the story is as it was, and added again every photo is whole', async ({
  pc,
}) => {
  const first = await pc.open();
  await emptyBox(first, 'Emma');
  const folder = pc.puts('Pictures', [...madeUpPhotos(5), phoneFilm(8), onePicture(SCREEN, 5)]);
  await tips(first, pc, folder, 7);
  await copiedIn(pc, 6);
  const before = await saves(first, pc, /^Keepsake folder/, 'before');

  const moved = join(folder, '..', 'Somewhere else');
  const page = await anotherDay(pc, () => {
    renameSync(folder, moved);
    // What could still be there from before would hide what is missing.
    away(join(pc.home, 'cache'));
  });
  await expect.poll(() => drawn(page)).toBe(7);
  const after = await saves(page, pc, /^Keepsake folder/, 'after');
  const names = (place: string) => all(place).map((path) => path.slice(place.length));
  expect(names(after)).toEqual(names(before));
  // The movie's part is made anew, and isn't the same file to the last dot.
  for (const name of names(before).filter((n) => !n.endsWith('.mp4')))
    expect(hash(join(after, name)), name).toBe(hash(join(before, name)));
  await expect(words(page)).toHaveCount(0);

  // The one that wasn't in the story is nowhere now. It is told of when the story wants it, and never before.
  await putsBack(page, pc);
  await expect(words(page)).toContainText('isn’t where it was', { timeout: 30_000 });
  expect(await surfaceText(page)).not.toMatch(BANNED);
  expect(whole(pc)).toHaveLength(6);
  await pc.drops(page, moved);
  await expect(words(page)).toHaveText('Found them again.');
  expect(await copiedIn(pc, 7)).toEqual(filesOf(pc));
  await expect(prints(page)).toHaveCount(7);
  // Words wait for somebody to read them, and go by themselves then. Nothing is missing any more.
  await page.mouse.move(700, 500);
  await page.mouse.move(720, 510);
  await expect(words(page)).toHaveCount(0, { timeout: 20_000 });
});

test('their folder is moved, and the TV video is the same one', async ({ pc }, info) => {
  test.skip(!!process.env.CI, 'two whole videos take half an hour there');
  test.setTimeout(20 * 60_000);
  const first = await pc.open();
  await emptyBox(first, 'Emma');
  const folder = pc.puts('Pictures', [...madeUpPhotos(2), phoneFilm(4)]);
  await tips(first, pc, folder, 3);
  await copiedIn(pc, 3);
  const before = await saves(first, pc, /^TV video/, 'before');
  const page = await anotherDay(pc, () => {
    renameSync(folder, join(folder, '..', 'Somewhere else'));
    away(join(pc.home, 'cache'));
  });
  const after = await saves(page, pc, /^TV video/, 'after');

  const DOTS = 32 * 18;
  /** Every picture of a video, as small as a stamp. */
  const pictures = (place: string) => {
    const [video] = all(place);
    const small = ['-vf', 'scale=32:18:flags=area', '-pix_fmt', 'gray', '-f', 'rawvideo', '-'];
    return ffmpeg('-i', video as string, ...small);
  };
  const [was, is] = [pictures(before), pictures(after)];
  expect(is.length).toBe(was.length);
  expect(is.length / (DOTS * 30), 'seconds').toBeGreaterThan(10);
  let [most, at] = [0, 0];
  for (let i = 0; i < is.length; i++) {
    const apart = Math.abs((is[i] as number) - (was[i] as number));
    if (apart > most) [most, at] = [apart, Math.floor(i / DOTS)];
  }
  // What it is that differs can only be seen in the two themselves.
  if (most >= 12)
    for (const place of [before, after])
      copyFileSync(all(place)[0] as string, info.outputPath(`${basename(place)}.mp4`));
  expect(most, `picture ${at} is another one`).toBeLessThan(12);
});

test('on another PC every print is seen, and the story is sharp', async ({ pc }) => {
  const first = await pc.open();
  await emptyBox(first, 'Emma');
  const folder = pc.puts('Pictures', [...madeUpPhotos(4), onePicture(SCREEN, 4)]);
  await tips(first, pc, folder, 5);
  await copiedIn(pc, 4);
  await expect.poll(() => files(box(pc), 'media', 'small')).toHaveLength(1);
  const page = await anotherDay(pc, () => {
    // Only the box went there.
    away(folder);
    for (const name of files(pc.home).filter((f) => f !== 'Recherish')) away(join(pc.home, name));
  });
  await expect(prints(page)).toHaveCount(5);
  await expect.poll(() => drawn(page)).toBe(5);
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  // Its small copies are 480 dots wide, and the photos themselves 640.
  const widest = () =>
    page
      .locator('.watch .print img')
      .evaluateAll((all) => Math.max(0, ...all.map((i) => (i as HTMLImageElement).naturalWidth)));
  await expect.poll(widest, { timeout: 40_000 }).toBe(640);
  await page.keyboard.press('Escape');
});

for (const copied of [true, false]) {
  const answer = copied ? 'copied in, every photo' : 'left there, what the story shows';
  test(`photos on a stick are asked about: ${answer} is there when it is pulled out`, async ({
    pc,
  }) => {
    const stick = pc.puts('Stick', [...madeUpPhotos(3), onePicture(SCREEN, 3)]);
    process.env.RECHERISH_TEST_STICK = stick;
    const first = await pc.open();
    await emptyBox(first, 'Emma');
    await pc.drops(first, stick);
    const slip = first.getByRole('alertdialog');
    await expect(slip).toBeVisible();
    expect(await surfaceText(first)).not.toMatch(BANNED);
    // To leave them is the quiet one of the two, and comes first.
    await slip.getByRole('button')[copied ? 'last' : 'first']().click();
    await expect(prints(first)).toHaveCount(4, { timeout: 60_000 });
    await added(first);
    await copiedIn(pc, copied ? 4 : 3);

    const page = await anotherDay(pc, () => renameSync(stick, `${stick} at home`));
    await expect.poll(() => drawn(page)).toBe(4);
    expect(whole(pc)).toEqual(copied ? filesOf(pc) : storyOf(pc));
  });
}

test('photos in a zip stay there too, and the story is in the box before it is thrown away', async ({
  pc,
}) => {
  const first = await pc.open();
  await emptyBox(first, 'Emma');
  const inside = [...madeUpPhotos(4), phoneFilm(8), onePicture(SCREEN, 4)];
  const folder = pc.puts('Downloads', [zipped('takeout.zip', inside)]);
  const before = asTheyAre(folder);
  await tips(first, pc, folder, 6);
  expect(await copiedIn(pc, 5)).toEqual(storyOf(pc));
  expect(asTheyAre(folder)).toEqual(before);
  const page = await anotherDay(pc, () => {
    away(folder);
    away(join(pc.home, 'cache'));
  });
  await expect.poll(() => drawn(page)).toBe(6);
  await saves(page, pc, /^Keepsake folder/, 'stick');
});

test('photos dragged out of an open zip are whole in the box, though Windows clears them away', async ({
  pc,
}) => {
  const page = await pc.open();
  await emptyBox(page, 'Emma');
  const dragged = pc.puts(join(PASSING, 'Temp1_photos.zip'), [
    ...madeUpPhotos(3),
    onePicture(SCREEN, 3),
  ]);
  // With one that stays where it is among them, and nothing is asked.
  const stays = pc.puts('Pictures', [onePicture('Screenshot_20130615-120000.png', 4)]);
  await pc.drops(page, ...all(dragged), ...all(stays));
  await expect(prints(page)).toHaveCount(5, { timeout: 60_000 });
  // At once: nobody waits for the story here.
  away(dragged);
  await added(page);
  await expect.poll(() => filesOf(pc)).toHaveLength(5);
  const [one] = files(stays);
  expect(whole(pc)).toEqual(filesOf(pc).filter((file) => file !== fileOf(pc, one as string)));
  await expect.poll(() => drawn(page)).toBe(5);
});

test('whoever wants every photo in the box says so once', async ({ pc }) => {
  const page = await pc.open();
  await emptyBox(page, 'Emma');
  await tips(page, pc, pc.puts('Pictures', [...madeUpPhotos(3), onePicture(SCREEN, 3)]), 4);
  expect(await copiedIn(pc, 3)).toEqual(storyOf(pc));

  await copiesAll(page);
  // What is there already, and what comes from now on.
  expect(await copiedIn(pc, 4)).toEqual(filesOf(pc));
  const more = onePicture('Screenshot_20130615-120000.png', 4);
  await tips(page, pc, pc.puts('More', [more]), 5);
  await expect.poll(() => filesOf(pc)).toHaveLength(5);
  expect(whole(pc)).toEqual(filesOf(pc));

  const again = await anotherDay(pc, () => undefined);
  await gear(again).click();
  await again.getByRole('button', { name: 'Advanced' }).click();
  await expect(again.getByRole('menuitemcheckbox', { name: /^copy/i })).toHaveAttribute(
    'aria-checked',
    'true',
  );
});
