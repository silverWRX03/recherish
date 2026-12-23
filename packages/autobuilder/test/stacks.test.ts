import { storyOnly } from '@recherish/engine';
import {
  type Asset,
  assertProject,
  createProject,
  type Node,
  type Project,
} from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import {
  buildStory,
  leaveOut,
  moveTo,
  putBack,
  putOnTop,
  retell,
  showLonger,
  takeOut,
} from '../src/index.ts';
import { nodeId } from '../src/piles.ts';
import { newStacks, onTop, othersOf, tuck, under } from '../src/stacks.ts';

/** A mark with this many answers other than the plain one's. */
const mark = (differs = 0, base = 0x5a3c_96e1_0f78_b4d2n) =>
  (base ^ ((1n << BigInt(differs)) - 1n)).toString(16).padStart(16, '0');
const OTHER = 0x0123_4567_89ab_cdefn;

function photo(id: string, more: Partial<Asset> & { sharp?: number; mark?: string } = {}): Asset {
  const { sharp = 100, mark: m, ...rest } = more;
  return {
    id,
    type: 'image',
    path: `media/originals/${id}.jpg`,
    originalName: `${id}.jpg`,
    width: 4032,
    height: 3024,
    dateSource: 'unknown',
    look: { sharp, ...(m ? { mark: m } : {}) },
    ...rest,
  };
}
const shot = (id: string, time: string, more: Parameters<typeof photo>[1] = {}) =>
  photo(id, { capturedAt: `2014-07-04T${time}.000-05:00`, dateSource: 'exif', ...more });

type Print = Exclude<Node, { kind: 'note' }>;
const print = (a: Asset, i: number, more: Partial<Print> = {}): Node =>
  ({
    id: nodeId(a),
    kind: 'photo',
    assetId: a.id,
    groupId: 'root',
    quarterTurns: 0,
    transform: { x: i * 500, y: 0, scale: 1, rotationDeg: 0 },
    ...more,
  }) as Node;
function table(assets: Asset[], nodes: Node[] = []): Project {
  const p = createProject({
    projectId: '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b',
    seed: 2026,
    subjects: ['Emma'],
    occasion: 'graduation',
    now: '2026-12-22T21:00:00.000Z',
  });
  return { ...p, assets, nodes };
}
/** What goes under what, in the ids of the photos. */
const found = (assets: Asset[], nodes: Node[] = []) =>
  Object.fromEntries(
    [...newStacks(table(assets, nodes), assets)].map(([a, b]) => [a.slice(2), b.slice(2)]),
  );

describe('a burst', () => {
  const burst = [
    shot('a', '10:00:00', { mark: mark(0), sharp: 80 }),
    shot('b', '10:00:02', { mark: mark(4), sharp: 120 }),
    shot('c', '10:00:09', { mark: mark(9), sharp: 90 }),
  ];

  it('is one stack, the sharpest on top', () => {
    expect(found(burst)).toEqual({ a: 'b', c: 'b' });
  });

  it('is not one when the photos are further apart, or of something else', () => {
    expect(found([burst[0], shot('d', '10:00:11', { mark: mark(4) })] as Asset[])).toEqual({});
    expect(found([burst[0], shot('d', '10:00:02', { mark: mark(11) })] as Asset[])).toEqual({});
  });

  it('is found with someone else taking photos at the same time', () => {
    const between = shot('x', '10:00:01', { mark: mark(0, OTHER) });
    expect(found([...burst, between])).toEqual({ a: 'b', c: 'b' });
  });

  it('is never made of photos whose name says only the day', () => {
    const named = ['a', 'b'].map((id) =>
      shot(id, '12:00:00', { mark: mark(id === 'a' ? 0 : 8), dateSource: 'filename' }),
    );
    expect(found(named)).toEqual({});
  });

  it('is never made of photos dated by hand', () => {
    const when = { words: 'summer 1994', days: { from: '1994-06-01', to: '1994-08-31' } };
    expect(
      found([photo('a', { mark: mark(0), when }), photo('b', { mark: mark(8), when })]),
    ).toEqual({});
  });
});

