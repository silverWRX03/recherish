import type { Project } from '@recherish/schema';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KeepError, type Trouble } from './keeper.ts';
import { lastChanges } from './lastChange.ts';

/** A box, and which state of it. */
const box = (note: string, projectId = 'emma') => ({ projectId, note }) as unknown as Project;
const noteOf = (project: Project) => (project as unknown as { note: string }).note;

/** A disk that says no as often as it is told to. */
function disk(...troubles: (Trouble | null)[]) {
  const tried: string[] = [];
  const on = new Map<string, string>();
  const told: string[] = [];
  let slow = 0;
  const changes = lastChanges(
    async (project) => {
      tried.push(noteOf(project));
      const trouble = troubles.shift();
      if (slow) await new Promise((rested) => setTimeout(rested, slow));
      if (trouble) throw new KeepError(trouble, 'held');
      on.set(project.projectId, noteOf(project));
    },
    {
      failed: (why) => told.push(why),
      saved: (after) => told.push(after ? 'saved after all' : 'saved'),
    },
  );
  return { changes, tried, on, told, takes: (ms: number) => (slow = ms) };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe('the last change to a box', () => {
  it('is saved a moment later, and several in a row once', async () => {
    const { changes, tried, told } = disk();
    changes.keep(box('H'), true);
    await pass(300);
    changes.keep(box('Hello'), true);
    await pass(599);
    expect(tried).toEqual([]);
    await pass(1);
    expect(tried).toEqual(['Hello']);
    expect(told).toEqual(['saved']);
    await pass(100_000);
    expect(tried).toEqual(['Hello']);
  });

  it('is tried again by itself when it couldn’t be saved, and told of once', async () => {
    const { changes, on, tried, told } = disk('failed', 'failed', 'failed');
    changes.keep(box('Hello'), true);
    await pass(600);
    expect([told, changes.trouble()]).toEqual([['failed'], 'failed']);
    await pass(2_000);
    expect(tried).toHaveLength(2);
    await pass(3_999);
    expect(tried).toHaveLength(2);
    await pass(8_001);
    expect(on.get('emma')).toBe('Hello');
    expect(told).toEqual(['failed', 'saved after all']);
    expect(changes.waits()).toBe(false);
  });

  it('goes on being tried for as long as it takes, twice a minute at last', async () => {
    const { changes, tried, on } = disk(...Array<Trouble>(125).fill('gone'));
    changes.keep(box('Hello'), true);
    await pass(3_600_000);
    expect(tried.length).toBeGreaterThan(115);
    expect(tried.length).toBeLessThan(126);
    await pass(300_000);
    expect(on.get('emma')).toBe('Hello');
  });

  it('gives way to a newer one, which nothing older ever lands on', async () => {
    const { changes, tried, on, takes } = disk('failed');
    takes(1_000);
    changes.keep(box('one'), true);
    await pass(700);
    // The first is still being written, and will fail.
    changes.keep(box('two'), true);
    await pass(60_000);
    expect(tried).toEqual(['one', 'two']);
    expect(on.get('emma')).toBe('two');
  });

  it('is written after the one before it, never beside it', async () => {
    const { changes, tried, on, takes } = disk();
    takes(1_000);
    changes.keep(box('one'), true);
    await pass(700);
    changes.keep(box('two'), true);
    const all = changes.saveAll();
    expect(tried).toEqual(['one']);
    await pass(2_000);
    expect(await all).toBe(true);
    expect(tried).toEqual(['one', 'two']);
    expect(on.get('emma')).toBe('two');
  });

  it('is there when the box is opened again before it is saved', async () => {
    const { changes } = disk('failed');
    changes.keep(box('Hello'), true);
    await changes.write('emma');
    expect(noteOf(changes.newest('emma') as Project)).toBe('Hello');
    await pass(2_000);
    expect(changes.newest('emma')).toBeUndefined();
  });

  it('isn’t tried again on a box from a newer Recherish', async () => {
    const { changes, tried, told } = disk('newer', 'newer');
    changes.keep(box('Hello'), true);
    await pass(3_600_000);
    expect([tried, told]).toEqual([['Hello'], ['newer']]);
    // It is opened from the disk, which says so.
    expect(changes.newest('emma')).toBeUndefined();
    // Leaving doesn't wait for it, and doesn't hide it either.
    expect(await changes.saveAll(3_000)).toBe(false);
  });

  it('isn’t written once the box is thrown away', async () => {
    const { changes, tried, told, takes } = disk('failed');
    takes(1_000);
    changes.keep(box('Hello'), true);
    await pass(700);
    expect(changes.forget('emma')).toBe(true);
    await pass(3_600_000);
    expect([tried, told]).toEqual([['Hello'], []]);
  });
});

describe('leaving', () => {
  it('saves at once, and tries again while there is time', async () => {
    const { changes, tried, on } = disk('failed', 'failed');
    changes.keep(box('Hello'), true);
    const all = changes.saveAll(3_000);
    await pass(600);
    expect(await all).toBe(true);
    expect([tried.length, on.get('emma')]).toEqual([3, 'Hello']);
  });

  it('says so when it still can’t be saved, and goes on trying', async () => {
    const { changes, on } = disk(...Array<Trouble>(12).fill('no room'));
    changes.keep(box('Hello'), true);
    const all = changes.saveAll(3_000);
    await pass(3_000);
    expect(await all).toBe(false);
    expect(changes.trouble()).toBe('no room');
    await pass(60_000);
    expect(on.get('emma')).toBe('Hello');
  });

  it('is about every box, the one they left before too', async () => {
    const { changes, on } = disk('failed');
    changes.keep(box('Hello', 'emma'), true);
    await changes.write('emma');
    changes.keep(box('Hi', 'sam'), true);
    expect(await changes.saveAll(3_000)).toBe(true);
    expect([...on]).toEqual([
      ['emma', 'Hello'],
      ['sam', 'Hi'],
    ]);
  });

  it('asks nothing about a box that was only looked at', async () => {
    const { changes } = disk(...Array<Trouble>(9).fill('no room'));
    changes.keep(box('as it was'), false);
    expect(await changes.saveAll(3_000)).toBe(true);
    changes.keep(box('Hello'), true);
    expect(await changes.saveAll()).toBe(false);
  });
});
