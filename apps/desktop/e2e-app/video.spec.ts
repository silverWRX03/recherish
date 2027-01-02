/**
 * The TV video (Phase 4, milestones 4b, 4c and 4e), from the button to the finished file: every picture of
 * a home movie and its sound in their places, whichever way the pictures are taken and however often it
 * plays, and finished whatever happens to the PC meanwhile.
 */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { type Browser, chromium, expect, type Page } from '@playwright/test';
import { gainOf, levelAt, loudnessOf, type SongSheet } from '@recherish/engine';
import { type Plays, type Sounding, toVideo, type Video } from '@recherish/keepsake/video';
import { type Asset, type Loud, parseProject } from '@recherish/schema';
import { favoritesOf, layoutKeepsake, THEMES, themeFor } from '@recherish/themes';
import { gear } from '../e2e/helpers.ts';
import { added, copiedIn, emptyBox, files, type HomePC, openBox, prints, test } from './app.ts';
import { BEEP, brokenOff, COLORS, counted, ffmpeg, film, numberOf } from './films.ts';
import { madeUpPhotos } from './photos.ts';

// GitHub's machines have no graphics card, and take ten times as long for a picture. A PC that has more to do than
// it can is as slow: FFmpeg lets everything else go first.
const PATIENCE = 600_000;
test.describe.configure({ timeout: PATIENCE });
/** Until the first piece is there: the movie is made ready, the window opens, and both ways are held side by side. */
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
  await measured(pc, 1);
  const place = join(pc.home, '..', 'videos');
  mkdirSync(place);
  pc.picks(place);
  return { app, place };
}

const boxFile = (pc: HomePC) => join(pc.home, 'Recherish', 'Emma', 'project.json');

/** Emma's box as it lies on the disk. */
function boxOf(pc: HomePC) {
  const read = parseProject(JSON.parse(readFileSync(boxFile(pc), 'utf8')));
  if (!read.ok) throw new Error('the box can be read');
  return read.project;
}

/** Waits until the app has found out how loud each of so many movies, messages and songs is, and gives that. */
async function measured(pc: HomePC, many: number): Promise<Loud[]> {
  const heard = () => boxOf(pc).assets.filter((a) => a.type !== 'image');
  const loud = () => heard().flatMap((a) => (a.loud ? [a.loud] : []));
  await expect.poll(() => loud().length, { timeout: PATIENCE }).toBe(many);
  return loud();
}

/** Each part of the life by another, and each of them made of something else. */
const MIXED = { softball: 'clay', dance: 'real', gymnastics: 'watercolor' } as const;

/** The video of the box, as the app would ask for it. */
function videoOf(pc: HomePC, look?: string, favorite?: string, songs?: SongSheet[]): Asked {
  // Photos and drawings lie as this number says. With 13 a present in Celebration lies where Edge, without a
  // graphics card, once left out a strip of it (docs/measurements/tv-video.md).
  const project = { ...boxOf(pc), seed: 13 };
  if (look) project.theme.themeId = look;
  if (favorite === 'mixed') {
    // So few photos are one part of a life. Here they are three, each with a pile of its own.
    const [whole] = project.chapters;
    const pile = project.groups.find((g) => g.id === whole?.groupId);
    if (!whole || !pile) throw new Error('there is a part to divide');
    const parts = Object.keys(MIXED).map((id, order) => ({
      pile: { ...pile, id: `pile-${id}` },
      part: { ...whole, id: `part-${id}`, groupId: `pile-${id}`, order, favoriteId: id },
    }));
    project.theme.madeFor = MIXED;
    project.groups = parts.map((q) => q.pile);
    project.chapters = parts.map((q) => q.part);
    project.nodes = project.nodes
      .filter((n) => n.kind !== 'note')
      .map((n, i) => {
        const at = parts[i % parts.length] as (typeof parts)[number];
        return { ...n, groupId: at.pile.id, chapterId: at.part.id };
      });
  } else if (favorite) project.theme.favoriteId = favorite;
  const favoriteFor = favoritesOf(project);
  const theme = themeFor(project.theme.themeId);
  const keepsake = layoutKeepsake(project, theme, favoriteFor ? { favoriteFor } : {});
  if (favorite === 'mixed') expect(keepsake.line?.madeOf).toEqual(MIXED);
  const story = [look, favorite].join(' ');
  const video = toVideo(songs ? { ...keepsake, songs } : keepsake);
  return { id: project.projectId, name: 'Emma', story, video, plays: 'once', again: false };
}

