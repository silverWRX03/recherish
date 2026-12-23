/** Measuring how loud things are, in the background, and writing it into the box. */
import { type Asset, createProject, parseProject } from '@recherish/schema';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const BOX = '7d8f6a3e-52c1-4b8e-9f0d-3c1a2b4d5e6f';

/** What the program was asked to measure, in order, and what it answers. */
let asked: string[] = [];
let answers: Record<string, object> = {};
let left: string[] = [];
let unfinished: string | null = null;

vi.mock('@tauri-apps/api/core', () => ({
  isTauri: () => true,
  convertFileSrc: () => 'http://box/',
  Channel: class {},
  invoke: async (what: string, more: { id: string; asset: string }) => {
    if (what === 'unfinished_video') return unfinished;
    if (what === 'loudness_left') left.push(more.id);
    if (what !== 'loudness') return null;
    asked.push(more.asset);
    await new Promise((done) => setTimeout(done, 1000));
    const answer = answers[more.asset];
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

async function boxWith(...assets: Asset[]) {
  const { useApp } = await import('./store.ts');
  const { measure } = await import('./loudness.ts');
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
  const loud = () => useApp.getState().project?.assets.map((a) => a.loud);
  return { useApp, measure, loud };
}

const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetModules();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const page = new EventTarget();
  vi.stubGlobal('window', page);
  vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
  vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
  [asked, left, unfinished] = [[], [], null];
  answers = { 'm1.mp4': { lufs: -31.2, peak: -9, until: 4 }, 'v1.wav': { lufs: -20, until: 3.5 } };
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('measures movies and voices once, one after another, and no step can be undone', async () => {
  answers['quiet.avi'] = {};
  const { useApp, measure, loud } = await boxWith(
    asset('p1', 'image', 'jpg'),
    asset('m1', 'video', 'mp4'),
    { ...asset('m2', 'video', 'mp4'), loud: { lufs: -12 } },
    asset('v1', 'audio', 'wav'),
    asset('quiet', 'video', 'avi'),
  );
  const stop = measure(BOX, () => false);
  await pass(500);
  expect(asked).toEqual(['m1.mp4']);
  await pass(3_000);
  expect(asked).toEqual(['m1.mp4', 'v1.wav', 'quiet.avi']);
  // Written together. Only of a voice or a song is it worth knowing when it dies away.
  const all = [undefined, { lufs: -31.2, peak: -9 }, { lufs: -12 }, { lufs: -20, until: 3.5 }, {}];
  expect(loud()).toEqual(all);
  expect(useApp.getState().past).toEqual([]);
  expect(parseProject(useApp.getState().project).ok).toBe(true);
  await pass(60_000);
  expect(asked).toHaveLength(3);
  stop();
  expect(left).toEqual([BOX]);
});

it('measures what comes in later, and one that is torn only once', async () => {
  const { useApp, measure, loud } = await boxWith(asset('torn', 'video', 'avi'));
  const stop = measure(BOX, () => false);
  await pass(2_000);
  useApp.getState().commit('Add', ({ assets }) => {
    assets.push(asset('m1', 'video', 'mp4'));
    return undefined;
  });
  await pass(2_000);
  expect(asked).toEqual(['torn.avi', 'm1.mp4']);
  expect(loud()).toEqual([undefined, { lufs: -31.2, peak: -9 }]);
  // Taken away again and brought back, it is written once more without being measured.
  useApp.getState().undo();
  useApp.getState().redo();
  await pass(2_000);
  expect(loud()).toEqual([undefined, { lufs: -31.2, peak: -9 }]);
  expect(asked).toHaveLength(2);
  stop();
});

it('writes nothing while the story is watched, or while a video of it may still be finished', async () => {
  const { measure, loud } = await boxWith(asset('m1', 'video', 'mp4'));
  let watched = true;
  const stop = measure(BOX, () => watched);
  await pass(20_000);
  expect([asked, loud()]).toEqual([['m1.mp4'], [undefined]]);
  [watched, unfinished] = [false, 'once'];
  await pass(20_000);
  expect(loud()).toEqual([undefined]);
  unfinished = null;
  await pass(4_000);
  expect(loud()).toEqual([{ lufs: -31.2, peak: -9 }]);
  stop();
});
