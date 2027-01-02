/**
 * Adding photos straight from the PC (Phase 2, milestone 2.3): a folder dropped as it is, with
 * everything a family's folder has in it, and nothing lost or half done however it ends.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, readdirSync, readFileSync, rmSync, statSync, truncateSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { BANNED, openLid, surfaceText } from '../e2e/helpers.ts';
import { draw } from '../src/dev/madeUp.ts';
import {
  added,
  copiedIn,
  copiesAll,
  drawn,
  emptyBox,
  files,
  type HomePC,
  newBox,
  openBox,
  originals,
  prints,
  read,
  test,
  whole,
} from './app.ts';
import {
  googleNote,
  grayPhoto,
  type MadeUpFile,
  madeUpMovie,
  madeUpPhotos,
  manyBigPhotos,
  scan,
  takenAt,
  zipped,
} from './photos.ts';

const text = (name: string, words: string): MadeUpFile => ({
  name,
  mimeType: 'text/plain',
  buffer: Buffer.from(words),
});

/**
 * Every photo and movie of a box can be had whole: from the box, or from where the family has it, with those that lie
 * in a zip there given by themselves. And the box holds no file that it doesn't know of, or half of one.
 */
function wholeBox(pc: HomePC, name = 'Emma', inZips: MadeUpFile[] = []) {
  const box = read(join(pc.home, 'Recherish', name));
  const idOf = (all: Buffer) => `a${createHash('sha256').update(all).digest('hex').slice(0, 20)}`;
  const pictures = join(pc.home, '..', 'pictures');
  const all = readdirSync(pictures, { recursive: true, withFileTypes: true });
  const here = all.filter((d) => d.isFile()).map((d) => join(d.parentPath, d.name));
  const lying = [...here.map((path) => readFileSync(path)), ...inZips.map((f) => f.buffer)];
  const there = whole(pc, name);
  expect(files(originals(pc, name)).sort()).toEqual(there);
  const named = box.assets.map((a) => a.path.split('/').at(-1));
  expect(there.filter((file) => !named.includes(file))).toEqual([]);
  const known = new Set([...lying.map(idOf), ...there.map((file) => file.split('.')[0])]);
  expect(box.assets.filter((a) => !known.has(a.id))).toEqual([]);
  return box;
}

const words = (page: Page) => page.locator('.gentle');

test('a folder full of everything is dropped, and what can be added is', async ({ pc }) => {
  const page = await pc.open();
  await emptyBox(page, 'Emma');
  const photos = madeUpPhotos(5);
  const movie = await madeUpMovie();
  const [first, ...rest] = photos as [MadeUpFile, ...MadeUpFile[]];
  const folder = pc.puts('Old photos', [
    first,
    ...rest.map((f) => ({ ...f, name: `2009/June, at the lake/${f.name}` })),
    { ...first, name: 'Copy of the first.png' },
    { ...movie, name: `Movies/${movie.name}` },
    scan('Scans/19850612_grandma.tif'),
    text('notes.txt', 'Ask June about the lake house'),
    text('desktop.ini', '[ViewState]'),
  ]);
  const before = new Map(files(folder).map((f) => [f, statSync(join(folder, f)).mtimeMs]));

  await pc.drops(page, folder);
  await expect(prints(page)).toHaveCount(7, { timeout: 40_000 });
  await added(page);
  await expect(page.locator('.print--video')).toHaveCount(1);
  await expect.poll(() => drawn(page)).toBe(7);
  await expect(words(page)).toBeHidden();
  await pc.close();

  const box = wholeBox(pc);
  expect(box.assets).toHaveLength(7);
  const video = box.assets.find((a) => a.durationSec);
  expect(video?.durationSec).toBeGreaterThan(3);
  expect([video?.width, video?.height]).toEqual([640, 360]);
  const grandma = box.assets.find((a) => a.path.endsWith('.tif'));
  expect(grandma?.capturedAt).toMatch(/^1985-06-12/);
  // The family's own files are as they were (invariant 3).
  expect(new Map(files(folder).map((f) => [f, statSync(join(folder, f)).mtimeMs]))).toEqual(before);
});

