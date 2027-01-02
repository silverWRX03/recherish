/** Home movies fetched by scene: two prints of one tape play two copies, and show two stills. */
import { createProject, type Node, type Project } from '@recherish/schema';
import { beforeEach, expect, it, vi } from 'vitest';
import { KeepError, type MovieCopy, type PartOfMovie } from './keeper.ts';

let asked: string[] = [];
let soon: string[] = [];
/** The window plays the tape as it is, or needs copies of its scenes. */
let plays = false;
/** The copy being made is let go of before it is there. */
let stopped = false;
/** Small copies that lie on the PC, and what was asked of it. Without a list, all of them. */
let copies: Set<string> | undefined;
let askedCopies: string[] = [];
/** What small copies were to be made of, and what came of it. */
let remade: string[] = [];
let makes: boolean | 'nowhere' = true;
/** Pictures the window has begun to fetch and doesn't have yet. */
let coming: { src: string; comes: () => void; fails: () => void }[] = [];
let slow = false;
const said = ({ name, startSec, endSec, louder }: PartOfMovie) =>
  `${name} ${startSec}-${endSec}${louder ? ` ${louder} dB louder` : ''}`;

vi.mock('./songs.ts', () => ({ songAddress: () => null }));
vi.mock('./storage.ts', () => ({
  movie: async (_: string, part: PartOfMovie, anyway: boolean): Promise<MovieCopy> => {
    asked.push(`${said(part)}${anyway ? ' again' : ''}`);
    if (stopped) throw new KeepError('stopped', '');
    if (plays) return { src: 'the tape', startSec: 0, endSec: Number.POSITIVE_INFINITY };
    return { src: `copy of ${said(part)}`, startSec: part.startSec, endSec: part.endSec };
  },
  moviesSoon: (_: string, parts: PartOfMovie[]) => {
    soon = parts.map(said);
  },
  sceneStill: async (_: string, name: string, sec: number) => `still of ${name} at ${sec}`,
  // As on the PC: an address, with nothing fetched yet.
  smallCopy: async (_: string, name: string) => {
    askedCopies.push(name);
    return !copies || copies.has(name) ? name : null;
  },
  wholePhoto: async (_: string, name: string) => name,
  makeCopiesAgain: async (_: string, name: string, large: boolean) => {
    remade.push(`${name}${large ? ' large' : ''}`);
    return makes;
  },
}));

vi.mock('./songs.ts', () => ({ songAddress: () => undefined }));

const print = (id: string, videoPart?: { startSec: number; endSec: number }): Node => ({
  id,
  kind: 'video',
  assetId: 'tape',
  groupId: 'root',
  quarterTurns: 0,
  transform: { x: 0, y: 0, scale: 1, rotationDeg: 0 },
  ...(videoPart ? { videoPart } : {}),
});

function box(...nodes: Node[]): Project {
  const p = createProject({
    projectId: '7d8f6a3e-52c1-4b8e-9f0d-3c1a2b4d5e6f',
    seed: 7,
    subjects: ['Emma'],
    occasion: 'graduation',
    now: '2026-12-23T00:00:00.000Z',
  });
  const tape = { id: 'tape', type: 'video', path: 'media/originals/tape.avi', durationSec: 7200 };
  const asset = { ...tape, originalName: 'tape.avi', width: 720, height: 576, dateSource: 'exif' };
  return { ...p, assets: [asset as Project['assets'][number]], nodes };
}

const settled = () => new Promise((done) => setTimeout(done, 5));

async function cacheOf(p: Project) {
  const { MediaCache } = await import('./media.ts');
  const media = new MediaCache(p.projectId);
  media.setProject(p, 8);
  return media;
}

beforeEach(() => {
  asked = [];
  soon = [];
  plays = false;
  stopped = false;
  copies = undefined;
  askedCopies = [];
  remade = [];
  makes = true;
  coming = [];
  slow = false;
  vi.stubGlobal(
    'Image',
    class {
      onload = () => {};
      onerror = () => {};
      set src(src: string) {
        if (!src) return;
        if (slow) coming.push({ src, comes: () => this.onload(), fails: () => this.onerror() });
        else queueMicrotask(() => this.onload());
      }
    },
  );
  vi.stubGlobal('requestAnimationFrame', (fn: () => void) => setTimeout(fn, 0));
});