/** Only the part around its movie: a machine without a graphics card takes half a second for a picture. */
function aroundMovie(pc: HomePC): Asked & { first: number; last: number } {
  const asked = videoOf(pc);
  const [movie] = asked.video.sounds;
  if (!movie) throw new Error('the movie is in the story');
  const first = Math.floor(movie.start * 30) - 10;
  const last = Math.ceil((movie.start + movie.lasts) * 30) + 10;
  return { ...asked, video: { ...asked.video, first, pictures: last }, first, last };
}

/** How loud a sound is to be at a moment of the story, as the list has it. */
const loudAt = ({ start, lasts, loud }: Sounding, at: number) =>
  loudnessOf({ id: '', kind: 'movie', source: '', start, end: start + lasts, from: 0, loud }, at);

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
function showsMovie(path: string, { video: { first, pictures, rest, sounds } }: Asked, rounds = 1) {
  const [movie] = sounds;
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

  // Each beep begins where the movie's whole second does, as loud as the list says.
  const [heard] = heardIn(path);
  const beeps: number[] = [];
  for (let i = 0; i < heard.length; i++) {
    // Its sound comes up as it begins and dies away at its end. Where it is hardly there, nothing is a beep.
    const loud = loudAt(movie, (first + ((i / 1600) % round)) / 30);
    if (loud < 0.02 || Math.abs(heard[i] ?? 0) < (BEEP.loud * loud) / 5) continue;
    beeps.push(i / 48000);
    i += 24000;
  }
  expect(beeps).toHaveLength(3 * rounds);
  for (const [n, at] of beeps.entries()) {
    const begin = (Math.floor(n / 3) * round - first) / 30;
    let said = movie.start + (n % 3) - movie.from;
    // One that begins as the sound comes up is heard once there is enough of it.
    while (loudAt(movie, said) < 0.02) said += 0.001;
    expect(Math.abs(at - (begin + said))).toBeLessThan(0.012);
    const beep = heard.subarray((at + 0.02) * 48000, (at + 0.08) * 48000);
    const loud = Math.sqrt((beep.reduce((sum, v) => sum + v * v, 0) / beep.length) * 2);
    const should = BEEP.loud * loudAt(movie, at - begin + 0.05);
    expect(Math.abs(20 * Math.log10(loud / should))).toBeLessThan(1);
  }
}

/** What each ear hears of a video, 48,000 numbers a second. It is only read: nothing is ever played. */
function heardIn(path: string): [Float32Array, Float32Array] {
  const sound = ffmpeg('-i', path, '-map', '0:a', '-ac', '2', '-ar', '48000', '-f', 'f32le', '-');
  const both = new Float32Array(sound.buffer.slice(sound.byteOffset), 0, sound.length >> 2);
  return [both.filter((_, i) => i % 2 === 0), both.filter((_, i) => i % 2 === 1)];
}

/** How loud a tone is around a moment, whatever else is heard then. */
function toneAt(heard: Float32Array, hertz: number, at: number): number {
  const half = 1200;
  const middle = Math.round(at * 48000);
  let [sin, cos, all] = [0, 0, 0];
  for (let i = middle - half; i < middle + half; i++) {
    // Fading in and out: a tone beside it would be heard too if it were cut off.
    const share = 0.5 + 0.5 * Math.cos(((i - middle) / half) * Math.PI);
    const turn = (2 * Math.PI * hertz * i) / 48000;
    sin += (heard[i] ?? 0) * Math.sin(turn) * share;
    cos += (heard[i] ?? 0) * Math.cos(turn) * share;
    all += share;
  }
  return (2 * Math.hypot(sin, cos)) / all;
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
  let there: { film: Browser; page: Page } | undefined;
  // It opens once the photos and the movie are made ready, and can be asked before it has its page.
  await expect(async () => {
    const film = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 2000 });
    const page = film.contexts()[0]?.pages()[0];
    if (!page) await film.close();
    else there = { film, page };
    expect(page, 'the window that draws has a page').toBeDefined();
  }).toPass(FIRST_PIECE);
  return there as { film: Browser; page: Page };
}