test('eighteen years of folders: the good ones come in, and one line says the rest', async ({
  pc,
}) => {
  const page = await pc.open();
  await emptyBox(page, 'Emma');
  const photos = madeUpPhotos(9);
  const called = (nth: number, name: string) => ({ ...(photos[nth] as MadeUpFile), name });
  const torn = called(5, 'Old PC/IMG_20090704_101500.png');
  const movie = await madeUpMovie();
  const folder = pc.puts('Everything', [
    takenAt('2014:09:02 08:15:00', called(0, 'Camera/DSC00001.png')),
    // Its clock was never set, and the next one's is years ahead.
    takenAt('2000:01:01 00:03:00', called(1, 'Camera/DSC00002.png')),
    takenAt('2098:07:04 10:00:00', called(2, 'Camera/DSC00003.png')),
    // Named on a Mac or a phone. Windows can only be asked for these to the letter.
    called(3, 'Christmas etc./IMG_20101225_090000.png'),
    called(4, 'From Grandma \u{1f382} 100% #1/caf\u00e9.png'),
    { ...movie, name: `Movies/${movie.name}` },
    // Thrown away on the NAS, years ago.
    called(6, '#recycle/blurry.png'),
    { ...torn, buffer: torn.buffer.subarray(0, torn.buffer.length / 2) },
    text('Old PC/empty.jpg', ''),
    text('Old PC/photo.jpg', '<!DOCTYPE html><title>Not found</title>'),
    text('Old PC/song.mp4', 'not a movie'),
    text('Old PC/Thumbs.db', 'x'),
    text('Old PC/._IMG_0001.jpg', 'x'),
    text('Camera/DSC00001.CR3', 'not yet'),
    zipped('Downloads/both.zip', [
      called(7, 'IMG_20110704_120000.png'),
      zipped('more.zip', [called(8, 'IMG_20110705_120000.png')]),
    ]),
  ]);
  const about = (name: string) => {
    const { size, mtimeMs } = statSync(join(folder, name));
    return [name, size, mtimeMs];
  };
  const before = files(folder).map(about);

  await pc.drops(page, folder);
  // The torn one, the empty one, the web page called photo.jpg, the raw one, and the zip inside a zip, which
  // counts as one.
  const said = page.getByText('\u201cmore\u201d and 5 more couldn\u2019t be opened.');
  await expect(said).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Show' }).click();
  await expect(page.locator('.gentle-names h2')).toHaveText([
    'Unpack first',
    'Couldn\u2019t be read',
    'Can\u2019t be opened',
  ]);
  const old = ['IMG_20090704_101500', 'empty', 'photo', 'song'].map((name) => `${name}Old PC`);
  await expect(page.locator('.gentle-names li')).toHaveText(['moreboth', ...old, 'DSC00001Camera']);
  await expect(prints(page)).toHaveCount(7);
  await expect.poll(() => drawn(page)).toBe(7);
  expect(await surfaceText(page)).not.toMatch(BANNED);
  await added(page);
  await pc.close();

  const { assets } = wholeBox(pc, 'Emma', [photos[7] as MadeUpFile]);
  const when = (a: (typeof assets)[number]) => [a.dateSource, a.capturedAt?.slice(0, 10)];
  // The movie was really made just now, and says so.
  const known = assets.filter((a) => a.dateSource !== 'file_date' && !a.durationSec);
  expect(Object.fromEntries(known.map((a) => [a.originalName, when(a)]))).toEqual({
    'DSC00001.png': ['exif', '2014-09-02'],
    'IMG_20101225_090000.png': ['filename', '2010-12-25'],
    'IMG_20110704_120000.png': ['filename', '2011-07-04'],
  });
  // "Not sure when", rather than the first thing in the story, or the last.
  const unsure = assets.filter((a) => a.dateSource === 'file_date').map((a) => a.originalName);
  expect(unsure.sort()).toEqual(['DSC00002.png', 'DSC00003.png', 'caf\u00e9.png']);
  expect(files(folder).map(about)).toEqual(before);
});

test('a scan is shown whole, though the window can’t open one', async ({ pc }) => {
  const page = await pc.open();
  await newBox(page, pc, 'Emma', 0, [scan('19850612_grandma.tif')]);
  const folder = join(pc.home, 'Recherish', 'Emma');
  const { projectId, assets } = read(folder);
  const working = `${assets[0]?.id}-full.jpg`;
  // It is made as soon as the story shows it.
  const cache = () => files(pc.home, 'cache', projectId);
  await expect.poll(cache, { timeout: 40_000 }).toContain(working);
  await pc.close();

  // Its small copies are gone too: all of it is made again from the scan in the box.
  rmSync(join(pc.home, 'cache', projectId), { recursive: true });
  const again = await pc.open();
  await openBox(again, 'Emma');
  await expect.poll(() => drawn(again)).toBe(1);
  await expect.poll(() => cache().length, { timeout: 40_000 }).toBe(4);
  expect(cache()).toContain(working);
});

