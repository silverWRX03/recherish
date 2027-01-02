/** What a story shows is told to the program once the box has been left alone, and each movie with what plays of it. */
import { createProject, type Node, type Project } from '@recherish/schema';
import { notShown } from '@recherish/themes';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CopiedIn, ShownFile } from './keeper.ts';
import { keepNoMore, keepNow, keepSoon, shownIn } from './keeping.ts';

let told: { id: string; shown: ShownFile[]; all: boolean }[] = [];
let breaks = false;
const DONE: CopiedIn = { ended: 'done', nowhere: ['a3'] };
vi.mock('./storage.ts', () => ({
  keptOnPC: true,
  keepShown: async (id: string, shown: ShownFile[], all: boolean) => {
    told.push({ id, shown, all });
    if (breaks) throw new Error('the drive was pulled out');
    return DONE;
  },
}));

const stopAt = (nodeId: string): Project['camera']['stops'][number] => ({
  id: `s-${nodeId}`,
  target: { kind: 'node', nodeId },
  holdSec: 4,
  transitionSec: 2,
  easing: 'gentle',
});

/** A box with so many photos and then a movie, all in one part, but for the last photo: that was left out. */
function box(photos: number, movie: object = {}): Project {
  const p = createProject({
    projectId: '7d8f6a3e-52c1-4b8e-9f0d-3c1a2b4d5e6f',
    seed: 7,
    subjects: ['Emma'],
    occasion: 'graduation',
    now: '2027-01-01T00:00:00.000Z',
  });
  const day = (i: number) => new Date(Date.UTC(2008, 0, 1 + i)).toISOString();
  const common = (i: number) => ({
    id: `a${i}`,
    originalName: 'x',
    capturedAt: day(i),
    dateSource: 'exif',
  });
  const assets = [
    ...Array.from({ length: photos }, (_, i) => ({
      ...common(i),
      type: 'image',
      path: `media/originals/a${i}.jpg`,
    })),
    {
      ...common(photos),
      type: 'video',
      path: `media/originals/a${photos}.mp4`,
      durationSec: 3600,
    },
  ];
  const print = (i: number, groupId: string, more: object = {}) => ({
    id: `n${i}`,
    kind: i === photos ? 'video' : 'photo',
    assetId: `a${i}`,
    groupId,
    quarterTurns: 0,
    transform: { x: 0, y: 0, scale: 1, rotationDeg: 0 },
    ...more,
  });
  const nodes = Array.from({ length: photos }, (_, i) =>
    print(i, i === photos - 1 ? 'aside' : 'g1'),
  );
  nodes.push(print(photos, 'g1', movie));
  return {
    ...p,
    assets: assets as Project['assets'],
    chapters: [{ id: 'c1', groupId: 'g1', title: 'One' } as Project['chapters'][number]],
    groups: [...p.groups, { id: 'g1', parentId: 'root' }, { id: 'aside', parentId: 'root' }].map(
      (g) => g as Project['groups'][number],
    ),
    nodes: nodes as Node[],
    // A moment for each movie, as every story has it that isn't a very full one.
    camera: { ...p.camera, stops: [stopAt(`n${photos}`)] },
  };
}
const names = (files: ShownFile[]) => files.map((f) => f.name);

describe('what a story shows', () => {
  it('is every print in it, without what was left out', () => {
    const shown = shownIn(box(4));
    expect(names(shown)).toEqual(['a0.jpg', 'a1.jpg', 'a2.jpg', 'a4.mp4']);
    // Of a photo there are no parts.
    expect(shown.filter((f) => f.part)).toHaveLength(1);
  });

  it('says what plays of a movie, for each of its scenes', () => {
    const p = box(2, { videoPart: { startSec: 600, endSec: 625 } });
    const second = { ...(p.nodes.at(-1) as Node), id: 'n-2', videoPart: undefined };
    const stops = [...p.camera.stops, stopAt(second.id)];
    const both = { ...p, nodes: [...p.nodes, second], camera: { ...p.camera, stops } };
    const shown = shownIn(both).filter((f) => f.part);
    expect(shown).toHaveLength(2);
    expect(shown[0]?.part).toEqual({ startSec: 600, endSec: 625 });
    const usual = shown[1]?.part;
    expect(usual && usual.endSec - usual.startSec).toBeGreaterThan(2);
  });

  it('names a movie that never plays only for its still, and one whose scene was chosen for that', () => {
    const p = box(3);
    const without = { ...p, camera: { ...p.camera, stops: [] } };
    expect(shownIn(without).at(-1)).toEqual({ name: 'a3.mp4', still: true });
    const chosen = box(3, { videoPart: { startSec: 9, endSec: 15 } });
    const last = shownIn({ ...chosen, camera: { ...chosen.camera, stops: [] } }).at(-1);
    expect(last).toEqual({ name: 'a3.mp4', part: { startSec: 9, endSec: 15 } });
  });

  it('has no more of a very full box than its keepsake', () => {
    const p = box(900);
    const shown = names(shownIn(p));
    expect(shown.length).toBe(900 - notShown(p).size);
    expect(shown.length).toBeLessThan(500);
    expect(shown).toContain('a900.mp4');
  });
});

describe('when it is copied in', () => {
  beforeEach(() => {
    told = [];
    breaks = false;
    vi.useFakeTimers();
  });
  afterEach(() => void vi.useRealTimers());
  const LONG = 60_000;

  it('is once nothing has changed for a while, as the box is then', async () => {
    const heard: CopiedIn[] = [];
    for (let i = 2; i < 9; i++) {
      keepSoon(box(i), false, (copied) => heard.push(copied));
      await vi.advanceTimersByTimeAsync(1000);
    }
    expect(told).toEqual([]);
    await vi.advanceTimersByTimeAsync(LONG);
    expect(told.map((t) => t.shown.length)).toEqual([8]);
    expect(told[0]?.all).toBe(false);
    expect(heard).toEqual([DONE]);
  });

  it('is at once when the box is closed, and then not again', async () => {
    const p = box(3);
    keepSoon(p, true);
    keepNow(p.projectId);
    await vi.advanceTimersByTimeAsync(LONG);
    expect(told.map((t) => t.all)).toEqual([true]);
    keepNow(p.projectId);
    expect(told).toHaveLength(1);
  });

  it('is never when the box is thrown away, and a failure says nothing to anybody', async () => {
    const p = box(3);
    keepSoon(p);
    keepNoMore(p.projectId);
    await vi.advanceTimersByTimeAsync(LONG);
    expect(told).toEqual([]);
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
    breaks = true;
    keepSoon(p, false, () => expect.unreachable());
    await vi.advanceTimersByTimeAsync(LONG);
    expect(told).toHaveLength(1);
    expect(warned).toHaveBeenCalledOnce();
    warned.mockRestore();
  });
});
