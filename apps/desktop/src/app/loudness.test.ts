/** Measuring how loud things are, in the background, and writing it into the box. */
import { type Asset, createProject, parseProject } from '@recherish/schema';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';

const BOX = '7d8f6a3e-52c1-4b8e-9f0d-3c1a2b4d5e6f';

/** What the program was asked to measure, in order, and what it answers. */
let asked: string[] = [];
let answers: Record<string, object> = {};
let left: string[] = [];
let unfinished: string | null = null;
/** How often it wanted to write something. */
let tried = 0;

vi.mock('@tauri-apps/api/core', () => ({
  isTauri: () => true,
  convertFileSrc: () => 'http://box/',
  Channel: class {},
  invoke: async (what: string, more: { id: string; asset: string }) => {
    if (what === 'unfinished_video') {
      // Trying without end, it would keep the test from ever ending.
      if (++tried > 50) stop();
      return unfinished;
    }
    if (what === 'loudness_left') left.push(more.id);
    if (what !== 'loudness' && what !== 'beats') return null;
    asked.push(what === 'beats' ? `the beat of ${more.asset}` : more.asset);
    await new Promise((done) => setTimeout(done, 1000));
    const answer = answers[asked.at(-1) as string];
    if (!answer) throw { kind: 'failed', more: 'torn' };
    return answer;
  },
}));
vi.mock('virtual:keepsake-page', () => ({ default: '' }));

const asset = (id: string, type: Asset['type'], ending: string): Asset => ({
  id,
  type,
  path: `media/originals/${id}.${ending}`,
  dateSource: 'unknown',
});

/** What the app needs around it, before any of it is loaded. */
function onThePC() {
  const page = new EventTarget();
  vi.stubGlobal('window', page);
  vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
  vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
}

let useApp: typeof import('./store.ts').useApp;
let loudness: typeof import('./loudness.ts');
// Loading the app takes seconds on a busy PC. Inside a test that would count as its time, and one that runs out
// of it goes on and measures in the next one's box.
beforeAll(async () => {
  onThePC();
  ({ useApp } = await import('./store.ts'));
  loudness = await import('./loudness.ts');
}, 120_000);

let stop: () => void = () => undefined;
const measures = (held: () => boolean) => {
  stop = loudness.measure(BOX, held);
};

function boxWith(...assets: Asset[]) {
  const project = createProject({
    projectId: BOX,
    seed: 7,
    title: 'For Emma',
    subjects: ['Emma'],
    occasion: 'graduation',
    themeId: 'family-table',
    themeVersion: 1,
    now: '2026-12-23T00:00:00.000Z',
  } as Parameters<typeof createProject>[0]);
  useApp.setState({ project: { ...project, assets }, screen: 'table', past: [], future: [] });
  return () => useApp.getState().project?.assets.map((a) => a.loud);
}

