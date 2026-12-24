/** Titles on a bend: the small line under one stays clear of its letters, however long either is. */
import { describe, expect, it } from 'vitest';
import { bent, standsAt } from '../src/show/titles.ts';

/** How large the small line is, and half of how wide a letter of the title runs. */
const small = (size: number) => Math.min(70, 0.62 * size);
const HALF = 0.36;

type Case = [lines: string[], sub: string, size: number];
const TITLES: Case[] = [
  [['Growing up'], 'Ages 10 to 13', 172],
  [['June'], 'June 28 to July 2', 224],
  [['Up'], 'Up to 11 months old', 172],
  [['Growing up'], 'Ages 10 to 13', 60],
  [['Their fifties and sixties'], '1974 to 1993', 95],
  [['School', 'days'], 'Ages 5 to 9', 224],
  [['Days twenty-one', 'to twenty-four'], 'June 30 to July 3', 130],
  [['Grandmother', 'and the whole', 'family at the lake'], 'Our summer with all the cousins', 110],
  [['Jo'], 'The longest line that anybody could think of', 224],
];

/** How low the title hangs at `x`, between the letters on either side; past its ends nothing is above. */
function hangs(letters: { x: number; drop: number }[], x: number): number | null {
  const n = letters.findIndex((l) => l.x >= x);
  const [a, b] = [letters[n - 1], letters[n]];
  if (!b || !a) return b && x > b.x - HALF ? b.drop : null;
  return a.drop + ((b.drop - a.drop) * (x - a.x)) / (b.x - a.x);
}

describe('the small line under a bent title', () => {
  it.each(TITLES)('%j over %j at %i', (lines, sub, size) => {
    for (const face of ['block', 'fine', 'hand'] as const) {
      const { letters, under } = bent(lines, face, size, sub);
      const k = small(size) / size;
      const last = letters.at(-1) ?? [];
      expect(under).toHaveLength(sub.split(' ').length);
      // How much farther down each word is let than what hangs over it, in dots of the title's own world.
      const clear = under.flatMap((w) => {
        const above = hangs(last, w.x * k);
        return above === null ? [] : [(w.drop * k - above) * size];
      });
      expect(clear.length).toBeGreaterThan(0);
      expect(Math.max(...clear) - Math.min(...clear)).toBeLessThan(2);
      // The wider the title, the deeper it hangs on both sides, and the more room there is.
      expect(Math.min(...clear)).toBeGreaterThan(((last.at(-1)?.drop ?? 0) * size) / 3 - 2);
      // Neither line's ends hang lower than the room the map keeps for them (lineLayout.ts).
      const wide = Math.max(
        ...letters.map((l) => 2 * ((l.at(-1)?.x ?? 0) + HALF) * size),
        sub.length * 30 + 60,
      );
      for (const drop of [
        ...letters.flat().map((l) => l.drop * size),
        ...under.map((w) => w.drop * k * size),
      ])
        expect(drop).toBeLessThan(wide * 0.057 + 2);
    }
  });

  it('is lettered as before: only a line much longer than its title makes the bend wider', () => {
    const own = bent(['Growing up'], 'block', 172).letters;
    expect(bent(['Growing up'], 'block', 172, 'Ages 10 to 13').letters).toEqual(own);
    expect(own[0]?.[0]?.turn).toBeCloseTo((-4.5 * 0.88) / (10 * 0.88 * 2.2), 6);
  });

  it('lies flat where words are written whole, and so does what is under them', () => {
    const { letters, under } = bent(['שרה'], 'block', 172, 'Ages 10 to 13');
    expect(letters).toEqual([[{ x: 0, drop: 0, turn: 0 }]]);
    expect(under.every((w) => w.drop === 0 && w.turn === 0)).toBe(true);
    expect(bent(['Growing up'], 'block', 172, 'שרה כהן').under.every((w) => w.turn === 0)).toBe(
      true,
    );
  });
});

describe('where the map is left free for a title', () => {
  const look = { face: 'block', enters: 'spaced' } as Parameters<typeof standsAt>[1];
  const title = (lines: string[], rotationDeg = 0, sub = 'Ages 10 to 13') =>
    standsAt(
      {
        id: 't',
        act: 0,
        kind: 'part',
        lines,
        sub,
        x: 5000,
        y: 2000,
        size: 172,
        rotationDeg,
        stop: 'k',
      },
      look,
    );

  it('goes with its bend and its turn, line by line, the small one last', () => {
    const flat = title(['Growing', 'up']);
    expect(flat).toHaveLength(3);
    const [first, second, small] = flat as [
      (typeof flat)[number],
      (typeof flat)[number],
      (typeof flat)[number],
    ];
    // Its ends hang, and the lines are one under the other round its middle.
    expect(first.through[0]?.[1]).toBeGreaterThan(first.through[3]?.[1] as number);
    expect(first.through[3]?.[0]).toBeCloseTo(5000, 6);
    expect(first.through[3]?.[1]).toBeLessThan(2000);
    expect(second.through[0]?.[1]).toBeGreaterThan(first.through[0]?.[1] as number);
    expect(small.through[0]?.[1]).toBeGreaterThan(second.through[0]?.[1] as number);
    expect(small.high).toBeLessThan(first.high);
    // Turned, everything is as far from its middle as it was.
    for (const [n, line] of title(['Growing', 'up'], 20).entries())
      for (const [i, [x, y]] of line.through.entries()) {
        const [x0, y0] = (flat[n]?.through[i] ?? [0, 0]) as [number, number];
        const turned = Math.atan2(y - 2000, x - 5000) - Math.atan2(y0 - 2000, x0 - 5000);
        expect(Math.hypot(x - 5000, y - 2000)).toBeCloseTo(Math.hypot(x0 - 5000, y0 - 2000), 6);
        expect(((turned * 180) / Math.PI + 360) % 360).toBeCloseTo(20, 6);
      }
  });

  it('is as wide as the words where they are written whole, and there for one letter too', () => {
    const wide = (lines: string[], sub?: string) =>
      title(lines, 0, sub).map(({ through }) => {
        const xs = through.map(([x]) => x);
        return Math.max(...xs) - Math.min(...xs);
      });
    expect(wide(['שרה כהן'], 'גיל שלוש')[0]).toBeGreaterThan(4 * 172);
    expect(wide(['שרה כהן'], 'גיל שלוש')[1]).toBeGreaterThan(150);
    expect(wide(['J'])[0]).toBeGreaterThan(0);
  });
});
