/** Closing the window on the PC, when the disk won't take the last change just then. */
import { createProject } from '@recherish/schema';
import { SAVE_NOW } from '@recherish/table';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

/** What the page asked of the program, in order. */
let asked: string[] = [];
/** How many more saves go wrong, and how. */
let trouble: { times: number; kind: string } = { times: 0, kind: 'failed' };
let onDisk: string | null = null;
/** The window is there to be seen, and a program that knows how to bring it back. */
let inSight = true;
let comesBack = true;
/** The window has closed for good, and the page with it. */
let gone = false;
/** The one box on the shelf, and the drive it is on when that can't be reached. */
let shelf: { id: string; away?: { drive: string } }[] = [];
/** The box whose drive is away, and whether it is only asleep: then it says nothing at all for now. */
let away: { id: string; asleep: boolean } | null = null;
/** Every box as it is on its disk, by its number. */
let kept: Record<string, string> = {};

vi.mock('@tauri-apps/api/core', () => ({
  isTauri: () => true,
  convertFileSrc: () => 'http://box/',
  Channel: class {},
  invoke: async (what: string, more?: { id?: string; text?: string }) => {
    if (gone) return new Promise(() => undefined);
    // For its diary, and nothing it is asked for.
    if (what === 'note_fault') return null;
    while (away?.asleep && more?.id === away.id) await new Promise((r) => setTimeout(r, 50));
    if (away && more?.id === away.id) throw { kind: 'away', more: 'not there' };
    if (what === 'open_box' && more?.id && kept[more.id]) return { text: kept[more.id] };
    if (what === 'list_boxes') {
      const some = shelf.some((b) => b.away);
      return { boxes: structuredClone(shelf), unreadable: 0, away: some };
    }
    if (what === 'bring_in') return [];
    if (what === 'take_off') shelf = shelf.filter((b) => b.id !== more?.id);
    if (what === 'save_box') {
      if (trouble.times-- > 0) {
        asked.push('save failed');
        throw { kind: trouble.kind, more: 'held' };
      }
      kept[more?.id as string] = more?.text as string;
      onDisk = (JSON.parse(more?.text as string) as { meta: { title: string } }).meta.title;
    }
    if (what === 'stay_open') {
      if (!comesBack) throw 'Command stay_open not found';
      inSight = true;
    }
    if (what === 'close_anyway') void closes();
    asked.push(what);
    if (what === 'all_saved') gone = !inSight;
    return null;
  },
}));

/** What window.rs does: the page is told, and the window is hidden. */
function closes() {
  inSight = false;
  return (window as unknown as { __recherishClosing: () => Promise<void> }).__recherishClosing();
}

/** The app, loaded afresh for each test: it remembers what isn't saved yet, and who is talking. */
let app: typeof import('./store.ts');

const EMMA = '7d8f6a3e-52c1-4b8e-9f0d-3c1a2b4d5e6f';
const LIAM = '0b8e6f0c-5a3d-4c1e-9f27-3d1a5b7c9e20';

const boxFor = (name: string, projectId: string) =>
  createProject({
    projectId,
    seed: 7,
    title: `For ${name}`,
    subjects: [name],
    occasion: 'graduation',
    themeId: 'family-table',
    themeVersion: 1,
    now: '2026-12-23T00:00:00.000Z',
  } as Parameters<typeof createProject>[0]);

async function boxOpen() {
  const { useApp } = app;
  const project = boxFor('Emma', EMMA);
  useApp.setState({ project, screen: 'table', past: [], future: [], notSaved: null });
  await pass(700);
  asked = [];
  const rename = (title: string) =>
    useApp.getState().commit('Rename', (draft) => {
      draft.meta.title = title;
      return undefined;
    });
  return { useApp, rename };
}

const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

// Loading the app takes seconds on a busy PC. Inside a test that would count as its time, and one that runs out
// of it goes on and writes into the next one's lists.
beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const page = new EventTarget();
  vi.stubGlobal('window', page);
  vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
  vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
  trouble = { times: 0, kind: 'failed' };
  asked = [];
  gone = false;
  shelf = [];
  away = null;
  kept = {};
  onDisk = null;
  inSight = true;
  comesBack = true;
  app = await import('./store.ts');
}, 120_000);
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('says that a change could not be saved, saves it by itself, and takes the words away', async () => {
  const { useApp, rename } = await boxOpen();
  trouble.times = 1;
  rename('For Em');
  await pass(600);
  expect(useApp.getState().problem).toBe('Your last change could not be saved.');
  await pass(2_000);
  expect(onDisk).toBe('For Em');
  expect(useApp.getState().problem).toBeNull();
});

it('closes at once when all is well, with what was being typed', async () => {
  const { rename } = await boxOpen();
  window.addEventListener(SAVE_NOW, () => rename('typed last'), { once: true });
  await closes();
  expect(asked).toEqual(['save_box', 'all_saved']);
  expect(onDisk).toBe('typed last');
});