const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  onThePC();
  [asked, left, unfinished, tried] = [[], [], null, 0];
  answers = {
    'm1.mp4': { lufs: -31.2, peak: -9, until: 4, pauses: [2.4, 7.9] },
    'v1.wav': { lufs: -20, thins: 3, until: 3.5 },
  };
});
afterEach(() => {
  stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('measures movies and voices once, one after another, and no step can be undone', async () => {
  answers['quiet.avi'] = {};
  const loud = boxWith(
    asset('p1', 'image', 'jpg'),
    asset('m1', 'video', 'mp4'),
    { ...asset('m2', 'video', 'mp4'), loud: { lufs: -12, pauses: [] } },
    asset('v1', 'audio', 'wav'),
    asset('quiet', 'video', 'avi'),
  );
  measures(() => false);
  await pass(500);
  expect(asked).toEqual(['m1.mp4']);
  await pass(3_000);
  expect(asked).toEqual(['m1.mp4', 'v1.wav', 'quiet.avi']);
  // Written together. Only of a voice or a song is it worth knowing when it dies away.
  // And of a movie, where somebody in it stops for a moment.
  const all = [
    undefined,
    { lufs: -31.2, peak: -9, pauses: [2.4, 7.9] },
    { lufs: -12, pauses: [] },
    { lufs: -20, thins: 3, until: 3.5 },
    {},
  ];
  expect(loud()).toEqual(all);
  expect(useApp.getState().past).toEqual([]);
  expect(parseProject(useApp.getState().project).ok).toBe(true);
  await pass(60_000);
  expect(asked).toHaveLength(3);
  stop();
  expect(left).toEqual([BOX]);
});

it('writes down once what it found, also when that is not all it asked for', async () => {
  answers['s1.mp3'] = { lufs: -9 };
  answers['the beat of s1.mp3'] = { at: [0.5, 1, 1.5], bars: [0.5] };
  const loud = boxWith(asset('s1', 'audio', 'mp3'));
  measures(() => false);
  await pass(60_000);
  expect(loud()).toEqual([{ lufs: -9 }]);
  useApp.getState().commit('Songs', (p) => {
    p.theme.songs = ['s1'];
    return undefined;
  });
  await pass(60_000);
  expect(asked).toEqual(['s1.mp3', 'the beat of s1.mp3']);
  // How loud it is, and its beat.
  expect(tried).toBe(2);
});

it('finds the beat of their own songs, when all is measured, and of nothing else', async () => {
  const beat = { at: [0.5, 1, 1.5], bars: [0.5] };
  answers['s1.mp3'] = { lufs: -9 };
  answers['s2.mp3'] = { lufs: -12 };
  answers['the beat of s1.mp3'] = beat;
  boxWith(asset('s1', 'audio', 'mp3'), asset('v1', 'audio', 'wav'), asset('s2', 'audio', 'mp3'));
  const songs = (...ids: string[]) =>
    useApp.getState().commit('Songs', (p) => {
      p.theme.songs = ids;
      return undefined;
    });
  songs('s1');
  measures(() => false);
  await pass(6_000);
  expect(asked).toEqual(['s1.mp3', 'v1.wav', 's2.mp3', 'the beat of s1.mp3']);
  const beats = () => useApp.getState().project?.assets.map((a) => a.beat);
  expect(beats()).toEqual([beat, undefined, undefined]);
  // One that nobody can find is asked for once, and one that is chosen later gets its turn.
  songs('s1', 's2');
  await pass(9_000);
  expect(asked.slice(4)).toEqual(['the beat of s2.mp3']);
  expect(parseProject(useApp.getState().project).ok).toBe(true);
});

it('measures what comes in later, and one that is torn only once', async () => {
  const loud = boxWith(asset('torn', 'video', 'avi'));
  measures(() => false);
  await pass(2_000);
  useApp.getState().commit('Add', ({ assets }) => {
    assets.push(asset('m1', 'video', 'mp4'));
    return undefined;
  });
  await pass(2_000);
  expect(asked).toEqual(['torn.avi', 'm1.mp4']);
  expect(loud()).toEqual([undefined, { lufs: -31.2, peak: -9, pauses: [2.4, 7.9] }]);
  // Taken away again and brought back, it is written once more without being measured.
  useApp.getState().undo();
  useApp.getState().redo();
  await pass(2_000);
  expect(loud()).toEqual([undefined, { lufs: -31.2, peak: -9, pauses: [2.4, 7.9] }]);
  expect(asked).toHaveLength(2);
});

it('writes nothing while the story is watched, or while a video of it may still be finished', async () => {
  const loud = boxWith(asset('m1', 'video', 'mp4'));
  let watched = true;
  measures(() => watched);
  await pass(20_000);
  expect([asked, loud()]).toEqual([['m1.mp4'], [undefined]]);
  [watched, unfinished] = [false, 'once'];
  await pass(20_000);
  expect(loud()).toEqual([undefined]);
  unfinished = null;
  await pass(4_000);
  expect(loud()).toEqual([{ lufs: -31.2, peak: -9, pauses: [2.4, 7.9] }]);
});

it('listens once more to what an older Recherish measured, and never to one it can say nothing of', async () => {
  answers = {
    'm1.mp4': { lufs: -31.2, peak: -9, pauses: [3] },
    'm2.mp4': { lufs: -12 },
    'v1.wav': { lufs: -20, thins: 4.2 },
  };
  const before = { lufs: -31.2, peak: -9 };
  const loud = boxWith(
    { ...asset('m1', 'video', 'mp4'), loud: before },
    { ...asset('m2', 'video', 'mp4'), loud: { lufs: -12 } },
    { ...asset('quiet', 'video', 'avi'), loud: {} },
    { ...asset('v1', 'audio', 'wav'), loud: { lufs: -20 } },
    { ...asset('v2', 'audio', 'wav'), loud: { lufs: -20, thins: 5 } },
  );
  measures(() => false);
  await pass(60_000);
  expect(asked).toEqual(['m1.mp4', 'm2.mp4', 'v1.wav']);
  expect(loud()).toEqual([
    { ...before, pauses: [3] },
    { lufs: -12, pauses: [] },
    {},
    { lufs: -20, thins: 4.2 },
    { lufs: -20, thins: 5 },
  ]);
});