describe('the same picture saved twice', () => {
  it('is one stack: the one that knows its date on top, else the largest', () => {
    const sent = photo('sent', { mark: mark(2), width: 1600, height: 1200, sharp: 300 });
    expect(found([sent, shot('real', '10:00:00', { mark: mark(0) })])).toEqual({ sent: 'real' });
    expect(found([sent, photo('large', { mark: mark(0) })])).toEqual({ sent: 'large' });
  });

  it('is not one when the shape is another, or more than a little differs', () => {
    expect(
      found([photo('a', { mark: mark(0) }), photo('b', { mark: mark(0), width: 3024 })]),
    ).toEqual({});
    expect(found([photo('a', { mark: mark(0) }), photo('b', { mark: mark(4) })])).toEqual({});
  });

  it('is not the same beach on another day', () => {
    const next = photo('b', {
      mark: mark(1),
      capturedAt: '2015-07-04T10:00:00.000-05:00',
      dateSource: 'exif',
    });
    expect(found([shot('a', '10:00:00', { mark: mark(0) }), next])).toEqual({});
  });

  it('is never said of pictures too plain to tell', () => {
    expect(found([photo('snow'), photo('snow2')])).toEqual({});
  });

  it('in a burst, the copy goes under with the rest', () => {
    const all = [
      shot('a', '10:00:00', { mark: mark(0), sharp: 80 }),
      shot('b', '10:00:02', { mark: mark(6), sharp: 120 }),
      photo('sent', { mark: mark(1), width: 1600, height: 1200, sharp: 400 }),
    ];
    expect(found(all)).toEqual({ a: 'b', sent: 'b' });
  });
});

describe('what is on the table already', () => {
  const [a, b, c] = [
    shot('a', '10:00:00', { mark: mark(0), sharp: 80 }),
    shot('b', '10:00:02', { mark: mark(4), sharp: 120 }),
    shot('c', '10:00:04', { mark: mark(5), sharp: 200 }),
  ] as [Asset, Asset, Asset];

  it('is never stacked by itself later', () => {
    expect(found([a, b], [print(a, 0), print(b, 1)])).toEqual({});
  });

  it('can go under a better one that comes in, or have one come under it', () => {
    expect(found([a, c], [print(a, 0)])).toEqual({ a: 'c' });
    expect(found([a, c], [print(c, 0)])).toEqual({ a: 'c' });
  });

  it('stays on top when it was written on, picked or moved', () => {
    const back = { note: 'The kite', writtenAt: '2026-12-22', inStory: true };
    for (const more of [{ back }, { picked: true }, { pinned: true }]) {
      expect(found([a, c], [print(a, 0, more)])).toEqual({ c: 'a' });
    }
  });

  it('is left alone for good once it was taken out of a stack', () => {
    const out = print(a, 0, { under: null, pinned: true });
    expect(found([a, c], [out])).toEqual({});
    // The new ones are a stack without it.
    expect(found([a, b, c], [out])).toEqual({ b: 'c' });
    // Put on top of others since, it takes one more.
    const [top, low] = [print(a, 0, { under: null }), print(b, 0, { under: nodeId(a) })];
    expect(found([a, b, c], [top, low])).toEqual({ c: 'a' });
  });

  it('keeps the top of a stack, and a new one joins it', () => {
    const nodes = [print(a, 0), print(b, 0, { under: nodeId(a) })];
    expect(found([a, b, c], nodes)).toEqual({ c: 'a' });
  });

  it('two that were both written on stay two', () => {
    const back = { note: 'Both', writtenAt: '2026-12-22', inStory: true };
    expect(found([a, b, c], [print(a, 0, { back }), print(b, 1, { back })])).toEqual({ c: 'b' });
  });

  it('a photo with a date never goes under one without', () => {
    const kept = photo('kept', { mark: mark(0) });
    expect(found([kept, a], [print(kept, 0, { pinned: true })])).toEqual({});
  });

  it('a photo that was left out has nothing to do with it', () => {
    expect(found([a, c], [print(a, 0, { groupId: 'g-out' })])).toEqual({});
  });
});

