/**
 * The TV video (Phase 4, milestone 4b), from the button to the finished file: every picture of a home
 * movie and its sound in their places, whichever way the pictures are taken.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { type Browser, chromium, expect, type Page } from '@playwright/test';
import { toVideo, type Video } from '@recherish/keepsake/video';
import { parseProject } from '@recherish/schema';
import { favoritesOf, layoutKeepsake, themeFor } from '@recherish/themes';
import { added, emptyBox, files, type HomePC, prints, test } from './app.ts';
import { BEEP, COLORS, counted, ffmpeg, numberOf } from './films.ts';
import { madeUpPhotos } from './photos.ts';

// GitHub's machines have no graphics card, and take ten times as long for a picture.
const PATIENCE = process.env.CI ? 600_000 : 240_000;
test.describe.configure({ timeout: PATIENCE });

type Asking = {
  __TAURI_INTERNALS__: {
    invoke<T>(command: string, what?: unknown): Promise<T>;
    transformCallback(hear: () => void): number;
  };
};

interface Asked {
  id: string;
  name: string;
  video: Video;
}

/** Asks the app itself, past the button. */
const makeVideo = (page: Page, asked: Asked) =>
  page.evaluate(async (what) => {
    const { invoke, transformCallback } = (window as unknown as Asking).__TAURI_INTERNALS__;
    const tell = `__CHANNEL__:${transformCallback(() => undefined)}`;
    const answer = invoke<boolean>('make_video', { ...what, tell });
    return answer.catch((e: { kind: string; more: string }) => ({ trouble: e }));
  }, asked);

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function presses(page: Page) {
  await button(page, 'Save & Share').click();
  await page.getByRole('button', { name: /^TV video/ }).click();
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
  return { id: project.projectId, name: 'Emma', video: toVideo(keepsake) };
}

function probe(path: string) {
  const how = ['-v', 'error', '-of', 'json', '-show_streams', '-show_format', '-count_packets'];
  const said = execFileSync(resolve('ffmpeg/built/ffprobe.exe'), [...how, path], {
    windowsHide: true,
    encoding: 'utf8',
  });
  return JSON.parse(said);
}

/** What the app tells Edge about the window that draws, as `window.rs` has it, and a way to look in. */
const LOOKING_IN = (port: number, more = '') =>
  `--remote-debugging-port=${port} --force-device-scale-factor=1 ${more} \
--disable-features=SkiaGraphite,CalculateNativeWinOcclusion,msWebOOUI,msPdfOOUI,msSmartScreenProtection \
--autoplay-policy=no-user-gesture-required --disable-backgrounding-occluded-windows \
--disable-renderer-backgrounding`;
/** As before Edge 157, which had no such thing. */
const CANT_DRAW_PAGES = '--disable-blink-features=CanvasDrawElement';

test.afterEach(() => {
  delete process.env.RECHERISH_TEST_FILM;
});

