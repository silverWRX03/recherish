/**
 * The TV video (Phase 4, milestones 4b, 4c and 4e), from the button to the finished file: every picture of
 * a home movie and its sound in their places, whichever way the pictures are taken and however often it
 * plays, and finished whatever happens to the PC meanwhile.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { type Browser, chromium, expect, type Page } from '@playwright/test';
import { type Plays, toVideo, type Video } from '@recherish/keepsake/video';
import { parseProject } from '@recherish/schema';
import { favoritesOf, layoutKeepsake, themeFor } from '@recherish/themes';
import { added, emptyBox, files, type HomePC, openBox, prints, test } from './app.ts';
import { BEEP, COLORS, counted, ffmpeg, numberOf } from './films.ts';
import { madeUpPhotos } from './photos.ts';

// GitHub's machines have no graphics card, and take ten times as long for a picture.
const PATIENCE = process.env.CI ? 600_000 : 240_000;
test.describe.configure({ timeout: PATIENCE });
/** Until the first piece is there: the window has to open, and both ways are held side by side. */
const FIRST_PIECE = { timeout: PATIENCE / 3, intervals: [100] };

type Asking = {
  __TAURI_INTERNALS__: {
    invoke<T>(command: string, what?: unknown): Promise<T>;
    transformCallback(hear: () => void): number;
  };
};

interface Asked {
  id: string;
  name: string;
  /** The same letters only for the same story. */
  story: string;
  video: Video;
  plays: Plays;
  /** To the place that was chosen last time. */
  again: boolean;
}

/** Asks the app itself, past the button. */
const makeVideo = (page: Page, asked: Asked) =>
  page.evaluate(async (what) => {
    const { invoke, transformCallback } = (window as unknown as Asking).__TAURI_INTERNALS__;
    const tell = `__CHANNEL__:${transformCallback(() => undefined)}`;
    const answer = invoke<boolean>('make_video', { ...what, tell });
    return answer.catch((e: { kind: string; more: string }) => ({ trouble: e }));
  }, asked);

/** Anything else the page may ask it. */
const ask = <T>(page: Page, command: string, what: object = {}) =>
  page.evaluate(
    ([command, what]) =>
      (window as unknown as Asking).__TAURI_INTERNALS__.invoke<T>(command, what) as Promise<T>,
    [command, what] as const,
  );

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const line = (page: Page) => page.getByRole('status');
const slip = (page: Page, words: string) => page.getByRole('alertdialog', { name: words });
const CLOSING = 'The video isn’t finished.';
const OPENING = 'Finish the video?';

async function presses(page: Page, name: string | RegExp = /^TV video/) {
  await button(page, 'Save & Share').click();
  await page.getByRole('button', { name }).click();
}

/** Back to the boxes, and into this one again. */
async function opensAgain(page: Page) {
  await button(page, 'Boxes').click();
  await openBox(page, 'Emma');
}

/** A box with photos and one counted movie, and an empty folder to put videos in. */
async function boxWithMovie(pc: HomePC, photos: number) {
  const app = await pc.open();
  await emptyBox(app, 'Emma');
  const movie = counted('VID_20090704_150000.mp4', 3);
  await pc.drops(app, pc.puts('Pictures', [...madeUpPhotos(photos), movie]));
  await expect(prints(app)).toHaveCount(photos + 1, { timeout: 90_000 });
  await added(app);
  const place = join(pc.home, '..', 'videos');
  mkdirSync(place);
  pc.picks(place);
  return { app, place };
}

/** The video of the box, as the app would ask for it. */
function videoOf(pc: HomePC, look?: string, favorite?: string): Asked {
  const path = join(pc.home, 'Recherish', 'Emma', 'project.json');
  const read = parseProject(JSON.parse(readFileSync(path, 'utf8')));
  if (!read.ok) throw new Error('the box can be read');
  const { project } = read;
  if (look) project.theme.themeId = look;
  if (favorite) project.theme.favoriteId = favorite;
  const favoriteFor = favoritesOf(project);
  const theme = themeFor(project.theme.themeId);
  const keepsake = layoutKeepsake(project, theme, favoriteFor ? { favoriteFor } : {});
  const story = [look, favorite].join(' ');
  const video = toVideo(keepsake);
  return { id: project.projectId, name: 'Emma', story, video, plays: 'once', again: false };
}