/** The memory the page that draws takes for itself, in MB, again and again from now until it has closed. */
async function memoryOf(film: Browser): Promise<Promise<number[]>[]> {
  const edge = await film.newBrowserCDPSession();
  const { processInfo } = await edge.send('SystemInfo.getProcessInfo');
  const pages = processInfo.filter((p) => p.type === 'renderer').map((p) => p.id);
  const all = `Get-Process -Id ${pages.join(',')} -ErrorAction SilentlyContinue`;
  const most = '($p | Measure-Object PrivateMemorySize64 -Maximum).Maximum / 1MB';
  const look = `while ($p = ${all}) { [int](${most}); Start-Sleep -Milliseconds 200 }`;
  const looking = spawn('powershell', ['-NoProfile', '-Command', look], { windowsHide: true });
  let said = '';
  looking.stdout.on('data', (more) => {
    said += more;
  });
  const closed = new Promise<number[]>((done) =>
    looking.once('close', () => done(said.split(/\s+/).filter(Boolean).map(Number))),
  );
  // In a list, or whoever waits for this would wait for the window to close too.
  return [closed];
}

/** So many pictures are in a piece, instead of a minute's worth. */
const pieceOf = (pictures: number) => {
  process.env.RECHERISH_TEST_PIECE = String(pictures);
};