describe('a stack on the table', () => {
  const all = ['a', 'b', 'c', 'd'].map((id, i) => shot(id, `10:00:0${i}`, { mark: mark(i) }));
  const [a, b, c, d] = all as [Asset, Asset, Asset, Asset];
  const id = nodeId;
  const stacked = tuck(
    table(all, [
      print(a, 0),
      print(b, 1, { under: id(a) }),
      print(c, 2, { under: id(a) }),
      print(d, 3),
    ]),
  );
  const at = (p: Project, x: Asset) => p.nodes.find((n) => n.id === id(x)) as Print;

  it('lies together, the top one drawn last', () => {
    expect(stacked.nodes.map((n) => n.id)).toEqual([id(b), id(c), id(a), id(d)]);
    for (const x of [b, c]) {
      expect(Math.abs(at(stacked, x).transform.x - at(stacked, a).transform.x)).toBeLessThan(15);
      expect(at(stacked, x).transform.rotationDeg).not.toBe(0);
    }
    expect(tuck(stacked)).toEqual(stacked);
    expect(() =>
      assertProject({ ...stacked, nodes: stacked.nodes.map((n) => ({ ...n, groupId: 'root' })) }),
    ).not.toThrow();
  });

  it('has another put on top, in the same place', () => {
    const p = onTop(stacked, id(c));
    expect(under(at(p, c))).toBeUndefined();
    expect(at(p, c).transform).toEqual(at(stacked, a).transform);
    expect(
      othersOf(p, id(c))
        .map((n) => n.id)
        .sort(),
    ).toEqual([id(a), id(b)]);
    expect(onTop(p, id(c))).toBe(p);
  });
});

it('2,000 photos are gone through in a moment', () => {
  let seed = 7;
  const random = () => {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 1;
    return (seed >>> 0).toString(16).padStart(8, '0');
  };
  const many = Array.from({ length: 2000 }, (_, i) =>
    photo(`p${i}`, { mark: random() + random() }),
  );
  const start = performance.now();
  expect(newStacks(table(many), many).size).toBeLessThan(5);
  expect(performance.now() - start).toBeLessThan(500);
});

describe('moving a stack', () => {
  const all = ['a', 'b', 'c', 'd', 'e'].map((x, i) =>
    shot(x, `1${i}:00:00`, { mark: i < 3 ? mark(i) : mark(i, OTHER << BigInt(i)), sharp: 100 }),
  );
  const [a, b, c] = all as [Asset, Asset, Asset];
  const base = buildStory(table(all));
  const stacked = tuck(base);
  const at = (p: Project, x: Asset) => p.nodes.find((n) => n.id === nodeId(x)) as Print;

  it('was made as the box was', () => {
    expect(othersOf(stacked, nodeId(a)).map((n) => n.id)).toEqual([nodeId(b), nodeId(c)]);
    expect(stacked.nodes.filter((n) => under(n)).length).toBe(2);
  });

  it('takes what lies under it along, to the photos left out and back', () => {
    const out = leaveOut(stacked, nodeId(a));
    expect([a, b, c].map((x) => at(out, x).groupId)).toEqual(['g-out', 'g-out', 'g-out']);
    const back = putBack(out, nodeId(a));
    expect(new Set([a, b, c].map((x) => at(back, x).groupId))).toEqual(
      new Set([at(base, a).groupId]),
    );
    expect(back.groups.some((g) => g.id === 'g-out')).toBe(false);
    expect(() => assertProject(back)).not.toThrow();
  });

  it('is one photo in the story', () => {
    const told = storyOnly(stacked).nodes.map((n) => n.id);
    expect(told).toContain(nodeId(a));
    expect(told).not.toContain(nodeId(b));
    const stops = retell(stacked, { afresh: true }).camera.stops;
    expect(stops.some((s) => s.target.kind === 'node' && s.target.nodeId === nodeId(b))).toBe(
      false,
    );
  });

  it('one dragged out of it is a print of its own', () => {
    const p = moveTo(stacked, nodeId(b), at(stacked, a).groupId, {
      x: 900,
      y: 900,
      scale: 1,
      rotationDeg: 0,
    });
    expect(at(p, b).under).toBeNull();
    expect(othersOf(p, nodeId(a)).map((n) => n.id)).toEqual([nodeId(c)]);
    // For good.
    expect(newStacks(p, p.assets).size).toBe(0);
  });

  const stopsAt = (p: Project) =>
    p.camera.stops.flatMap((s) => (s.target.kind === 'node' ? [s.target.nodeId] : []));

  it('another put on top is what the story shows, with all that was said about the one before', () => {
    const told = showLonger(retell(stacked), nodeId(a));
    const back = {
      note: 'The day at the lake',
      author: 'Mom',
      writtenAt: '2026-12-22',
      inStory: true,
    };
    const written: Project = {
      ...told,
      nodes: told.nodes.map((n) => (n.id === nodeId(a) ? ({ ...n, back } as Node) : n)),
    };
    const p = putOnTop(written, nodeId(b));
    expect(at(p, b)).toMatchObject({ picked: true, back });
    expect(at(p, a).picked).toBeUndefined();
    expect(at(p, a).back).toBeUndefined();
    expect([a, b, c].map((x) => at(p, x).under)).toEqual([nodeId(b), undefined, nodeId(b)]);
    expect(stopsAt(p)).toContain(nodeId(b));
    expect(stopsAt(p)).not.toContain(nodeId(a));
    expect(() => assertProject(p)).not.toThrow();
    // Put back as it was, everything is where it was.
    const again = putOnTop(p, nodeId(a));
    expect(at(again, a)).toMatchObject({ picked: true, back });
    expect(at(again, b).back).toBeUndefined();
    expect(putOnTop(again, nodeId(a))).toBe(again);

    // Words of its own are never written over, and nobody's are lost.
    const own = { ...back, note: 'He let go here' };
    const both: Project = {
      ...written,
      nodes: written.nodes.map((n) => (n.id === nodeId(b) ? ({ ...n, back: own } as Node) : n)),
    };
    const q = putOnTop(both, nodeId(b));
    expect([at(q, a).back?.note, at(q, b).back?.note]).toEqual([back.note, own.note]);
  });

  it('a message without a word goes along to the one put on top, and is never thrown over another', () => {
    const says = (p: Project, on: Asset, id: string): Project => ({
      ...p,
      assets: [
        ...p.assets,
        {
          id,
          type: 'audio',
          path: `media/originals/${id}.wav`,
          durationSec: 4,
          dateSource: 'unknown',
        },
      ],
      nodes: p.nodes.map((n) =>
        n.id === nodeId(on) ? ({ ...n, back: { voiceAssetId: id, inStory: true } } as Node) : n,
      ),
    });
    const one = says(retell(stacked), a, 'v1');
    const p = putOnTop(one, nodeId(b));
    expect(at(p, b).back).toEqual({ voiceAssetId: 'v1', inStory: true });
    expect(at(p, a).back).toBeUndefined();
    expect(stopsAt(p)).toContain(nodeId(b));
    expect(() => assertProject(p)).not.toThrow();

    const q = putOnTop(says(one, b, 'v2'), nodeId(b));
    expect([a, b].map((x) => at(q, x).back?.voiceAssetId)).toEqual(['v1', 'v2']);
  });

  it('the one on top taken out leaves the next one on top', () => {
    const { groupId } = at(stacked, a);
    const there = { x: 900, y: 900, scale: 1, rotationDeg: 0 };
    const p = takeOut(retell(stacked), nodeId(a), groupId, there);
    expect(at(p, a).under).toBeNull();
    const [top] = [b, c].filter((x) => under(at(p, x)) === undefined) as [Asset];
    const [low] = [b, c].filter((x) => x !== top) as [Asset];
    expect(under(at(p, low))).toBe(nodeId(top));
    // Beside them, and told as well: the one taken out is a photo of its own.
    const [mine, theirs] = [at(p, a).transform, at(p, top).transform];
    expect(Math.hypot(mine.x - theirs.x, mine.y - theirs.y)).toBeGreaterThan(200);
    for (const x of [a, top]) expect(stopsAt(p)).toContain(nodeId(x));
    expect(stopsAt(p)).not.toContain(nodeId(low));
    expect(newStacks(p, p.assets).size).toBe(0);
    expect(() => assertProject(p)).not.toThrow();
  });
});