/** Only the part around its movie: a machine without a graphics card takes half a second for a picture. */
function aroundMovie(pc: HomePC): Asked & { first: number; last: number } {
  const asked = videoOf(pc);
  const [movie] = asked.video.movies;
  if (!movie) throw new Error('the movie is in the story');
  const first = Math.floor(movie.start * 30) - 10;
  const last = Math.ceil((movie.start + movie.lasts) * 30) + 10;
  return { ...asked, video: { ...asked.video, first, pictures: last }, first, last };
}

/** What there is of a video that isn't finished (`pieces.rs`). */
function unfinished(pc: HomePC, id: string) {
  const folder = join(pc.home, 'cache', id, 'filming');
  const name = (n: number) => `piece-${String(n).padStart(3, '0')}.ts`;
  return {
    folder,
    has: (n: number) => existsSync(join(folder, name(n))),
    pieces: () => files(folder).filter((f) => /^piece-\d+\.ts$/.test(f)),
    /** When piece `n` was written. Made again, it says another time. */
    madeAt: (n: number) => statSync(join(folder, name(n))).mtimeMs,
  };
}

function probe(path: string) {
  const how = ['-v', 'error', '-of', 'json', '-show_streams', '-show_format', '-count_packets'];
  const said = execFileSync(resolve('ffmpeg/built/ffprobe.exe'), [...how, path], {
    windowsHide: true,
    encoding: 'utf8',
  });
  return JSON.parse(said);
}

/** So many pictures, and each a thirtieth of a second after the one before, from the very beginning. */
function runsEvenly(path: string, pictures: number) {
  const how = ['-v', 'error', '-of', 'json', '-select_streams', 'v', '-show_streams'];
  const said = execFileSync(
    resolve('ffmpeg/built/ffprobe.exe'),
    [...how, '-show_entries', 'packet=pts', path],
    { windowsHide: true, encoding: 'utf8', maxBuffer: 2 ** 28 },
  );
  const { packets, streams } = JSON.parse(said) as {
    packets: { pts: number }[];
    streams: { time_base: string }[];
  };
  const thirtieth = Number(streams[0]?.time_base.split('/')[1]) / 30;
  const shown = packets.map((p) => p.pts / thirtieth).sort((a, b) => a - b);
  expect(shown).toEqual(Array.from({ length: pictures }, (_, n) => n));
}

/** The color in the middle of every picture. */
function middles(path: string): Buffer[] {
  const middle = 'crop=32:32,scale=1:1:flags=area';
  const colors = ffmpeg('-i', path, '-vf', middle, '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-');
  return Array.from({ length: colors.length / 3 }, (_, n) => colors.subarray(n * 3, n * 3 + 3));
}

/**
 * Every picture of the counted movie is the right one, and each of its beeps in its place, in each of so many
 * `rounds`.
 */
function showsMovie(path: string, { video: { first, pictures, rest, movies } }: Asked, rounds = 1) {
  const [movie] = movies;
  if (!movie) throw new Error('the movie is in the story');
  // The camera rests on the movie while it plays, so the middle of the picture is in it.
  const shown = middles(path).map(numberOf);
  const round = pictures + rest - first;
  const begins = Array.from({ length: rounds }, (_, n) => n * round);
  for (const begin of begins) {
    const from = Math.ceil(movie.start * 30) - first;
    const to = Math.floor((movie.start + movie.lasts) * 30) - first;
    const there = shown.slice(begin + from, begin + to);
    const right = there.map((_, n) => {
      const at = movie.from + (first + from + n) / 30 - movie.start;
      return Math.floor(at * 30 + 1e-6) % COLORS;
    });
    expect(there).toEqual(right);
  }

  // Each beep begins where the movie's whole second does, as loud as in the movie.
  const sound = ffmpeg('-i', path, '-map', '0:a', '-ac', '1', '-f', 'f32le', '-');
  const heard = new Float32Array(sound.buffer.slice(sound.byteOffset), 0, sound.length >> 2);
  const beeps: number[] = [];
  for (let i = 0; i < heard.length; i++) {
    if (Math.abs(heard[i] ?? 0) < BEEP.loud / 5) continue;
    beeps.push(i / 48000);
    i += 24000;
  }
  expect(beeps).toHaveLength(3 * rounds);
  for (const [n, at] of beeps.entries()) {
    const begin = (Math.floor(n / 3) * round - first) / 30;
    expect(Math.abs(at - (begin + movie.start + (n % 3) - movie.from))).toBeLessThan(0.012);
    const beep = heard.subarray((at + 0.02) * 48000, (at + 0.08) * 48000);
    const loud = Math.sqrt((beep.reduce((sum, v) => sum + v * v, 0) / beep.length) * 2);
    expect(Math.abs(20 * Math.log10(loud / BEEP.loud))).toBeLessThan(1);
  }
}