test.afterEach(() => {
  delete process.env.RECHERISH_TEST_HOUR;
  delete process.env.RECHERISH_TEST_FILM;
  delete process.env.RECHERISH_TEST_PIECE;
  delete process.env.RECHERISH_TEST_SONGS;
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

/** The tone each sound is made of in the test below, in Hz, and how loud it is. */
const TONES = {
  movie: { hertz: 440, loud: 0.125 },
  message: { hertz: 1000, loud: 0.03 },
  voice: { hertz: 1700, loud: 0.03 },
  ours: { hertz: 2500, loud: 0.25 },
  own: { hertz: 3400, loud: 0.2 },
};

/** Somebody on the back of a photo, and somebody over the show. */
const SPOKEN = new Set<keyof typeof TONES>(['message', 'voice']);

/** When whoever talks in the movie stops for a moment. A second later its part would have ended, in a word. */
const HUSH = { from: 7.4, to: 8.1 };
/** Its part begins here. The video gets only the part, so there this is 0. */
const BEGINS = 1;

/** The same in both ears. `-ac 2` would make it 3 dB quieter. */
const BOTH_EARS = '-af pan=stereo|c0=c0|c1=c0';

/** A file with a tone in it. A voice stops for a moment every second, as people do. */
function toneFile(to: string, tone: keyof typeof TONES, sec: number, how: string) {
  const { hertz, loud } = TONES[tone];
  const speaks = SPOKEN.has(tone) ? '*lt(mod(t,1),0.7)' : '';
  const what = `aevalsrc=${loud}*sin(2*PI*${hertz}*t)${speaks}:s=48000:d=${sec}`;
  ffmpeg('-f', 'lavfi', '-i', what.replaceAll(',', '\\,'), ...how.split(' '), to);
}

test('a ball is heard as it comes down, and not while the movie plays', async ({ pc }) => {
  const { app, place } = await boxWithMovie(pc, 3);
  const asked = videoOf(pc, 'celebration', 'tennis');
  const { video } = asked;
  const { heard, made } = video.small;
  const [movie] = video.sounds;
  if (!movie) throw new Error('the movie is in the story');
  // Around the movie: the ball comes to it, and goes on from there.
  const over = movie.start + movie.lasts;
  if (process.env.CI) {
    video.first = Math.max(0, Math.floor(movie.start * 30) - 150);
    video.pictures = Math.min(video.pictures, Math.ceil(over * 30) + 150);
  }
  const [from, to] = [video.first / 30, video.pictures / 30];
  const during = heard.filter((h) => h.start >= from && h.end <= to);
  expect(during.length).toBeGreaterThan(5);
  expect(during.filter((h) => h.start < over && h.end > movie.start)).toEqual([]);

  /** All of them together, as they are to be. */
  const should = new Float32Array(Math.round((to - from) * 48000));
  for (const { source, start, end, loud } of heard) {
    const bytes = Buffer.from(made[source] ?? '', 'base64');
    const first = Math.round(start * 48000);
    const many = Math.min(bytes.length / 2, Math.round((end - start) * 48000));
    for (let n = 0; n < many; n++) {
      const at = first + n - Math.round(from * 48000);
      if (at < 0 || at >= should.length) continue;
      const level = levelAt(loud, start + n / 48000);
      should[at] = (should[at] ?? 0) + (bytes.readInt16LE(n * 2) / 32767) * level;
    }
  }
  expect(await makeVideo(app, asked)).toBe(true);
  for (const ear of heardIn(join(place, 'Emma.mp4'))) {
    for (const { start, end } of during) {
      const [a, b] = [start, end].map((at) => Math.round((at - from) * 48000)) as [number, number];
      let [is, both, own] = [0, 0, 0];
      for (let i = a; i < b; i++) {
        const [x, y] = [ear[i] ?? 0, should[i] ?? 0];
        is += x * x;
        own += y * y;
        both += x * y;
      }
      // The very same up and down at the very same moment: a thousandth of a second later it wouldn't be.
      expect(both / Math.sqrt(is * own), `the one at ${start}`).toBeGreaterThan(0.9);
      expect(Math.abs(10 * Math.log10(is / own))).toBeLessThan(1);
    }
  }
});

test('movies, messages, voices over the show and music are heard when and as loud as the list says', async ({
  pc,
}) => {
  // It makes two videos, and on a busy PC measuring waits until there is nothing else to do.
  test.setTimeout(6 * PATIENCE);
  const songs = join(pc.home, '..', 'songs');
  process.env.RECHERISH_TEST_SONGS = songs;
  const app = await pc.open();
  await emptyBox(app, 'Emma');
  const x264 = '-c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac -b:a 160k';
  const hush = `-af volume=0:enable='between(t,${HUSH.from},${HUSH.to})'`;
  const movie = film('VID_20090704_150000.mp4', 14, 'size=640x360:rate=30', `${hush} ${x264}`);
  await pc.drops(app, pc.puts('Pictures', [...madeUpPhotos(3), movie]));
  await expect(prints(app)).toHaveCount(4, { timeout: 90_000 });
  await added(app);
  await copiedIn(pc, 4);
  await pc.close();

  // A message and a voice over the show, both far too quiet, and a song of their own, as they would be put in the box.
  const box = boxOf(pc);
  const sounds: Asset[] = [];
  const put = (tone: 'message' | 'voice' | 'own', ending: string, sec: number, how: string) => {
    const id = `a${String(Object.keys(TONES).indexOf(tone)).repeat(20)}`;
    const path = `media/originals/${id}.${ending}`;
    toneFile(join(boxFile(pc), '..', path), tone, sec, how);
    sounds.push({ id, type: 'audio', path, durationSec: sec, dateSource: 'unknown' });
    return id;
  };
  const said = put('message', 'wav', 6, '-ac 1 -c:a pcm_s16le');
  const over = put('voice', 'wav', 4, '-ac 1 -c:a pcm_s16le');
  const own = put('own', 'wav', 40, `${BOTH_EARS} -c:a pcm_s16le`);
  // Written in from outside, it is only heard on a photo the story stops at already.
  const stops = box.camera.stops.map(({ target }) => target.kind === 'node' && target.nodeId);
  const [photo, another] = box.nodes.filter((n) => n.kind === 'photo' && stops.includes(n.id));
  if (photo?.kind !== 'photo' || !another) throw new Error('the story stops at two photos');
  photo.back = { voiceAssetId: said, inStory: true };
  box.voiceOvers = [{ id: 'over-1', voiceAssetId: over, nodeId: another.id, afterSec: 1 }];
  box.assets.push(...sounds);
  box.theme.songs = [own];
  writeFileSync(boxFile(pc), JSON.stringify(box));
  mkdirSync(join(songs, 'warm'), { recursive: true });
  toneFile(join(songs, 'warm', 'porch.m4a'), 'ours', 40, `${BOTH_EARS} -c:a aac -b:a 160k -f mp4`);

  const again = await pc.open();
  await openBox(again, 'Emma');
  await measured(pc, 4);
  const loudOf = (type: string) => boxOf(pc).assets.find((a) => a.id === type)?.loud;
  // Quiet by 12 dB and more: its copy is made louder by as much as they ever are.
  const louder = gainOf(loudOf(said)).copy;
  expect(louder).toBeGreaterThan(8);

  // The movie plays until the last word before 9 is said, and a quarter of a second more.
  const talks = boxOf(pc).assets.find((a) => a.type === 'video')?.loud?.pauses ?? [];
  expect(talks).toHaveLength(1);
  expect(Math.abs((talks[0] ?? 0) - HUSH.from)).toBeLessThan(0.11);

  // So short a story has one song: here their own, and one of ours in the evening below.
  const sheet = { length: 40, lastNote: 36, doors: [0, 8, 16, 24], beats: [] };
  const theirs: SongSheet = { ...sheet, id: own, lufs: loudOf(own)?.lufs ?? -14, own: true };
  const asked = videoOf(pc, undefined, undefined, [theirs]);
  const { video } = asked;
  expect(new Set(video.sounds.map((s) => s.file)).size).toBe(4);
  const plays = video.sounds.find((s) => s.file.endsWith('.mp4'));
  expect(plays?.lasts).toBeCloseTo((talks[0] ?? 0) + 0.25 - BEGINS, 2);
  // A machine without a graphics card takes half a second for a picture.
  if (process.env.CI) video.first = Math.max(0, video.pictures - 300);
  const place = join(pc.home, '..', 'videos');
  mkdirSync(place);
  pc.picks(place);
  const began = Date.now();
  expect(await makeVideo(again, asked)).toBe(true);
  const { first, pictures, stands } = video;
  console.log(`${pictures + stands - first} pictures in ${(Date.now() - began) / 1000} s`);
  const made = join(place, 'Emma.mp4');
  runsEvenly(made, pictures + stands - first);

  /** Fifty moments of a video from `from` to `to`, which lie `into` seconds into its file. */
  const holds = (path: string, { sounds, beside }: Video, from: number, to: number, into = 0) => {
    const itsFile = (s: Sounding) => beside.find((b) => 'file' in b && b.file === s.file);
    const toneOf = (s: Sounding): keyof typeof TONES => {
      if (s.file.endsWith('.mp4')) return 'movie';
      if (s.file.startsWith(said)) return 'message';
      if (s.file.startsWith(over)) return 'voice';
      return itsFile(s)?.kind === 'song' ? 'ours' : 'own';
    };
    /**
     * How loud a tone is to be then: that of every sound made of it, added up. A short story's one song fades over into
     * itself, and is there twice for a moment. Two of the same tone are only as loud as both where their waves meet, so
     * each goes in with where it is in its wave, from the sample it begins at.
     */
    const should = (tone: keyof typeof TONES, at: number) => {
      let [sin, cos] = [0, 0];
      for (const s of sounds) {
        if (toneOf(s) !== tone || at < s.start || at >= s.start + s.lasts) continue;
        const inIt = at - s.start + s.from;
        if (SPOKEN.has(tone) && inIt % 1 >= 0.7) continue;
        if (tone === 'movie' && inIt >= HUSH.from - BEGINS) continue;
        const its = itsFile(s);
        const more = its && 'louder' in its ? (its.louder ?? 0) : 0;
        const loud = TONES[tone].loud * 10 ** (more / 20) * loudAt(s, at);
        const turn =
          2 * Math.PI * TONES[tone].hertz * (s.from - Math.round(s.start * 48000) / 48000);
        sin += loud * Math.sin(turn);
        cos += loud * Math.cos(turn);
      }
      return Math.hypot(sin, cos);
    };
    const ears = heardIn(path);
    const wrong: string[] = [];
    let held = 0;
    for (let n = 0; n < 50; n++) {
      const at = from + ((n + 0.5) / 50) * (to - from);
      for (const tone of Object.keys(TONES) as (keyof typeof TONES)[]) {
        // Where it is just beginning or ending, a stretch around the moment holds some of both.
        const near = [-0.03, -0.015, 0, 0.015, 0.03].map((d) => should(tone, at + d));
        const now = near[2] ?? 0;
        if (Math.max(...near) - Math.min(...near) > 0.05 * Math.max(...near)) continue;
        held++;
        for (const ear of ears) {
          const is = toneAt(ear, TONES[tone].hertz, at - from + into);
          const off = now < 0.002 ? is > 0.003 : Math.abs(20 * Math.log10(is / now)) > 0.2;
          if (off)
            wrong.push(`${tone} at ${at.toFixed(2)}: ${is.toFixed(4)}, not ${now.toFixed(4)}`);
        }
      }
    }
    expect(wrong).toEqual([]);
    expect(held).toBeGreaterThan(120);
    return new Set(sounds.map(toneOf));
  };
  // The last note rings on after the last picture.
  expect(stands).toBeGreaterThan(0);
  const heard = holds(made, video, first / 30, (pictures + stands) / 30);
  expect(heard).toEqual(new Set(['movie', 'message', 'voice', 'own']));
  if (process.env.CI) return;

  // Round and round: in the second round just the same, and at the very end the last note isn't cut off.
  const ours: SongSheet = { ...sheet, id: 'warm/porch', lufs: -14 };
  const evening = videoOf(pc, undefined, undefined, [ours]);
  const story = evening.video;
  story.first = Math.max(0, story.pictures - 300);
  const round = story.pictures - story.first + story.rest;
  process.env.RECHERISH_TEST_HOUR = String(2 * round);
  const later = await pc.open();
  const name = 'Emma (about an hour)';
  const twice = { ...evening, name, story: 'with a song of ours', plays: 'hour' as const };
  expect(await makeVideo(later, twice)).toBe(true);
  const hour = join(place, `${name}.mp4`);
  const rings = Math.ceil(Math.max(...story.sounds.map((s) => s.start + s.lasts)) * 30 - 0.01);
  runsEvenly(hour, round + rings - story.first);
  const [begin, end] = [story.first / 30, rings / 30];
  holds(hour, story, begin, end);
  expect(holds(hour, story, begin, end, round / 30)).toContain('ours');
});

test('every look comes out right the faster way, in the memory a family has', async ({ pc }) => {
  test.setTimeout(2 * PATIENCE);
  const port = await freePort();
  process.env.RECHERISH_TEST_FILM = LOOKING_IN(port);
  const { app, place } = await boxWithMovie(pc, 4);
  // A pencil's line is drawn in chalk, and was another that lacked a strip without a graphics card.
  const favorites = [
    ['celebration', 'soccer'],
    ['family-table', 'pencil'],
    // Clay, the real thing and watercolor in one story.
    ['celebration', 'mixed'],
  ];
  const looks: string[][] = [...THEMES.map((t) => [t.id]), ...favorites];
  // Enough for an opening, and for the memory to fill if nothing were let go of.
  const pictures = process.env.CI ? 30 : 150;
  for (const [look = '', favorite] of looks) {
    const asked = { ...videoOf(pc, look, favorite), name: [look, favorite].join(' ').trim() };
    // Of the one in three styles its end, where all of them are seen at once.
    if (favorite === 'mixed') asked.video.first = asked.video.pictures - pictures;
    else asked.video.pictures = pictures;
    asked.video.rest = 0;
    const making = makeVideo(app, asked);
    const { film, page } = await lookIn(port);
    const [memory] = await memoryOf(film);
    const compared = await page.waitForSelector('html[data-apart]', { state: 'attached' });
    const apart = Number(await compared.getAttribute('data-apart'));
    const again = await compared.getAttribute('data-again');
    if (again) console.log(`${asked.name}: looked at again, ${again}, in the end ${apart}`);
    // Where the page is once a way is chosen: in the canvas, or by itself.
    await page.waitForSelector('canvas .film-stage', { state: 'attached', timeout: 5000 });
    // What is painted once is an image by now, under a canvas of one dot: the video is made far sooner.
    const grounds = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLCanvasElement>('canvas.show-ground')].map(
        (c) => c.width === 1 && c.style.backgroundImage.startsWith('url("blob:'),
      ),
    );
    if (look === 'postcards' || look === 'golden-hour') expect(grounds).toContain(true);
    expect(grounds).not.toContain(false);
    expect(await making).toBe(true);
    await film.close().catch(() => undefined);
    const took = (await memory) ?? [];
    const most = Math.max(...took);
    console.log(`${asked.name}: ${apart} apart, ${most} MB at most, ${took.at(-1)} at the end`);
    expect(apart).toBeLessThan(25);
    expect(took.length).toBeGreaterThan(5);
    // A PC with 8 GB has about this much to spare.
    expect(most).toBeLessThan(1500);
    runsEvenly(join(place, `${asked.name}.mp4`), pictures);
  }
});