const FIRST = print('n-tape', { startSec: 60, endSec: 70 });
const LATER = print('n-tape-2', { startSec: 3600, endSec: 3700 });

it('gives each print the copy of its own scene', async () => {
  const media = await cacheOf(box(FIRST, LATER));
  expect(media.movieFor('tape', 'n-tape')).toBeUndefined();
  expect(media.movieFor('tape', 'n-tape-2')).toBeUndefined();
  await settled();
  expect(asked).toEqual(['tape.avi 60-70', 'tape.avi 3600-3700']);
  expect(media.movieFor('tape', 'n-tape')).toMatchObject({ startSec: 60 });
  expect(media.movieFor('tape', 'n-tape-2')).toMatchObject({ startSec: 3600 });
  // Asked for by itself, a movie is its first print.
  expect(media.movieFor('tape')).toMatchObject({ startSec: 60 });
});

it('fetches a movie that plays as it is only once', async () => {
  plays = true;
  const media = await cacheOf(box(FIRST, LATER));
  media.movieFor('tape', 'n-tape');
  await settled();
  expect(media.movieFor('tape', 'n-tape-2')).toMatchObject({ src: 'the tape' });
  // Another scene of it is there at once.
  media.setProject(box(print('n-tape', { startSec: 5, endSec: 9 }), LATER), 8);
  expect(media.movieFor('tape', 'n-tape')).toMatchObject({ src: 'the tape' });
  expect(asked).toHaveLength(1);
});

it('asks for another copy when another scene is chosen, and again after Undo', async () => {
  const media = await cacheOf(box(FIRST));
  media.movieFor('tape', 'n-tape');
  await settled();
  media.setProject(box(print('n-tape', { startSec: 60, endSec: 90 })), 8);
  expect(media.movieFor('tape', 'n-tape')).toBeUndefined();
  await settled();
  // The PC has thrown the first copy away by now, or it hasn't: it is the one to say.
  media.setProject(box(FIRST), 8);
  expect(media.movieFor('tape', 'n-tape')).toBeUndefined();
  await settled();
  expect(asked).toEqual(['tape.avi 60-70', 'tape.avi 60-90', 'tape.avi 60-70']);
});

it('plays a scene somebody only tries out, and lets go of it again', async () => {
  const { TRIED } = await import('./media.ts');
  const media = await cacheOf(box(FIRST));
  media.tryOut('tape', { startSec: 900, endSec: 910 });
  expect(media.movieFor('tape', TRIED)).toBeUndefined();
  await settled();
  expect(media.movieFor('tape', TRIED)).toMatchObject({ startSec: 900 });
  media.readyMovies([TRIED]);
  expect(soon).toEqual(['tape.avi 900-910', 'tape.avi 60-70']);
  // The box is another one meanwhile, such as after a sound was measured: it is still being tried.
  media.setProject(box(FIRST, LATER), 8);
  expect(media.movieFor('tape', TRIED)).toMatchObject({ startSec: 900 });
  // The print plays what it played.
  media.movieFor('tape', 'n-tape');
  await settled();
  expect(media.movieFor('tape', 'n-tape')).toMatchObject({ startSec: 60 });
  media.tryOut('tape', null);
  media.readyMovies();
  expect(soon).toEqual(['tape.avi 60-70', 'tape.avi 3600-3700']);
});

it('says which copies are wanted: every scene on the table, the ones needed first in front', async () => {
  const media = await cacheOf(box(FIRST, LATER, print('n-tape-3', { startSec: 60, endSec: 70 })));
  media.readyMovies();
  expect(soon).toEqual(['tape.avi 60-70', 'tape.avi 3600-3700']);
  media.readyMovies(['n-tape-2']);
  expect(soon).toEqual(['tape.avi 3600-3700', 'tape.avi 60-70']);
});

it('leaves one scene its still when its copy never plays, and the other its movie', async () => {
  vi.stubGlobal('URL', Object.assign(URL, { revokeObjectURL: () => undefined }));
  const media = await cacheOf(box(FIRST, LATER));
  media.movieFor('tape', 'n-tape');
  media.movieFor('tape', 'n-tape-2');
  await settled();
  media.movieFailed('tape', 'n-tape-2');
  await settled();
  expect(asked.at(-1)).toBe('tape.avi 3600-3700 again');
  media.movieFailed('tape', 'n-tape-2');
  expect(media.movieFor('tape', 'n-tape-2')).toBeNull();
  expect(media.movieFor('tape', 'n-tape')).toMatchObject({ startSec: 60 });
});