/** What the app tells Edge about the window that draws, as `window.rs` has it, and a way to look in. */
const LOOKING_IN = (port: number, more = '') =>
  `--remote-debugging-port=${port} --force-device-scale-factor=1 ${more} \
--disable-features=SkiaGraphite,CalculateNativeWinOcclusion,msWebOOUI,msPdfOOUI,msSmartScreenProtection \
--autoplay-policy=no-user-gesture-required --disable-backgrounding-occluded-windows \
--disable-renderer-backgrounding`;
/** As before Edge 157, which had no such thing. */
const CANT_DRAW_PAGES = '--disable-blink-features=CanvasDrawElement';

/** The window that draws, once it is there. */
async function lookIn(port: number): Promise<{ film: Browser; page: Page }> {
  let film: Browser | undefined;
  await expect(async () => {
    film = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 2000 });
  }).toPass({ timeout: 60_000 }); // On a busy PC the window may take its time.
  const page = film?.contexts()[0]?.pages()[0];
  if (!film || !page) throw new Error('the window that draws has a page');
  return { film, page };
}

/** So many pictures are in a piece, instead of a minute's worth. */
const pieceOf = (pictures: number) => {
  process.env.RECHERISH_TEST_PIECE = String(pictures);
};

test.afterEach(() => {
  delete process.env.RECHERISH_TEST_HOUR;
  delete process.env.RECHERISH_TEST_FILM;
  delete process.env.RECHERISH_TEST_PIECE;
});

for (const way of ['faster', 'slower']) {
  test(`a home movie's pictures and sound are in their places, the ${way} way`, async ({ pc }) => {
    process.env.RECHERISH_TEST_FILM = LOOKING_IN(0, way === 'slower' ? CANT_DRAW_PAGES : '');
    const { app, place } = await boxWithMovie(pc, 1);
    const { first, last, ...asked } = aroundMovie(pc);
    const began = Date.now();
    expect(await makeVideo(app, asked)).toBe(true);
    console.log(`${way}: ${last - first} pictures in ${(Date.now() - began) / 1000} s`);
    const made = join(place, 'Emma.mp4');
    runsEvenly(made, last - first);
    showsMovie(made, asked);
  });
}

test('every look comes out right the faster way', async ({ pc }) => {
  const port = await freePort();
  process.env.RECHERISH_TEST_FILM = LOOKING_IN(port);
  const { app } = await boxWithMovie(pc, 4);
  const looks = [['celebration'], ['family-table'], ['remembrance'], ['celebration', 'soccer']];
  for (const [look, favorite] of looks) {
    const asked = videoOf(pc, look, favorite);
    asked.video.pictures = 20;
    const making = makeVideo(app, asked);
    const { film, page } = await lookIn(port);
    const compared = await page.waitForSelector('html[data-apart]', { state: 'attached' });
    const apart = Number(await compared.getAttribute('data-apart'));
    // Where the page is once a way is chosen: in the canvas, or by itself.
    await page.waitForSelector('canvas .film-stage', { state: 'attached', timeout: 5000 });
    console.log(look, favorite ?? '', apart);
    expect(await making).toBe(true);
    await film.close().catch(() => undefined);
    expect(apart).toBeLessThan(25);
  }
});

test('ended in Task Manager, and the PC asleep, it still comes out whole', async ({ pc }) => {
  const port = await freePort();
  process.env.RECHERISH_TEST_FILM = LOOKING_IN(port);
  // Five pieces, with every seam and both breaks while the movie plays.
  pieceOf(22);
  const { app, place } = await boxWithMovie(pc, 1);
  const { first, last, ...asked } = aroundMovie(pc);
  const { id, story } = asked;
  const there = unfinished(pc, id);
  const cutOff = makeVideo(app, asked).catch(() => 'cut off');
  await expect.poll(() => there.has(1), FIRST_PIECE).toBe(true);
  await pc.endsByForce();
  expect(await cutOff).toBe('cut off');
  expect(files(place)).toEqual([]);
  const kept = there.pieces().length;
  expect(kept).toBeLessThan(4);
  const before = [0, 1].map(there.madeAt);

  const again = await pc.open();
  expect(await ask(again, 'unfinished_video', { id })).toBe('once');
  expect(await ask(again, 'unfinished_video', { id, story })).toBe('once');
  // The place isn't asked for again: this one would be the wrong one.
  pc.picks(join(place, '..'));
  const making = makeVideo(again, { ...asked, again: true });
  const { film, page } = await lookIn(port);
  const early = new Promise<boolean>((closed) => page.once('close', () => closed(!there.has(4))));
  await expect.poll(() => there.has(kept), FIRST_PIECE).toBe(true);
  // After a sleep the window that draws is not to be trusted: another one takes its place.
  await ask(again, 'pretend_to_sleep');
  expect([0, 1].map(there.madeAt)).toEqual(before);
  expect(await early).toBe(true);
  expect(await making).toBe(true);
  await film.close().catch(() => undefined);

  expect(files(place)).toEqual(['Emma.mp4']);
  expect(existsSync(there.folder)).toBe(false);
  expect(await ask(again, 'unfinished_video', { id })).toBe(null);
  const made = join(place, 'Emma.mp4');
  runsEvenly(made, last - first);
  showsMovie(made, asked);
});