for (const when of ['before its first picture', 'halfway']) {
  test(`the page that draws ends by itself ${when}: the slower way goes on from there`, async ({
    pc,
  }) => {
    const port = await freePort();
    process.env.RECHERISH_TEST_FILM = LOOKING_IN(port);
    pieceOf(30);
    const { app, place } = await boxWithMovie(pc, 1);
    const { first, last, ...asked } = aroundMovie(pc);
    const there = unfinished(pc, asked.id);
    const making = makeVideo(app, asked);
    const { film, page } = await lookIn(port);
    // Both ways are held side by side by now, or the first piece is whole.
    if (when === 'halfway') await expect.poll(() => there.has(0), FIRST_PIECE).toBe(true);
    else await page.waitForSelector('.film-stage *', { state: 'attached' });
    // As with too little memory. No answer ever comes to this.
    const edge = await page.context().newCDPSession(page);
    void edge.send('Page.crash').catch(() => undefined);
    const says = () => readFileSync(test.info().outputPath('app says.txt'), 'utf8');
    // Nobody waits a minute and a half for a page that is gone.
    const heard = /broke down at picture (\d+): the page ended/;
    await expect.poll(says, { timeout: 20_000 }).toMatch(heard);
    const at = Number(heard.exec(says())?.[1]);
    if (when === 'halfway') expect(at).toBeGreaterThan(first);
    else expect(at).toBe(first);
    await film.close().catch(() => undefined);

    const again = await lookIn(port);
    // Drawn by itself, and not in the canvas. Before its first picture there is nothing to compare for.
    const slower = (compares: boolean) =>
      'apart' in document.documentElement.dataset === compares &&
      document.querySelector('.film-stage *') &&
      !document.querySelector('canvas .film-stage');
    await again.page.waitForFunction(slower, at > first, { timeout: PATIENCE / 3 });
    expect(await making).toBe(true);
    await again.film.close().catch(() => undefined);
    expect(says().match(/broke down/g)).toHaveLength(1);
    const made = join(place, 'Emma.mp4');
    runsEvenly(made, last - first);
    showsMovie(made, asked);
  });
}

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
  // The songs a look suggests would lie over the movie's beeps, and make the story longer.
  await gear(app).click();
  await button(app, 'Choose songs').click();
  await button(app, 'No music').click();
  await button(app, 'Done').click();
  await expect.poll(() => boxOf(pc).theme.music).toBe('none');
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
  await expect(line(again)).toContainText('The video is saved.', { timeout: PATIENCE / 2 });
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