it('tries again while it closes, and nobody is asked', async () => {
  const { rename } = await boxOpen();
  trouble.times = 3;
  rename('For Em');
  void closes();
  await pass(3_000);
  expect(asked).toEqual(['save failed', 'save failed', 'save failed', 'save_box', 'all_saved']);
  expect(onDisk).toBe('For Em');
  expect(inSight).toBe(false);
});

it('comes back and asks when it can’t be saved, and goes on trying when they stay', async () => {
  const { useApp, rename } = await boxOpen();
  trouble.times = 1000;
  rename('For Em');
  void closes();
  await pass(3_500);
  expect(inSight).toBe(true);
  expect(useApp.getState().notSaved?.words).toBe('Your last change isn’t saved.');
  expect(asked).not.toContain('all_saved');
  app.stayHere();
  trouble.times = 0;
  await pass(30_000);
  expect(onDisk).toBe('For Em');
  // They stayed: it doesn't close under their hands.
  expect(asked).not.toContain('close_anyway');
  expect(inSight).toBe(true);
});

it('closes by itself when it could be saved while they were asked', async () => {
  const { rename } = await boxOpen();
  trouble = { times: 1000, kind: 'no room' };
  rename('For Em');
  void closes();
  await pass(3_500);
  expect(inSight).toBe(true);
  trouble.times = 0;
  await pass(30_000);
  expect(onDisk).toBe('For Em');
  expect(asked.at(-1)).toBe('all_saved');
});

it.each(['Close', 'X'])(
  'closes without it when they say so, or press the X again: %s',
  async (how) => {
    const { useApp, rename } = await boxOpen();
    trouble = { times: 1000, kind: 'no room' };
    rename('For Em');
    void closes();
    await pass(3_500);
    expect(useApp.getState().notSaved?.words).toBe(
      'This PC is full. Your last change isn’t saved.',
    );
    await pass(1_500);
    if (how === 'Close') app.closeUnsaved();
    else void closes();
    await pass(3_500);
    expect(asked.at(-1)).toBe('all_saved');
    expect(asked.filter((a) => a === 'stay_open')).toHaveLength(1);
  },
);

it('closes as before when the window can’t come back', async () => {
  const { rename } = await boxOpen();
  comesBack = false;
  trouble.times = 1000;
  rename('For Em');
  void closes();
  await pass(3_500);
  expect(asked.at(-1)).toBe('all_saved');
});

it('opens the box as they left it, though the disk still has the older one', async () => {
  const { useApp, rename } = await boxOpen();
  const id = useApp.getState().project?.projectId as string;
  trouble.times = 2;
  rename('For Em');
  await useApp.getState().closeBox();
  await pass(100);
  expect(useApp.getState().screen).toBe('boxes');
  await useApp.getState().openBox(id);
  expect(useApp.getState().project?.meta.title).toBe('For Em');
  expect(asked).not.toContain('open_box');
  await pass(30_000);
  expect(onDisk).toBe('For Em');
});

it('writes nothing back into a box that was thrown away', async () => {
  const { useApp, rename } = await boxOpen();
  trouble.times = 1;
  rename('For Em');
  await pass(700);
  await useApp.getState().throwAwayBox(false);
  await pass(60_000);
  expect(asked).toEqual(['save failed', 'throw_away']);
});

it('someone still talking is heard out before the box closes, the window closes, or Undo', async () => {
  const { useApp, rename } = await boxOpen();
  const { whileTalking } = app;
  /** As "Done" does: what they said is in the box a moment later. */
  const talk = () =>
    whileTalking(async () => {
      await new Promise((r) => setTimeout(r, 120));
      rename('What they said');
      whileTalking(null);
    });

  rename('Before');
  talk();
  useApp.getState().undo();
  await pass(200);
  expect(useApp.getState().project?.meta.title).toBe('What they said');
  // Nobody is talking now, and Undo is itself again.
  useApp.getState().undo();
  expect(useApp.getState().project?.meta.title).toBe('Before');

  talk();
  void closes();
  await pass(1000);
  expect(onDisk).toBe('What they said');

  useApp.getState().undo();
  talk();
  const closed = useApp.getState().closeBox();
  await pass(1000);
  await closed;
  expect(onDisk).toBe('What they said');
  expect(useApp.getState().screen).toBe('boxes');
});

it('photos dropped among the boxes: it is ready for the next drop before it says where they go', async () => {
  const { useApp } = app;
  const ready: boolean[] = [];
  const stop = useApp.subscribe(({ problem, bringing }) => {
    if (problem?.startsWith('Open a box first')) ready.push(!bringing);
  });
  const done = useApp.getState().bringIn(1);
  expect(useApp.getState().bringing).toBe(true);
  await done;
  stop();
  expect(ready.length).toBeGreaterThan(0);
  expect(ready).not.toContain(false);
});