/** The one thing the others pretend: Windows' own drag, from outside the window. */
test.describe('in sight', () => {
  test.skip(!process.env.CI, 'would take over the mouse');

  test('a folder is dragged in with the mouse', async ({ pc }) => {
    const page = await pc.open({ inSight: true });
    await emptyBox(page, 'Emma');
    const middle = await page.evaluate(() => {
      const edge = (outerWidth - innerWidth) / 2;
      const top = outerHeight - innerHeight - edge;
      const at = [screenX + edge + innerWidth / 2, screenY + top + innerHeight / 2];
      return at.map((n) => Math.round(n * devicePixelRatio));
    });
    const script = join(import.meta.dirname, 'drag.ps1');
    const how = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script];
    const folder = pc.puts('Pictures', madeUpPhotos(3));
    const said = execFileSync('powershell', [...how, folder, ...middle.map(String)], {
      windowsHide: true,
      encoding: 'utf8',
    });
    expect(said.trim()).not.toBe('None');
    await expect(prints(page)).toHaveCount(3);
  });
});

test('photos dropped on a lid wait for it: the new box that gets its name, and the one on the table', async ({
  pc,
}) => {
  const page = await pc.open();
  const [first, ...more] = madeUpPhotos(3) as [MadeUpFile, ...MadeUpFile[]];
  await page.getByRole('button', { name: 'New box' }).click();
  await page.getByLabel('Who is it for?').fill('Emma');
  await pc.drops(page, pc.puts('First', [first]));
  await expect(words(page)).toBeVisible();
  await page.getByRole('button', { name: 'Open box' }).click();
  await expect(prints(page)).toHaveCount(1, { timeout: 40_000 });
  await added(page);

  await openLid(page);
  await pc.drops(page, pc.puts('More', more));
  await expect(words(page)).toBeVisible();
  await expect(prints(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(prints(page)).toHaveCount(3, { timeout: 40_000 });
  await added(page);
  await pc.close();
  expect(wholeBox(pc).assets).toHaveLength(3);
});

test('photos already in the box are not added twice, and it says so', async ({ pc }) => {
  const page = await pc.open();
  await newBox(page, pc, 'Emma', 3);
  await pc.drops(page, pc.puts('Again', madeUpPhotos(3)));
  await expect(words(page)).toHaveText('These are already in the box.');
  await expect(prints(page)).toHaveCount(3);

  const torn = { ...(madeUpPhotos(1)[0] as MadeUpFile), name: 'IMG_20150203_101500.jpg' };
  torn.buffer = torn.buffer.subarray(0, 900);
  await pc.drops(page, pc.puts('Damaged', [torn]));
  await expect(words(page)).toContainText('“IMG_20150203_101500” couldn’t be opened.');
  await expect(prints(page)).toHaveCount(3);

  await pc.drops(page, pc.puts('Only words', [text('letter.txt', 'Dear June')]));
  await expect(words(page)).toHaveText('There are no photos in there.');
  expect(await surfaceText(page)).not.toMatch(BANNED);
});

/** Where songs go in. */
const SONGS = /For songs, press .+\./;

test('songs among the photos stay where they are, and it says where songs go in', async ({
  pc,
}) => {
  const page = await pc.open();
  await newBox(page, pc, 'Emma', 2);
  const song = text('Our song.mp3', 'only its name is looked at');
  await pc.drops(page, pc.puts('Summer', [...madeUpPhotos(3).slice(2), song]));
  await expect(words(page)).toHaveText(SONGS);
  await expect(prints(page)).toHaveCount(3);
  // A voice note from a chat is no song.
  await pc.drops(page, pc.puts('Chat', [text('PTT-20190612-WA0003.opus', 'Hello')]));
  await expect(words(page)).toHaveText('There are no photos in there.');
  await pc.drops(page, pc.puts('Music', [song, text('Another.wma', 'and this one')]));
  await expect(words(page)).toHaveText(
    new RegExp(`^There are no photos in there. ${SONGS.source}$`),
  );
  await pc.close();
  expect(wholeBox(pc).assets).toHaveLength(3);
});

test('a download is dropped as it came, in two zips', async ({ pc }) => {
  const page = await pc.open();
  await emptyBox(page, 'Emma');
  const [camera, grandma, gone, again] = madeUpPhotos(4) as [
    MadeUpFile,
    MadeUpFile,
    MadeUpFile,
    MadeUpFile,
  ];
  const movie = await madeUpMovie();
  const year = (f: MadeUpFile) => ({
    ...f,
    name: `Takeout/Google Photos/Photos from 2015/${f.name}`,
  });
  const scanned = { ...grandma, name: 'grandma.png' };
  const thrownAway = { ...gone, name: 'blurry.png' };
  const folder = pc.puts('Downloads', [
    zipped('takeout-001.zip', [camera, scanned, thrownAway, movie].map(year)),
    // What Google knows of them is in the other one: 14 June 1987, for a scan with no date.
    zipped(
      'takeout-002.zip',
      [
        googleNote(scanned.name, 550_688_400),
        googleNote(thrownAway.name, 1_434_276_000, { trashed: true }),
        again,
      ].map(year),
    ),
  ]);
  const zips = files(folder).map((name) => join(folder, name));
  await pc.drops(page, ...zips);
  await expect(prints(page)).toHaveCount(4, { timeout: 40_000 });
  await added(page);
  await expect(page.locator('.print--video')).toHaveCount(1);
  await expect.poll(() => drawn(page)).toBe(4);
  await expect(words(page)).toBeHidden();
  expect(files(folder)).toHaveLength(2);

  // One that was cut off is said, and changes nothing.
  const whole = readFileSync(zips[0] as string);
  const cut = { name: 'cut.zip', mimeType: '', buffer: whole.subarray(0, whole.length / 2) };
  await pc.drops(page, join(pc.puts('More', [cut]), 'cut.zip'));
  await expect(words(page)).toContainText('“cut” couldn’t be opened. Download it again?');
  expect(await surfaceText(page)).not.toMatch(BANNED);
  await expect(prints(page)).toHaveCount(4);
  await pc.close();

  const box = wholeBox(pc, 'Emma', [camera, scanned, movie, again]);
  expect(box.assets).toHaveLength(4);
  const old = box.assets.find((a) => a.originalName === 'grandma.png');
  expect(old).toMatchObject({ dateSource: 'manual' });
  expect(old?.capturedAt).toMatch(/^1987-06-14/);
});

test('each photo is looked at, and pictures of a screen start in "Left out"', async ({ pc }) => {
  const page = await pc.open();
  await emptyBox(page, 'Emma');
  // The same pictures the browser is tried with: what is seen in them has to be the same.
  const file = join(import.meta.dirname, '../../../fixtures/shared/seeing.json');
  const { pictures } = JSON.parse(readFileSync(file, 'utf8'));
  const known = pictures.filter((p: { width: number }) => p.width >= 480 && p.width <= 1280);
  const drawings = known.map((p: Parameters<typeof draw>[0], i: number) =>
    grayPhoto(`Aunt June/drawing ${i}.png`, draw(p)),
  );
  const screen = { boxes: 60, seed: 5, from: 20, to: 240 };
  const phone = draw({ width: 1170, height: 2532, steps: [screen] });
  const folder = pc.puts('Private things', [
    ...drawings,
    grayPhoto('IMG_0412.PNG', phone),
    grayPhoto('Lake, summer 1994/swimming.png', draw({ ...known[0], width: 700 })),
    ...madeUpPhotos(2),
  ]);
  await pc.drops(page, folder);
  await expect(words(page)).toHaveText('Screenshots are in Left out.', { timeout: 40_000 });
  await expect(page.getByText('Left out', { exact: true })).toBeVisible();
  expect(await surfaceText(page)).not.toMatch(BANNED);
  await added(page);
  await pc.close();

  const home = join(pc.home, 'Recherish', 'Emma');
  const box = wholeBox(pc);
  const of = (name: string) => box.assets.find((a) => a.originalName === name);
  known.forEach((p: { sharp: number; mark: string | null }, i: number) => {
    const { sharp, mark } = p;
    expect(of(`drawing ${i}.png`)?.look, `drawing ${i}`).toEqual({ sharp, ...(mark && { mark }) });
  });
  expect(of('IMG_0412.PNG')?.look?.screenshot).toBe(true);
  const out = box.nodes.filter((n) => n.groupId === 'g-out' && !n.id.startsWith('card-'));
  expect(out.map((n) => n.id)).toEqual([`n-${of('IMG_0412.PNG')?.id}`]);
  // The same street and the same garden, saved again and again: one stack each, the clearest on top.
  const drawn = box.nodes.filter((n) => n.kind === 'photo');
  expect(drawn).toHaveLength(known.length + 4);
  const tops: Record<string, string> = {};
  known.forEach((p: { name: string }, i: number) => {
    const top = drawn.find((n) => n.id === `n-${of(`drawing ${i}.png`)?.id}`)?.under;
    if (!top) return;
    const over = box.assets.find((a) => `n-${a.id}` === top)?.originalName;
    tops[p.name] = known[Number(over?.match(/\d+/)?.[0])]?.name;
  });
  expect(tops).toMatchObject({
    street: 'street, twice as large',
    'street, very blurred': 'street, twice as large',
    'street, on a gray day, blurred': 'street, on a gray day',
    'portrait before a soft garden, blurred': 'portrait before a soft garden',
  });
  for (const alone of ['another street', 'street, standing up', 'a snowy field', 'a dark room']) {
    expect(tops[alone]).toBeUndefined();
  }
  // The drawings came together in one folder. What it is called is nowhere in the box.
  const bundles = new Set(known.map((_: unknown, i: number) => of(`drawing ${i}.png`)?.bundle));
  expect([...bundles]).toEqual([1]);
  expect(of('IMG_0412.PNG')?.bundle).toBeUndefined();
  // One whose folder says when it was goes by that, and waits for nobody to sort it.
  expect(of('swimming.png')).toMatchObject({
    when: { days: { from: '1994-06-01', to: '1994-08-31' } },
  });
  expect(of('swimming.png')?.bundle).toBeUndefined();
  expect(readFileSync(join(home, 'project.json'), 'utf8')).not.toMatch(/June|Private|Lake/);
});

test('choosing nothing changes nothing', async ({ pc }) => {
  const page = await pc.open();
  await emptyBox(page, 'Emma');
  pc.picks();
  for (const what of ['Choose photos', 'Choose a folder']) {
    await page.getByRole('button', { name: 'Add Photos' }).click();
    await page.getByRole('button', { name: what }).click();
  }
  await expect(page.getByText('Tip your photos onto the table.')).toBeVisible();
  await expect(words(page)).toBeHidden();
  // And a few files on their own, not in a folder.
  const folder = pc.puts('A few', madeUpPhotos(3));
  pc.picks(...files(folder).map((f) => join(folder, f)));
  await page.getByRole('button', { name: 'Add Photos' }).click();
  await page.getByRole('button', { name: 'Choose photos' }).click();
  await expect(prints(page)).toHaveCount(3);
});

test('photos still online are asked about first', async ({ pc }) => {
  const page = await pc.open();
  await emptyBox(page, 'Emma');
  const folder = pc.puts('Pictures', madeUpPhotos(4));
  // Marked the way Windows marks a file whose contents are somewhere else.
  for (const name of files(folder).slice(0, 2)) {
    execFileSync('attrib', ['+O', join(folder, name)], { windowsHide: true });
  }
  await pc.drops(page, folder);
  await expect(page.getByText('2 photos are still online. Download them?')).toBeVisible();
  expect(await surfaceText(page)).not.toMatch(BANNED);
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(prints(page)).toHaveCount(2);
  await added(page);

  await pc.drops(page, folder);
  await page.getByRole('button', { name: 'Download' }).click();
  await expect(prints(page)).toHaveCount(4);
});

test('a download still online is asked about before it is opened', async ({ pc }) => {
  const page = await pc.open();
  await emptyBox(page, 'Emma');
  const folder = pc.puts('OneDrive', [zipped('Photos.zip', madeUpPhotos(2))]);
  const zip = join(folder, 'Photos.zip');
  execFileSync('attrib', ['+O', zip], { windowsHide: true });
  await pc.drops(page, zip);
  const question = page.getByText('Some of this is still online. Download it?');
  await expect(question).toBeVisible();
  expect(await surfaceText(page)).not.toMatch(BANNED);
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(question).toBeHidden();
  await added(page);
  await expect(words(page)).toBeHidden();
  await expect(prints(page)).toHaveCount(0);

  await pc.drops(page, zip);
  await page.getByRole('button', { name: 'Download' }).click();
  await expect(prints(page)).toHaveCount(2);
});

test('something very big is asked about first when everything is copied in', async ({ pc }) => {
  const page = await pc.open();
  await emptyBox(page, 'Emma');
  await copiesAll(page);
  const folder = pc.puts('Movies', [text('Wedding.mp4', 'x')]);
  const movie = join(folder, 'Wedding.mp4');
  // Six gigabytes of nothing, which take no room.
  execFileSync('fsutil', ['sparse', 'setflag', movie], { windowsHide: true });
  truncateSync(movie, 6 * 2 ** 30);
  await pc.drops(page, folder);
  await expect(page.getByText('These need about 6 GB of space.')).toBeVisible();
  await page.getByRole('button', { name: 'Not now' }).click();
  await expect(page.locator('.ask')).toBeHidden();
  await expect(page.getByText('Tip your photos onto the table.')).toBeVisible();
  expect(files(pc.home, 'Recherish', 'Emma', 'media', 'originals')).toEqual([]);
});

test('it can be stopped halfway, and what has landed stays', async ({ pc }) => {
  const page = await pc.open();
  await emptyBox(page, 'Emma');
  await pc.drops(page, pc.puts('A lot', manyBigPhotos(150)));
  await expect(page.getByText(/ of 150$/)).toBeVisible();
  await page.getByRole('button', { name: 'Stop' }).click();
  await added(page);
  const there = await prints(page).count();
  expect(there).toBeGreaterThan(0);
  expect(there).toBeLessThan(150);
  await pc.close();
  expect(wholeBox(pc).assets).toHaveLength(there);
});

test('leaving the box or closing the window stops it too, and nothing is lost', async ({ pc }) => {
  let page = await pc.open();
  const folder = pc.puts('A lot', manyBigPhotos(150));
  const underWay = async () => {
    await pc.drops(page, folder);
    await expect(page.getByText(/ of 150$/)).toBeVisible();
    await expect.poll(() => page.locator('.incoming-photo').count()).toBeGreaterThan(0);
  };
  await emptyBox(page, 'Emma');
  await underWay();
  await page.getByRole('button', { name: 'Boxes' }).click();
  await expect(page.getByRole('heading', { name: 'Your boxes' })).toBeVisible();
  // Another box is opened at once: none of Emma's photos may end up in it.
  await emptyBox(page, 'Sam');
  await underWay();
  await pc.close();

  for (const name of ['Emma', 'Sam']) {
    const { assets } = wholeBox(pc, name);
    expect(assets.length).toBeGreaterThan(0);
    expect(assets.length).toBeLessThan(150);
  }
  page = await pc.open();
  await openBox(page, 'Emma');
  await expect.poll(() => drawn(page)).toBeGreaterThan(0);
});

test('a box dropped among the boxes is copied in and opened', async ({ pc }) => {
  let page = await pc.open();
  await newBox(page, pc, 'Emma', 2);
  await copiedIn(pc, 2);
  await pc.close();
  const shelf = join(pc.home, 'Recherish');
  const stick = join(pc.home, 'USB stick', 'Emma');
  cpSync(join(shelf, 'Emma'), stick, { recursive: true });
  rmSync(join(shelf, 'Emma'), { recursive: true });
  const words_ = readFileSync(join(stick, 'project.json'), 'utf8');

  page = await pc.open();
  await expect(page.getByRole('button', { name: 'New box' })).toBeVisible();
  // Photos have no box to go in here.
  await pc.drops(page, pc.puts('Loose', madeUpPhotos(1)));
  await expect(words(page)).toHaveText('Open a box first, then drop photos there.');
  await pc.drops(page, stick);
  await expect(prints(page)).toHaveCount(2);
  await expect.poll(() => drawn(page)).toBe(2);
  expect(files(shelf)).toEqual(['Emma']);
  expect(readFileSync(join(stick, 'project.json'), 'utf8')).toBe(words_);

  // On a table, a box is not a pile of photos.
  await pc.drops(page, stick);
  await expect(words(page)).toHaveText('That’s a box. Go to Boxes and drop it there.');
  await expect(prints(page)).toHaveCount(2);
});