test('for about an hour it goes round and round, from the pieces there are', async ({ pc }) => {
  pieceOf(40);
  const { place } = await boxWithMovie(pc, 1);
  const { first, last, ...asked } = aroundMovie(pc);
  const { id, story, video } = asked;
  // All of the rest would take two minutes there. This is as far as the last picture standing still.
  if (process.env.CI) video.rest = 20;
  const round = last - first + video.rest;
  // Three rounds and the two rests between them, but not a fourth. The app hears of it when it is opened.
  process.env.RECHERISH_TEST_HOUR = String(3 * round);
  const evening = await pc.open();
  const there = unfinished(pc, id);

  // Begun to play once, the pieces of it serve for this too.
  const once = makeVideo(evening, asked);
  await expect.poll(() => there.has(0), FIRST_PIECE).toBe(true);
  await ask(evening, 'stop_saving');
  expect(await once).toBe(false);
  const before = there.madeAt(0);
  const hour = makeVideo(evening, { ...asked, plays: 'hour', name: 'Emma (about an hour)' });
  await expect.poll(() => there.has(1), FIRST_PIECE).toBe(true);
  expect(there.madeAt(0)).toBe(before);
  await ask(evening, 'stop_saving');
  expect(await hour).toBe(false);
  expect(await ask(evening, 'unfinished_video', { id, story })).toBe('hour');
  const again = { ...asked, name: 'Emma (about an hour)', plays: 'hour' as const, again: true };
  expect(await makeVideo(evening, again)).toBe(true);

  expect(files(place)).toEqual(['Emma (about an hour).mp4']);
  expect(existsSync(there.folder)).toBe(false);
  const made = join(place, 'Emma (about an hour).mp4');
  // After the last round nothing more comes: it ends as it does when it plays once.
  runsEvenly(made, 3 * round - video.rest);
  showsMovie(made, asked, 3);
  if (process.env.CI) return;
  // In the middle of the rest it is as good as black, and right before the next round it is light again.
  const shown = middles(made);
  const light = (n: number) => Math.max(...(shown[n] ?? []));
  const dark = last - first + Math.round(5.05 * 30);
  expect(light(dark)).toBeLessThan(30);
  expect(light(round - 1)).toBeGreaterThan(60);
});