it('shows a chosen scene by its own still, and any other movie by the one it came with', async () => {
  const media = await cacheOf(box(print('n-tape'), LATER));
  media.srcFor('tape', 400, 'n-tape');
  media.srcFor('tape', 400, 'n-tape-2');
  await settled();
  expect(media.srcFor('tape', 400, 'n-tape')).toBe('tape-480.jpg');
  expect(media.srcFor('tape', 400, 'n-tape-2')).toBe('still of tape.avi at 3600');
  expect(media.srcFor('tape', 400)).toBe('tape-480.jpg');
});

it('plays a louder copy once a movie is found to be too quiet', async () => {
  const before = box(FIRST);
  const media = await cacheOf(before);
  media.movieFor('tape', 'n-tape');
  await settled();
  const [tape] = before.assets;
  if (!tape) throw new Error('there is a tape');
  media.setProject({ ...before, assets: [{ ...tape, loud: { lufs: -26, peak: -9 } }] }, 8);
  expect(media.movieFor('tape', 'n-tape')).toBeUndefined();
  await settled();
  media.readyMovies();
  expect(asked).toEqual(['tape.avi 60-70', 'tape.avi 60-70 6 dB louder']);
  expect(soon).toEqual(['tape.avi 60-70 6 dB louder']);
  // One that is loud enough keeps the copy it has.
  const again = await cacheOf(before);
  again.movieFor('tape', 'n-tape');
  await settled();
  again.setProject({ ...before, assets: [{ ...tape, loud: { lufs: -15, peak: -1 } }] }, 8);
  expect(again.movieFor('tape', 'n-tape')).toMatchObject({ startSec: 60 });
});

it('asks again for a scene whose copy was let go of, once it is shown after all', async () => {
  const media = await cacheOf(box(FIRST));
  stopped = true;
  media.movieFor('tape', 'n-tape');
  await settled();
  stopped = false;
  expect(media.movieFor('tape', 'n-tape')).toBeUndefined();
  await settled();
  expect(media.movieFor('tape', 'n-tape')).toMatchObject({ startSec: 60 });
});

/** A box with so many photos, all of them on the table. */
function photos(count: number): Project {
  const p = box();
  const [tape] = p.assets;
  const assets = Array.from({ length: count }, (_, i) => ({
    ...(tape as Project['assets'][number]),
    id: `p${i}`,
    type: 'image' as const,
    path: `media/originals/p${i}.jpg`,
  }));
  return { ...p, assets };
}

const fetched = () => coming.map((c) => c.src);

it('gives a print its picture only once that has come, and a smaller one until then', async () => {
  slow = true;
  const media = await cacheOf(photos(1));
  void media.warm(['p0']);
  await settled();
  // Its address is known by now. A print that got it would be bare paper.
  expect(fetched()).toEqual(['p0-160.jpg']);
  expect(media.srcFor('p0', 400)).toBeUndefined();
  coming[0]?.comes();
  await settled();
  expect(media.srcFor('p0', 400)).toBe('p0-160.jpg');
  expect(fetched()).toEqual(['p0-160.jpg', 'p0-480.jpg']);
  coming[1]?.comes();
  await settled();
  expect(media.srcFor('p0', 400)).toBe('p0-480.jpg');
});

it('shows a whole photo only once it has come, and a small copy until then', async () => {
  const media = await cacheOf(photos(1));
  media.srcFor('p0', 1200);
  await settled();
  slow = true;
  // To have it before there is a print, it is too large.
  expect(await media.fetchFor('p0', 3000)).toBe('p0-1280.jpg');
  expect(fetched()).toEqual([]);
  expect(media.srcFor('p0', 3000)).toBe('p0-1280.jpg');
  await settled();
  expect(fetched()).toEqual(['p0.jpg']);
  // Its address is known by now. A print that comes back into the picture would be bare paper with it.
  expect(media.srcFor('p0', 3000)).toBe('p0-1280.jpg');
  coming[0]?.comes();
  await settled();
  expect(media.srcFor('p0', 3000)).toBe('p0.jpg');
  // One that can't be shown leaves its print what it has, and isn't asked for again and again.
  const other = await cacheOf(photos(1));
  other.srcFor('p0', 3000);
  await settled();
  coming.at(-1)?.fails();
  coming.at(-2)?.comes();
  await settled();
  const before = fetched().length;
  other.srcFor('p0', 3000);
  await settled();
  expect(fetched()).toHaveLength(before);
});

