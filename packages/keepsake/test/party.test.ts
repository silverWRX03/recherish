/** The look Party, as it is laid out and paced, for every kind of box. What it looks like is tested in a browser. */
import { themeFor } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { lineBox } from '../../themes/test/lineBox.ts';
import { prepare } from '../src/keepsake.ts';
import { lanesFree } from '../src/show/balloons.ts';
import { gapUnder, leanOf, type Sheet } from '../src/show/sheets.ts';

const party = themeFor('party');

function laid(...box: Parameters<typeof lineBox>) {
  const project = lineBox(...box);
  project.theme.themeId = 'party';
  const played = prepare(project, party);
  const { line } = played.keepsake;
  if (!line) throw new Error('not laid out as a line');
  return { ...played, line };
}

describe.each([
  ['five photos', ['Leo'], 5, {}],
  ['a graduation', ['Zoe'], 24, {}],
  ['a long name', ['Maximilian Alexander'], 60, {}],
  ['a couple', ['Anna', 'Ben'], 40, {}],
  ['a name no line can write', ['李小龙'], 40, {}],
  ['home movies', ['Al'], 60, { movies: 6 }],
  ['a big box', ['Zoe'], 300, {}],
] as const)('%s', (_, names, photos, opts) => {
  const { line, timeline } = laid([...names], photos, opts);

  it('holds every photo for three seconds or more, on the beat', () => {
    const { beat } = party.motion;
    const held = timeline.segments.filter((s) => s.kind === 'hold' && s.nodeId);
    expect(held.length).toBeGreaterThan(0);
    for (const s of held) expect(s.dur).toBeGreaterThanOrEqual(3);
    for (const at of timeline.stopTimes) {
      const beats = at / (beat as number);
      expect(Math.abs(beats - Math.round(beats))).toBeLessThan(1e-6);
    }
  });

  it('gives each part of the life a stretch of the balloon, and never two alike side by side', () => {
    const parts = (line.stretches ?? []).map((s) => s.part);
    const colors = line.favorites[0]?.line.parts?.length ?? 1;
    parts.forEach((p, i) => {
      if (i) expect((p as number) % colors).not.toBe((parts[i - 1] as number) % colors);
    });
  });
});

it('opens with their age when the box knows it, and with words alone when it does not', () => {
  expect(laid(['Zoe'], 24).line.opening.number?.text).toBe('18');
  const { line } = laid(['Zoe'], 24, { birthday: null });
  expect(line.opening.number).toBeUndefined();
  expect(line.titles.filter((t) => t.kind === 'opening')).toHaveLength(1);
});

it('leaves the ground and the line to what they love', () => {
  const { line } = laid(['Zoe'], 24, { favorite: 'soccer' });
  expect(line.favorites.map((f) => f.id)).toEqual(['soccer']);
});

describe('the edge between two sheets', () => {
  const sheet = (left: number, right: number, words: Sheet['words'] = []): Sheet => ({
    left,
    right,
    y: 0,
    colors: ['#ee5340', '#c43a2c'],
    words,
  });
  /** How far it is from the edge to the nearest side of the words, on the side they belong to. */
  const gap = (lean: number, right: number, o: { x: number; y: number; w: number; h: number }) => {
    const slope = Math.sin((lean * Math.PI) / 180);
    return Math.min(...[o.y - o.h, o.y + o.h].map((y) => right - slope * y - (o.x + o.w)));
  };

  it('leans a little, no two alike, and the same every time', () => {
    const plain = [sheet(0, 4000), sheet(4000, 8000), sheet(8000, 12_000)];
    const leans = [0, 1].map((i) => leanOf(plain, i, 1, 7));
    for (const lean of leans) expect(Math.abs(lean)).toBeGreaterThan(1.5);
    expect(leans[0]).not.toBe(leans[1]);
    expect([0, 1].map((i) => leanOf(plain, i, 1, 7))).toEqual(leans);
  });

  it('keeps out of a title that lies close to it, above the line or below', () => {
    for (const y of [-1600, 1600]) {
      const words = { x: 3300, y, w: 600, h: 200 };
      for (let seed = 0; seed < 20; seed++) {
        const lean = leanOf([sheet(0, 4000, [words]), sheet(4000, 8000)], 0, 1, seed);
        expect(gap(lean, 4000, words)).toBeGreaterThan(0);
      }
    }
  });

  it('never opens a gap, however high the window is', () => {
    for (let seed = 0; seed < 40; seed++) {
      const sheets = [sheet(0, 4000), { ...sheet(4000, 7000), y: -900 }, sheet(7000, 14_000)];
      const whole = { x: 0, y: -26_000, w: 14_000, h: 46_000 };
      const leans = [0, 1].map((i) => leanOf(sheets, i, 1, seed)).concat(0);
      for (const i of [1, 2]) {
        const [before, own] = [sheets[i - 1] as Sheet, sheets[i] as Sheet];
        const turn = (n: number) => ((leans[n] as number) * Math.PI) / 180;
        const w =
          own.right - own.left + gapUnder({ sheets, whole, scale: 1, seed, night: true }, leans, i);
        for (const y of [whole.y, whole.y + whole.h]) {
          const edge = before.right - Math.tan(turn(i - 1)) * (y - before.y);
          const under = own.right - w / Math.cos(turn(i)) - Math.tan(turn(i)) * (y - own.y);
          expect(under).toBeLessThan(edge);
        }
      }
    }
  });
});

it('lets big balloons fall close by only where nothing lies behind them', () => {
  const taken = [
    { x: 300, y: 400, w: 200, h: 100 },
    { x: 1500, y: 800, w: 150, h: 100 },
  ];
  const lanes = lanesFree(taken, 380);
  expect(lanes[0]).toEqual({ x: 925, w: 850 });
  for (const lane of lanes) {
    expect(lane.w).toBeGreaterThanOrEqual(380);
    for (const o of taken) expect(Math.abs(o.x - lane.x)).toBeGreaterThanOrEqual(o.w + lane.w / 2);
  }
  expect(lanesFree([{ x: 960, y: 500, w: 900, h: 300 }], 380)).toEqual([]);
});