describe('a copy with no date', () => {
  const dated = ['a', 'b', 'c'].map((x, i) => shot(x, `1${i}:00:00`, { mark: mark(i * 12) }));
  const [a] = dated as [Asset];
  const copy = photo('copy', { mark: mark(0) });
  const later = shot('later', '16:00:00', { mark: mark(3, OTHER) });
  const base = buildStory(table([...dated, copy]));
  const at = (p: Project, x: Asset) => p.nodes.find((n) => n.id === nodeId(x)) as Print;
  const withLater = (p: Project) => buildStory({ ...p, assets: [...p.assets, later] });
  const told = (p: Project) => p.chapters.some((c) => c.groupId === at(p, copy).groupId);

  it('lies under the one that has one', () => {
    expect(under(at(base, copy))).toBe(nodeId(a));
  });

  it('put on top of its stack, it is still in the story when more photos come in', () => {
    const p = withLater(putOnTop(base, nodeId(copy)));
    expect(told(p)).toBe(true);
    expect(under(at(p, a))).toBe(nodeId(copy));
  });

  it('left there when the one on top is taken out, it is still in the story too', () => {
    const there = { x: 900, y: 900, scale: 1, rotationDeg: 0 };
    expect(told(withLater(takeOut(base, nodeId(a), at(base, a).groupId, there)))).toBe(true);
  });
});
