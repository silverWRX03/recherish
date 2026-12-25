import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { type Fault, fault, hearFaults, type Told, toTell } from './faults.ts';
import { KeepError } from './keeper.ts';

const pc = vi.hoisted(() => ({ app: true, told: [] as unknown[], broken: false }));
vi.mock('@tauri-apps/api/core', () => ({
  isTauri: () => pc.app,
  invoke: async (command: string, { fault }: { fault: unknown }) => {
    pc.told.push([command, fault]);
    if (pc.broken) throw { kind: 'failed', more: 'Emmeline' };
  },
}));

/** An error as Edge would have it, from these places in the app's own scripts. */
function from(err: Error, ...places: string[]): Error {
  const lines = places.map((place) => `    at ${place}`);
  err.stack = [`${err.name}: ${err.message}`, ...lines].join('\n');
  return err;
}

const script = 'https://tauri.localhost/assets/index-Ab_1.js';

beforeEach(() => {
  Object.assign(pc, { app: true, told: [], broken: false });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

it('tells the kind of error and where in our scripts, and nothing it says', () => {
  const err = from(
    new SyntaxError(`Unexpected token 'E', "Emmeline"... is not valid JSON`),
    'JSON.parse (<anonymous>)',
    `open (${script}:3:4056)`,
    `async ${script}:1:20`,
    'https://elsewhere.example/Quillhaven.js:7:8',
    `${script}?Emmeline:9:9`,
  );
  const told = toTell('open', err);
  expect(told).toEqual({
    what: 'open',
    kind: 'SyntaxError',
    trouble: null,
    at: [
      ['index-Ab_1.js', 3, 4056],
      ['index-Ab_1.js', 1, 20],
    ],
  } satisfies Told);
  expect(JSON.stringify(told)).not.toMatch(/Emmeline|Quillhaven/);
});

it('tells which trouble it was, from us and from the app itself', () => {
  const ours = toTell('save', new KeepError('no room', 'E:\\Emmeline'));
  expect(ours).toMatchObject({ kind: 'KeepError', trouble: 'no room' });
  expect(toTell('film', { kind: 'failed', more: 'Emmeline' })).toEqual({
    what: 'film',
    kind: null,
    trouble: 'failed',
    at: [],
  });
  for (const other of [undefined, null, 'Emmeline', ['Emmeline'], { kind: { Emmeline: 1 } }]) {
    expect(toTell('film', other)).toEqual({ what: 'film', kind: null, trouble: null, at: [] });
  }
});

it('a few places are enough', () => {
  const deep = Array.from({ length: 30 }, (_, i) => `${script}:1:${i + 1}`);
  expect(toTell('save', from(new Error(''), ...deep)).at).toHaveLength(5);
});

it('the console hears all of it, in a browser too, and the app only what is ours', () => {
  const err = new TypeError('Emmeline');
  pc.app = false;
  fault('song', err);
  expect(console.error).toHaveBeenLastCalledWith(err);
  expect(pc.told).toEqual([]);

  pc.app = true;
  fault('song', err);
  expect(console.error).toHaveBeenCalledTimes(2);
  expect(pc.told).toEqual([
    ['note_fault', { what: 'song', kind: 'TypeError', trouble: null, at: [] }],
  ]);
  // Whoever pressed "Stop" knows.
  fault('video', new KeepError('stopped', ''));
  expect(pc.told).toHaveLength(1);
});

it('one that comes again and again is told a while, and hides no other', async () => {
  pc.broken = true;
  for (let i = 0; i < 1000; i++) fault('shelf', new Error(''));
  expect(pc.told).toHaveLength(200);
  fault('lid', new Error(''));
  expect(pc.told).toHaveLength(201);
  // That the app doesn't take it is nobody's business: nothing is left uncaught.
  await new Promise((later) => setTimeout(later));
});

it('hears of what nobody has caught', () => {
  const hears = new Map<string, (e: unknown) => void>();
  vi.stubGlobal('window', {
    addEventListener: (what: string, hear: (e: unknown) => void) => hears.set(what, hear),
  });
  hearFaults();
  const at = { filename: script, lineno: 5, colno: 6 };
  const told = (): [Fault, string | null, number][] =>
    pc.told.map((one) => {
      const { what, kind, at } = (one as [string, Told])[1];
      return [what, kind, at.length];
    });
  hears.get('error')?.({ error: new RangeError('Emmeline'), message: 'Emmeline', ...at });
  hears.get('error')?.({ error: null, message: 'Script error.', ...at });
  hears.get('error')?.({ error: null, message: 'ResizeObserver loop completed', ...at });
  hears.get('unhandledrejection')?.({ reason: from(new Error('Emmeline'), `${script}:1:2`) });
  vi.unstubAllGlobals();
  expect(told()).toEqual([
    // Its own stack is of this test, not of our scripts.
    ['uncaught', 'RangeError', 1],
    ['uncaught', null, 1],
    ['rejected', 'Error', 1],
  ]);
  expect(JSON.stringify(pc.told)).not.toContain('Emmeline');
});
