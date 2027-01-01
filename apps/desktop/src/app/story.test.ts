/** The story is told ahead while nothing goes on at the table, so that nobody waits for it after "Watch". */
import type { Project } from '@recherish/schema';
import { afterAll, beforeEach, expect, it, vi } from 'vitest';
import { lineBox } from '../../../../packages/themes/test/lineBox.ts';
import { sheetsOf } from '../../../../packages/themes/test/songSets.ts';

const page = new EventTarget();
vi.stubGlobal('window', page);
vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
vi.stubGlobal('document', new EventTarget());
vi.stubGlobal('localStorage', { getItem: () => null });
vi.stubGlobal('navigator', { storage: {} });
vi.useFakeTimers();

/** The moments in which the PC has nothing else to do, handed out by the test. */
let waiting: ((left: { timeRemaining: () => number }) => void)[] = [];
vi.stubGlobal('requestIdleCallback', (go: (typeof waiting)[number]) => waiting.push(go));
vi.stubGlobal('cancelIdleCallback', () => {
  waiting = [];
});
/** One such moment: it has time for so many turns, and says how many were taken. */
function rest(turns: number): number {
  let left = turns;
  const [go] = waiting.splice(0, 1);
  go?.({ timeRemaining: () => (left-- > 0 ? 50 : 0) });
  return turns - Math.max(left, 0);
}
function restTillDone(turns = 3): number {
  let moments = 0;
  while (waiting.length && moments < 2000) {
    rest(turns);
    moments++;
  }
  return moments;
}

Object.assign(window, { __recherishSongs: sheetsOf(['warm', 'bright']) });
const { useApp } = await import('./store.ts');
const { storyOf, tellOn } = await import('./story.ts');

const aBox = (photos = 24): Project => lineBox(['Emma'], photos, { favorite: 'soccer', movies: 2 });
const onTable = (project: Project) => useApp.setState({ screen: 'table', project });

beforeEach(() => {
  useApp.setState({ screen: 'boxes', project: null });
  waiting = [];
  vi.clearAllTimers();
});
afterAll(() => vi.useRealTimers());

it('is told once the table has been quiet for a while, and is there when they press Watch', () => {
  const box = aBox();
  onTable(box);
  expect(waiting).toHaveLength(0);
  vi.advanceTimersByTime(5000);
  expect(waiting).toHaveLength(1);
  // A little at a time: the table can be used meanwhile.
  expect(restTillDone()).toBeGreaterThan(2);
  expect(tellOn(box)).toBe(true);
  expect(storyOf(box)).toBe(storyOf(box));
});

it('is the very same story whether it was told ahead, in part, or not at all', () => {
  const [ahead, half, atOnce] = [aBox(), aBox(), aBox()];
  while (!tellOn(ahead));
  for (let i = 0; i < 4; i++) tellOn(half);
  const told = [ahead, half, atOnce].map(storyOf);
  const plain = told.map(({ keepsake, timeline }) =>
    JSON.stringify([keepsake.project, keepsake.line, timeline]),
  );
  expect(plain[1]).toBe(plain[0]);
  expect(plain[2]).toBe(plain[0]);
});

it('waits while somebody sorts, and then tells the box as it is now', () => {
  onTable(aBox(12));
  for (const photos of [13, 14, 15]) {
    vi.advanceTimersByTime(500);
    onTable(aBox(photos));
  }
  expect(waiting).toHaveLength(0);
  vi.advanceTimersByTime(5000);
  rest(2);
  const now = aBox(16);
  onTable(now);
  // What was begun for the box as it was is let go.
  expect(waiting).toHaveLength(0);
  vi.advanceTimersByTime(5000);
  restTillDone();
  expect(tellOn(now)).toBe(true);
  expect(storyOf(now).keepsake.project.assets).toHaveLength(18);
});

it('does nothing when the PC is busy, or when no box is open', () => {
  onTable(aBox());
  vi.advanceTimersByTime(5000);
  expect(rest(0)).toBe(0);
  expect(waiting).toHaveLength(1);
  useApp.setState({ screen: 'boxes', project: null });
  vi.advanceTimersByTime(5000);
  expect(waiting).toHaveLength(0);
});

it("never works under somebody's hands", () => {
  const box = aBox();
  onTable(box);
  vi.advanceTimersByTime(5000);
  rest(1);
  expect(waiting).toHaveLength(1);
  // They write on a back, or move a photo, which changes nothing in the box for a while.
  const move = Object.assign(new Event('pointermove'), { buttons: 1 });
  for (const touch of [new Event('pointerdown'), move, new Event('keydown'), new Event('wheel')]) {
    page.dispatchEvent(touch);
    expect(waiting).toHaveLength(0);
    vi.advanceTimersByTime(300);
    expect(waiting).toHaveLength(0);
  }
  vi.advanceTimersByTime(5000);
  expect(waiting).toHaveLength(1);
  // The mouse on its way to "Watch" holds nothing up.
  page.dispatchEvent(Object.assign(new Event('pointermove'), { buttons: 0 }));
  expect(waiting).toHaveLength(1);
  restTillDone();
  expect(tellOn(box)).toBe(true);
});

it('rests once everything is there, whatever they touch', async () => {
  onTable(aBox());
  vi.advanceTimersByTime(5000);
  restTillDone();
  await vi.advanceTimersByTimeAsync(10);
  restTillDone();
  page.dispatchEvent(new Event('pointerdown'));
  vi.advanceTimersByTime(5000);
  expect(waiting).toHaveLength(0);
});

it('has other music as soon as other songs are there', () => {
  const box = aBox(60);
  const songs = () => storyOf(box).timeline.sounds.filter((s) => s.kind === 'song').length;
  expect(songs()).toBeGreaterThan(0);
  Object.assign(window, { __recherishSongs: {} });
  expect(songs()).toBe(0);
  Object.assign(window, { __recherishSongs: sheetsOf(['warm', 'bright']) });
  expect(songs()).toBeGreaterThan(0);
});