test('a place where nothing may be written is told of at once, and they choose another', async ({
  pc,
}) => {
  const app = await pc.open();
  await emptyBox(app, 'Emma');
  await pc.drops(app, pc.puts('Pictures', madeUpPhotos(1)));
  await expect(prints(app)).toHaveCount(1);
  await added(app);
  const { id } = videoOf(pc);
  const place = (name: string) => {
    const folder = join(pc.home, '..', name);
    mkdirSync(folder, { recursive: true });
    return folder;
  };
  const [shut, good, other] = [place('not theirs'), place('videos'), place('a stick')];
  /** Everybody may look into it, and nobody may put anything there. */
  const locks = (folder: string) => icacls(folder, '/deny', '*S-1-1-0:(WD,AD)');
  const icacls = (folder: string, ...how: string[]) =>
    void execFileSync('icacls', [folder, ...how], { windowsHide: true, stdio: 'ignore' });
  const words = 'Nothing can be saved there. Choose another.';

  locks(shut);
  try {
    // Not after an hour of drawing: nothing of it has been begun.
    pc.picks(shut);
    await presses(app);
    await expect(slip(app, words)).toBeVisible();
    expect(existsSync(unfinished(pc, id).folder)).toBe(false);
    pc.picks(good);
    await button(app, 'Try again').click();
    await expect(line(app)).toContainText('Making the video…');
    await button(app, 'Stop').click();
    await expect(line(app)).toHaveCount(0, { timeout: 30_000 });

    // It was to go to a place that has been locked since: they are asked for another one.
    locks(good);
    pc.picks(other);
    await opensAgain(app);
    await button(app, 'Finish').click();
    await expect(line(app)).toContainText('Making the video…');
    await button(app, 'Stop').click();
    await expect(line(app)).toHaveCount(0, { timeout: 30_000 });

    // A keepsake's folder can't go to a stick that is pulled out by now. (A lock would not do here: whoever looks
    // after a PC, as on GitHub, may make a folder in a locked place all the same.)
    pc.picks(join(place('a stick'), 'pulled out'));
    await presses(app, /^Keepsake folder/);
    await expect(slip(app, words)).toBeVisible();
    pc.picks(other);
    await button(app, 'Try again').click();
    await expect(line(app)).toContainText('The keepsake is saved.', { timeout: 60_000 });
    expect(files(other)).toEqual(['For Emma']);
  } finally {
    for (const folder of [shut, good]) icacls(folder, '/reset');
  }
});