it('a box that can’t be reached is never opened, and nothing on the shelf changes for asking', async () => {
  const { useApp } = app;
  const { refreshBoxes, openBox, lookAgain } = useApp.getState();
  shelf = [{ id: 'emma', away: { drive: 'E' } }];
  await refreshBoxes();
  const { boxes, problem } = useApp.getState();
  expect(problem).toBeNull();
  await openBox('emma');
  expect(useApp.getState().cantReach).toEqual({ id: 'emma', looking: false, looked: false });
  await lookAgain();
  const looked = { id: 'emma', looking: false, looked: true, mayGo: true };
  expect(useApp.getState().cantReach).toEqual(looked);
  expect(useApp.getState().boxes).toBe(boxes);
  expect(asked).not.toContain('open_box');

  shelf = [{ id: 'emma' }];
  await lookAgain();
  expect(useApp.getState().cantReach).toBeNull();
  expect(asked).toContain('open_box');
});

it('a box that won’t be reached any more goes off the shelf, once they have looked again', async () => {
  const { useApp } = app;
  const { refreshBoxes, openBox, lookAgain, takeOff } = useApp.getState();
  shelf = [{ id: 'emma', away: { drive: 'E' } }, { id: 'liam' }];
  await refreshBoxes();
  await openBox('emma');
  await takeOff();
  expect(asked).not.toContain('take_off');
  await lookAgain();
  await takeOff();
  expect(asked).toContain('take_off');
  expect(asked).not.toContain('throw_away');
  const { boxes, cantReach, problem } = useApp.getState();
  expect(boxes.map((b) => b.id)).toEqual(['liam']);
  expect([cantReach, problem]).toEqual([null, null]);
});

it('a box that a change of theirs still waits for can’t be taken off the shelf', async () => {
  const { useApp, rename } = await boxOpen();
  away = { id: EMMA, asleep: false };
  rename('What they said');
  await pass(700);
  await useApp.getState().closeBox();
  shelf = [{ id: EMMA, away: { drive: 'E' } }];
  await useApp.getState().refreshBoxes();
  await useApp.getState().openBox(EMMA);
  await useApp.getState().lookAgain();
  expect(useApp.getState().cantReach).toMatchObject({ looked: true, mayGo: false });
  await useApp.getState().takeOff();
  expect(asked).not.toContain('take_off');

  // The drive is back, and so is what they changed.
  away = null;
  shelf = [{ id: EMMA }];
  await pass(60_000);
  expect(onDisk).toBe('What they said');
});

it('what they changed waits for a drive that is away, and says so', async () => {
  const { useApp, rename } = await boxOpen();
  trouble = { times: 3, kind: 'away' };
  rename('For Em');
  await pass(600);
  expect(useApp.getState().problem).toBe('This box can’t be reached. Your last change waits.');
  await pass(60_000);
  expect(onDisk).toBe('For Em');
});

it.each([false, true])(
  'the window is closed while the drive is away: it comes back and asks (only asleep: %s)',
  async (asleep) => {
    const { useApp, rename } = await boxOpen();
    away = { id: EMMA, asleep };
    rename('For Em');
    void closes();
    await pass(3_500);
    expect(inSight).toBe(true);
    expect(useApp.getState().notSaved?.words).toBe('Your last change isn’t saved.');
    expect(asked).not.toContain('all_saved');
    // The stick is in again: it is saved, and the window closes as they wanted.
    away = null;
    await pass(30_000);
    expect(JSON.parse(kept[EMMA] as string).meta.title).toBe('For Em');
    expect(asked.at(-1)).toBe('all_saved');
  },
);

it.each([false, true])(
  'another box is opened while a change waits for its drive (only asleep: %s)',
  async (asleep) => {
    const { useApp, rename } = await boxOpen();
    kept[LIAM] = JSON.stringify(boxFor('Liam', LIAM));
    away = { id: EMMA, asleep };
    rename('For Em');
    await useApp.getState().closeBox();
    // The other box opens and is saved at once: nobody waits for a drive it isn't on.
    await useApp.getState().openBox(LIAM);
    expect(useApp.getState().project?.meta.title).toBe('For Liam');
    rename('For Li');
    await pass(1_000);
    expect(JSON.parse(kept[LIAM]).meta.title).toBe('For Li');
    if (!asleep) {
      expect(useApp.getState().problem).toBe('“For Em” can’t be reached. Your last change waits.');
    }

    // Then they close the window. It isn't lost without a word.
    void closes();
    await pass(3_500);
    expect(inSight).toBe(true);
    expect(useApp.getState().notSaved?.words).toBe('Your last change isn’t saved.');
    app.stayHere();
    away = null;
    await pass(30_000);
    expect(JSON.parse(kept[EMMA] as string).meta.title).toBe('For Em');
    expect(JSON.parse(kept[LIAM]).meta.title).toBe('For Li');
    expect(useApp.getState().project?.projectId).toBe(LIAM);
    expect(asked).not.toContain('all_saved');
  },
);