/** Which photos are here whole. */
const wholes = (media: object) =>
  [...(media as { urls: Map<string, string> }).urls.keys()]
    .filter((key) => key.endsWith(':0'))
    .map((key) => key.split(':')[0]);

it('holds a whole photo while a print shows it, and only the last two a moment longer', async () => {
  vi.useFakeTimers();
  try {
    const media = await cacheOf(photos(20));
    /** The page is drawn, with these photos large and another one small. */
    const drawn = async (...large: number[]) => {
      for (const i of large) media.srcFor(`p${i}`, 3000);
      media.srcFor('p19', 100);
      await vi.advanceTimersByTimeAsync(20);
    };
    for (let n = 0; n < 9; n++) await drawn(0, 1, 2, 3);
    expect(wholes(media)).toEqual(['p0', 'p1', 'p2', 'p3']);
    // However long nothing is drawn, what is in the picture stays.
    await vi.advanceTimersByTimeAsync(60_000);
    for (let n = 0; n < 9; n++) await drawn(0, 1, 2, 3);
    expect(wholes(media)).toEqual(['p0', 'p1', 'p2', 'p3']);
    // Fast from one to the next: two may wait for the camera to turn back, for two seconds.
    for (let i = 4; i < 12; i++) for (let n = 0; n < 5; n++) await drawn(i);
    expect(wholes(media)).toEqual(['p9', 'p10', 'p11']);
    for (let n = 0; n < 150; n++) await drawn(11);
    expect(wholes(media)).toEqual(['p11']);
    for (let n = 0; n < 150; n++) await drawn();
    expect(wholes(media)).toEqual([]);
  } finally {
    vi.useRealTimers();
  }
});

it('holds no more of them when they come after their prints have gone', async () => {
  const media = await cacheOf(photos(9));
  for (let i = 0; i < 8; i++) media.srcFor(`p${i}`, 100);
  await settled();
  slow = true;
  for (let i = 0; i < 8; i++) media.srcFor(`p${i}`, 3000);
  await settled();
  for (let n = 0; n < 5; n++) {
    media.srcFor('p8', 100);
    await settled();
  }
  for (const one of coming) one.comes();
  await settled();
  expect(fetched()).toContain('p7.jpg');
  expect(wholes(media).length).toBeLessThanOrEqual(2);
});

it('fetches the rest of a large box a few at a time, after what a print waits for', async () => {
  slow = true;
  const media = await cacheOf(photos(300));
  void media.warm(Array.from({ length: 300 }, (_, i) => `p${i}`));
  await settled();
  expect(fetched()).toHaveLength(4);
  // Fifty prints come into the picture at once.
  for (let i = 100; i < 150; i++) media.srcFor(`p${i}`, 100);
  await settled();
  expect(coming.length).toBe(16);
  for (let n = 0; n < 54; n++) {
    coming[n]?.comes();
    await settled();
  }
  const first = fetched().slice(0, 54);
  for (let i = 100; i < 150; i++) expect(first).toContain(`p${i}-160.jpg`);
  media.dispose();
});

it('brings what was asked for last first, and lets a photo of the rest of the box go before', async () => {
  slow = true;
  const media = await cacheOf(photos(60));
  // A whole table, more than are fetched at a time, and behind it the rest of the box.
  for (let i = 0; i < 30; i++) media.srcFor(`p${i}`, 100);
  void media.warm(['p50', 'p51', 'p52', 'p53']);
  await settled();
  expect(coming).toHaveLength(16);
  // Now Watch wants two others, and one that would have had its turn at the very end.
  media.srcFor('p40', 100);
  media.srcFor('p41', 100);
  let here = false;
  void media.fetchFor('p52', 100).then(() => {
    here = true;
  });
  for (let n = 0; n < 3; n++) coming[n]?.comes();
  await settled();
  expect(fetched().slice(16)).toEqual(['p52-160.jpg', 'p41-160.jpg', 'p40-160.jpg']);
  // It is waited for, though it was on its way before.
  expect(here).toBe(false);
  coming[16]?.comes();
  await settled();
  expect(here).toBe(true);
  expect(media.srcFor('p52', 100)).toBe('p52-160.jpg');
  media.dispose();
});