test('shutting down waits for a video that isn’t finished, and costs nothing', async ({ pc }) => {
  pieceOf(process.env.CI ? 20 : 120);
  const { app, place } = await boxWithMovie(pc, 1);
  const there = unfinished(pc, videoOf(pc).id);
  const nothing = { may: true, reason: '' };
  expect(pc.asksToShutDown()).toEqual(nothing);
  await presses(app);
  await expect.poll(() => there.has(0), FIRST_PIECE).toBe(true);
  expect(pc.asksToShutDown()).toEqual({ may: false, reason: CLOSING });
  // When it is critical, nobody is asked anything any more.
  expect(pc.asksToShutDown('critical').may).toBe(true);
  // They stayed, and it goes on.
  const soFar = there.pieces().length;
  await expect.poll(() => there.pieces().length, FIRST_PIECE).toBeGreaterThan(soFar);
  await button(app, 'Stop').click();
  await expect(line(app)).toHaveCount(0, { timeout: 30_000 });
  expect(pc.asksToShutDown()).toEqual(nothing);

  // They shut down all the same.
  const kept = there.pieces().length;
  await presses(app);
  await expect.poll(() => there.has(kept), FIRST_PIECE).toBe(true);
  pc.shutsDown();
  await pc.ended();
  expect(there.pieces().length).toBeGreaterThan(kept);
  expect(files(place)).toEqual([]);
  const again = await pc.open();
  await openBox(again, 'Emma');
  await expect(slip(again, OPENING)).toContainText('What’s made so far is kept.');
});

