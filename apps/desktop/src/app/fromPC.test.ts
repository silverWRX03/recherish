import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addFromPC, counted, size } from './fromPC.ts';
import type { Question } from './importer.ts';

/** What the program is asked for, and what it says. */
let asked: [string, Record<string, unknown>][] = [];
let found: object = {};
vi.mock('@tauri-apps/api/core', () => ({
  isTauri: () => true,
  convertFileSrc: () => 'https://box.localhost/',
  Channel: class {},
  invoke: async (what: string, how: Record<string, unknown>) => {
    asked.push([what, how]);
    if (what === 'look_through') return found;
    if (what !== 'add_held') return undefined;
    return { assets: [], came: [], notOpened: [], duplicates: 1, ended: 'finished', again: ['a1'] };
  },
}));

describe('how the app says how many and how much', () => {
  it('counts photos and movies as people do', () => {
    expect(counted(1, 0)).toBe('1 photo');
    expect(counted(2040, 0)).toBe('2,040 photos');
    expect(counted(0, 1)).toBe('1 movie');
    expect(counted(38, 2)).toBe('38 photos and 2 movies');
  });

  it('rounds sizes to something worth knowing', () => {
    expect(size(12)).toBe('1 MB');
    expect(size(340 * 2 ** 20)).toBe('340 MB');
    expect(size(1020 * 2 ** 20)).toBe('1 GB');
    expect(size(6.24 * 2 ** 30)).toBe('6.2 GB');
    expect(size(12.4 * 2 ** 30)).toBe('12 GB');
  });
});

describe('photos that stay where they lie', () => {
  const none = { photos: 0, movies: 0, bytes: 0, zips: 0, zipBytes: 0 };
  const here = { files: 2, boxes: false, online: none, room: 'fits', bytes: 1000, songs: 0 };
  /** All of it copied in needs a lot of room. */
  const copied = { room: 'big', bytes: 12 * 2 ** 30 };
  beforeEach(() => {
    asked = [];
    found = { ...here, copied, onStick: false };
  });

  /** Adds them for somebody who answers so, and says what they were asked and whether all was copied in. */
  async function add(answers: boolean[], how: { copyIn?: boolean; stop?: AbortController } = {}) {
    const questions: Question[] = [];
    const ask = async (q: Question) => {
      questions.push(q);
      if (!answers.length) how.stop?.abort();
      return answers.shift() ?? false;
    };
    const { copyIn, stop = new AbortController() } = how;
    const all = { ask, stop: stop.signal, ...(copyIn === undefined ? {} : { copyIn }) };
    const result = await addFromPC('a box', 7, new Set(['known']), all);
    const added = asked.find(([what]) => what === 'add_held')?.[1];
    return { result, questions, copyIn: added?.copyIn };
  }

  it('asks nothing, and copies nothing, when they lie on this PC', async () => {
    const { result, questions, copyIn } = await add([]);
    expect(questions).toEqual([]);
    expect(copyIn).toBe(false);
    // What had been nowhere and is found again is told on.
    expect(result).toMatchObject({ ended: 'finished', again: ['a1'] });
  });

  it.each([
    { onStick: true, onDrive: false },
    { onStick: false, onDrive: true },
  ])(
    'offers to copy them from what is unplugged one day, and says how much that is: %o',
    async (on) => {
      found = { ...here, copied, ...on };
      const yes = await add([true, true]);
      expect(yes.copyIn).toBe(true);
      // First whether, then that it is a lot.
      expect(yes.questions).toHaveLength(2);
      for (const q of yes.questions) expect(`${q.words} ${q.more}`).toContain('12 GB');
      asked = [];
      const no = await add([false]);
      expect(no.copyIn).toBe(false);
      expect(no.questions).toHaveLength(1);
    },
  );

  it('adds nothing when they stop at that question', async () => {
    found = { ...here, copied, onStick: true };
    const { result, copyIn } = await add([], { stop: new AbortController() });
    expect(result.ended).toBe('stopped');
    expect(copyIn).toBeUndefined();
  });

  it('copies every photo for whoever wants that, and asks only about the room', async () => {
    found = { ...here, copied, onStick: true };
    const { questions, copyIn } = await add([true], { copyIn: true });
    expect(copyIn).toBe(true);
    expect(questions).toHaveLength(1);
    found = { ...here, copied: { room: 'none', bytes: 2 ** 40 }, onStick: false };
    asked = [];
    const full = await add([], { copyIn: true });
    expect(full.result.ended).toBe('no room');
    expect(full.copyIn).toBeUndefined();
  });

  it('leaves them on the stick when this PC has no room for them', async () => {
    found = { ...here, copied: { room: 'none', bytes: 2 ** 40 }, onStick: true };
    const { result, questions, copyIn } = await add([]);
    expect(result.ended).toBe('finished');
    expect(questions).toEqual([]);
    expect(copyIn).toBe(false);
  });
});
