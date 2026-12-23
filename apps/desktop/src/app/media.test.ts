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
  smallCopy: async (_: string, name: string) => name,
  wholePhoto: async (_: string, name: string) => name,
  makeCopiesAgain: async () => true,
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