test('closing asks once, and the box asks to finish it when it is opened again', async ({ pc }) => {
  pieceOf(process.env.CI ? 20 : 120);
  const { app, place } = await boxWithMovie(pc, 1);
  const { id, video } = videoOf(pc);
  const there = unfinished(pc, id);
  const began = Date.now();
  await presses(app);
  await expect(line(app)).toContainText('Making the video…');
  await expect.poll(() => there.has(0), FIRST_PIECE).toBe(true);

  pc.pressesX();
  await expect(slip(app, CLOSING)).toBeVisible();
  await button(app, 'Keep going').click();
  await expect(slip(app, CLOSING)).toHaveCount(0);
  const soFar = there.pieces().length;
  await expect.poll(() => there.pieces().length, FIRST_PIECE).toBeGreaterThan(soFar);
  await expect(line(app)).toContainText('Making the video…');

  pc.pressesX();
  await expect(slip(app, CLOSING)).toBeVisible();
  await button(app, 'Close').click();
  await pc.ended();
  expect(files(place)).toEqual([]);
  const kept = there.pieces().length;
  expect(kept).toBeGreaterThan(soFar);
  const before = [0, 1].map(there.madeAt);

  const again = await pc.open();
  // Only the box it is of asks.
  await expect(slip(again, OPENING)).toHaveCount(0);
  await openBox(again, 'Emma');
  await expect(slip(again, OPENING)).toBeVisible();
  await button(again, 'Finish').click();
  await expect(line(again)).toContainText('Making the video…');
  await expect.poll(() => there.has(kept), FIRST_PIECE).toBe(true);
  expect([0, 1].map(there.madeAt)).toEqual(before);

  // All of it would take ten minutes there.
  if (process.env.CI) return;
  await expect(line(again)).toContainText('Saved.', { timeout: 200_000 });
  console.log(`${video.pictures} pictures, twice begun, in ${(Date.now() - began) / 1000} s`);
  expect(existsSync(there.folder)).toBe(false);
  expect(files(place)).toEqual(['Emma.mp4']);
  const made = join(place, 'Emma.mp4');
  runsEvenly(made, video.pictures);
  showsMovie(made, videoOf(pc));
  const { streams, format } = probe(made);
  expect(streams[0]).toMatchObject({
    codec_name: 'h264',
    profile: 'Main',
    level: 40,
    width: 1920,
    height: 1080,
    pix_fmt: 'yuv420p',
    color_range: 'tv',
    color_space: 'bt709',
    color_transfer: 'bt709',
    color_primaries: 'bt709',
    r_frame_rate: '30/1',
    nb_read_packets: String(video.pictures),
  });
  expect(streams[1]).toMatchObject({ codec_name: 'aac', sample_rate: '48000', channels: 2 });
  expect(Math.abs(Number(streams[1].duration) - video.pictures / 30)).toBeLessThan(0.05);
  // Decided #18: our name is nowhere in it.
  expect(JSON.stringify([streams, format.tags])).not.toMatch(/recherish/i);
});

test('stopped it goes on where it was, and a story that has changed begins anew', async ({
  pc,
}) => {
  pieceOf(20);
  const { app, place } = await boxWithMovie(pc, 1);
  const { id } = videoOf(pc);
  const there = unfinished(pc, id);
  const stops = async () => {
    await button(app, 'Stop').click();
    await expect(line(app)).toHaveCount(0, { timeout: 30_000 });
    expect(files(place)).toEqual([]);
  };

  await presses(app);
  await expect(line(app)).toContainText('Making the video…');
  // How long, in words only.
  await expect(line(app)).toContainText(/About (an?|\d+) |Less than a minute/, FIRST_PIECE);
  expect(await line(app).innerText()).not.toMatch(/%|\d\s*s\b|\d+ of \d+/);
  await expect(app.getByRole('progressbar')).toHaveCount(0);
  await expect.poll(() => there.has(0), FIRST_PIECE).toBe(true);
  await stops();
  const kept = there.pieces().length;
  expect(kept).toBeGreaterThan(0);
  const first = there.madeAt(0);

  // How often it is to play changes nothing about what there is.
  await presses(app, 'About an hour');
  await expect.poll(() => there.has(kept), FIRST_PIECE).toBe(true);
  expect(there.madeAt(0)).toBe(first);
  await stops();
  expect(await ask(app, 'unfinished_video', { id })).toBe('hour');

  await opensAgain(app);
  await expect(slip(app, OPENING)).toBeVisible();
  await button(app, 'No thanks').click();
  await expect(slip(app, OPENING)).toHaveCount(0);
  await expect.poll(() => existsSync(there.folder)).toBe(false);

  await presses(app);
  await expect.poll(() => there.has(0), FIRST_PIECE).toBe(true);
  await stops();
  const [another] = madeUpPhotos(1, 2015);
  if (!another) throw new Error('there is a photo');
  another.buffer = madeUpPhotos(9)[8]?.buffer ?? another.buffer;
  await pc.drops(app, pc.puts('More', [another]));
  await expect(prints(app)).toHaveCount(3);
  await added(app);
  await opensAgain(app);
  await expect.poll(() => existsSync(there.folder)).toBe(false);
  await expect(slip(app, OPENING)).toHaveCount(0);

  // The X pressed again while it is asking is an answer too.
  await presses(app);
  await expect.poll(() => there.has(0), FIRST_PIECE).toBe(true);
  pc.pressesX();
  await expect(slip(app, CLOSING)).toBeVisible();
  // Two presses within a second are one: some people press everything twice.
  await app.waitForTimeout(1500);
  pc.pressesX();
  await pc.ended();
  expect(there.has(0)).toBe(true);
  expect(files(place)).toEqual([]);
});

const freePort = () =>
  new Promise<number>((found, fail) => {
    const server = createServer().once('error', fail);
    server.listen(0, '127.0.0.1', () => {
      const at = server.address();
      server.close(() => (at && typeof at === 'object' ? found(at.port) : fail(new Error('no'))));
    });
  });