it('makes a small copy again that is gone or torn, once, and then goes on without it', async () => {
  const media = await cacheOf(photos(2));
  copies = new Set();
  media.srcFor('p0', 100);
  await settled();
  // Asked for, made again, asked for once more.
  expect(askedCopies).toEqual(['p0-160.jpg', 'p0-160.jpg']);
  for (let n = 0; n < 5; n++) {
    expect(media.srcFor('p0', 100)).toBeUndefined();
    await settled();
  }
  expect(askedCopies).toHaveLength(2);

  copies = undefined;
  slow = true;
  media.srcFor('p1', 100);
  await settled();
  coming[0]?.fails();
  await settled();
  coming[1]?.comes();
  await settled();
  expect(media.srcFor('p1', 100)).toBe('p1-160.jpg');
});

it('gives the place of a copy that never comes to the next, and may ask for it again', async () => {
  slow = true;
  vi.useFakeTimers();
  try {
    const media = await cacheOf(photos(20));
    // More than are fetched at a time, and no answer comes to any of the first.
    for (let i = 0; i < 20; i++) media.srcFor(`p${i}`, 100);
    await vi.advanceTimersByTimeAsync(100);
    expect(fetched()).toHaveLength(16);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fetched().slice(16)).toEqual([19, 18, 17, 16].map((i) => `p${i}-160.jpg`));
    coming[16]?.comes();
    await vi.advanceTimersByTimeAsync(100);
    expect(media.srcFor('p19', 100)).toBe('p19-160.jpg');
    // It isn't taken for one that is gone: nothing is made again, and the next time it may come.
    expect(askedCopies).toHaveLength(20);
    expect(media.srcFor('p0', 100)).toBeUndefined();
    await vi.advanceTimersByTimeAsync(100);
    coming[20]?.comes();
    await vi.advanceTimersByTimeAsync(100);
    expect(media.srcFor('p0', 100)).toBe('p0-160.jpg');
  } finally {
    vi.useRealTimers();
  }
});

it('leaves the page most of its time where it takes long to draw, as with ten thousand photos', async () => {
  const media = await cacheOf(box());
  let told = 0;
  let wanted = 0;
  /** How many were wanted when the page was last told and none was on its way any more. */
  let knows = 0;
  media.subscribe(() => {
    told++;
    if (media.pending === 0) knows = wanted;
    const from = performance.now();
    while (performance.now() - from < 100);
  });
  const began = performance.now();
  while (performance.now() - began < 1500) {
    media.srcFor(`p${wanted++}`, 100);
    await new Promise((done) => setTimeout(done, 1));
  }
  // One drawing after the other would be about fourteen.
  expect(told).toBeGreaterThan(1);
  expect(told).toBeLessThan(6);
  // And nothing that came is left untold.
  await expect.poll(() => knows, { timeout: 3000 }).toBe(wanted);
});

it('has the largest small copy made when it is wanted, and not before', async () => {
  const media = await cacheOf(photos(1));
  copies = new Set();
  media.srcFor('p0', 100);
  await settled();
  expect(remade).toEqual(['p0.jpg']);
  media.srcFor('p0', 1200);
  media.srcFor('p0', 400);
  await settled();
  expect(remade).toEqual(['p0.jpg', 'p0.jpg large']);
});

it('shows the small copy of a photo that is nowhere, until its folder is added again', async () => {
  const media = await cacheOf(photos(2));
  copies = new Set(['p0-480.jpg']);
  makes = 'nowhere';
  for (let n = 0; n < 5; n++) {
    media.srcFor('p0', 1200);
    media.srcFor('p1', 100);
    media.srcFor('p0', 400);
    await settled();
  }
  expect(media.srcFor('p0', 1200)).toBe('p0-480.jpg');
  expect(media.srcFor('p1', 100)).toBeUndefined();
  // Asked once for each, not every time the page is drawn, and nothing is tried here in the page.
  expect([...remade].sort()).toEqual(['p0.jpg', 'p0.jpg large', 'p1.jpg']);

  copies = undefined;
  makes = true;
  const before = media.version;
  media.foundAgain(['p0', 'p1']);
  await settled();
  expect(media.version).toBeGreaterThan(before);
  media.srcFor('p0', 1200);
  media.srcFor('p1', 100);
  await settled();
  expect(media.srcFor('p0', 1200)).toBe('p0-1280.jpg');
  expect(media.srcFor('p1', 100)).toBe('p1-160.jpg');
});