for (const way of ['faster', 'slower']) {
  test(`a home movie's pictures and sound are in their places, the ${way} way`, async ({ pc }) => {
    process.env.RECHERISH_TEST_FILM = LOOKING_IN(0, way === 'slower' ? CANT_DRAW_PAGES : '');
    const { app, place } = await boxWithMovie(pc, 1);
    const asked = videoOf(pc);
    const [movie] = asked.video.movies;
    if (!movie) throw new Error('the movie is in the story');
    // Only the part around it: a machine without a graphics card takes half a second for a picture.
    const first = Math.floor(movie.start * 30) - 10;
    const last = Math.ceil((movie.start + movie.lasts) * 30) + 10;
    const began = Date.now();
    asked.video = { ...asked.video, first, pictures: last };
    expect(await makeVideo(app, asked)).toBe(true);
    console.log(`${way}: ${last - first} pictures in ${(Date.now() - began) / 1000} s`);

    const made = join(place, 'Emma.mp4');
    expect(probe(made).streams[0].nb_read_packets).toBe(String(last - first));

    // The camera rests on the movie while it plays, so the middle of the picture is in it.
    const middle = 'crop=32:32,scale=1:1:flags=area';
    const colors = ffmpeg('-i', made, '-vf', middle, '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-');
    const shown = Array.from({ length: last - first }, (_, n) =>
      numberOf(colors.subarray(n * 3, n * 3 + 3)),
    );
    const from = Math.ceil(movie.start * 30) - first;
    const to = Math.floor((movie.start + movie.lasts) * 30) - first;
    const right = shown.slice(from, to).map((_, n) => {
      const at = movie.from + (first + from + n) / 30 - movie.start;
      return Math.floor(at * 30 + 1e-6) % COLORS;
    });
    expect(shown.slice(from, to)).toEqual(right);

    // Each beep begins where the movie's whole second does, as loud as in the movie.
    const sound = ffmpeg('-i', made, '-map', '0:a', '-ac', '1', '-f', 'f32le', '-');
    const heard = new Float32Array(sound.buffer.slice(sound.byteOffset), 0, sound.length >> 2);
    const beeps: number[] = [];
    for (let i = 0; i < heard.length; i++) {
      if (Math.abs(heard[i] ?? 0) < BEEP.loud / 5) continue;
      beeps.push(i / 48000);
      i += 24000;
    }
    expect(beeps).toHaveLength(3);
    for (const [n, at] of beeps.entries()) {
      expect(Math.abs(at - (movie.start + n - movie.from - first / 30))).toBeLessThan(0.012);
      const beep = heard.subarray((at + 0.02) * 48000, (at + 0.08) * 48000);
      const loud = Math.sqrt((beep.reduce((sum, v) => sum + v * v, 0) / beep.length) * 2);
      expect(Math.abs(20 * Math.log10(loud / BEEP.loud))).toBeLessThan(1);
    }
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
    let film: Browser | undefined;
    await expect(async () => {
      film = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 2000 });
    }).toPass({ timeout: 20_000 });
    const page = film?.contexts()[0]?.pages()[0];
    const compared = await page?.waitForSelector('html[data-apart]', { state: 'attached' });
    const apart = Number(await compared?.getAttribute('data-apart'));
    // Where the page is once a way is chosen: in the canvas, or by itself.
    await page?.waitForSelector('canvas .film-stage', { state: 'attached', timeout: 5000 });
    console.log(look, favorite ?? '', apart);
    expect(await making).toBe(true);
    await film?.close().catch(() => undefined);
    expect(apart).toBeLessThan(25);
  }
});

test('the button makes the whole video, and stopped it leaves nothing', async ({ pc }) => {
  const { app, place } = await boxWithMovie(pc, 1);
  const { id, video } = videoOf(pc);
  const work = join(pc.home, 'cache', id, 'filming');
  await presses(app);
  await expect(app.getByRole('status')).toContainText('Making the video…');
  // It is well on its way.
  await expect
    .poll(() => existsSync(join(work, 'video.mp4')), { timeout: PATIENCE / 2 })
    .toBe(true);
  await button(app, 'Stop').click();
  await expect(app.getByRole('status')).toHaveCount(0, { timeout: 30_000 });
  expect(files(place)).toEqual([]);
  expect(existsSync(work)).toBe(false);

  // All of it would take ten minutes there.
  if (process.env.CI) return;
  const began = Date.now();
  await presses(app);
  await expect(app.getByRole('status')).toContainText('Saved.', { timeout: 200_000 });
  expect(existsSync(work)).toBe(false);
  console.log(`${video.pictures} pictures in ${(Date.now() - began) / 1000} s`);
  expect(files(place)).toEqual(['Emma.mp4']);
  const { streams, format } = probe(join(place, 'Emma.mp4'));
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

const freePort = () =>
  new Promise<number>((found, fail) => {
    const server = createServer().once('error', fail);
    server.listen(0, '127.0.0.1', () => {
      const at = server.address();
      server.close(() => (at && typeof at === 'object' ? found(at.port) : fail(new Error('no'))));
    });
  });