test('a movie that broke off is told of, also when the video is finished later', async ({ pc }) => {
  test.skip(Boolean(process.env.CI), 'the whole story would take ten minutes there');
  pieceOf(60);
  const app = await pc.open();
  await emptyBox(app, 'Emma');
  await pc.drops(
    app,
    pc.puts('Pictures', [...madeUpPhotos(1), brokenOff('VID_20090704_150000.mp4')]),
  );
  await expect(prints(app)).toHaveCount(2, { timeout: 90_000 });
  await added(app);
  pc.picks(join(pc.home, '..'));
  const there = unfinished(pc, videoOf(pc).id);
  await presses(app);
  await expect.poll(() => there.has(0), FIRST_PIECE).toBe(true);
  await button(app, 'Stop').click();
  await expect(line(app)).toHaveCount(0, { timeout: 30_000 });

  await presses(app);
  const words = 'The video is saved. One movie went along as a photo.';
  await expect(line(app)).toContainText(words, { timeout: PATIENCE / 2 });
});

const freePort = () =>
  new Promise<number>((found, fail) => {
    const server = createServer().once('error', fail);
    server.listen(0, '127.0.0.1', () => {
      const at = server.address();
      server.close(() => (at && typeof at === 'object' ? found(at.port) : fail(new Error('no'))));
    });
  });
