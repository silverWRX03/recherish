import type { Dress } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import {
  dressed,
  FAVORITES,
  type Favorite,
  type FavoriteHead,
  hairOf,
  loadFavorite,
  peopleOf,
  type Worn,
  wearing,
} from '../src/index.ts';

const WORN: Worn[] = ['short', 'medium', 'long', 'up'];
const FIGURES = ['female', 'male'] as const;
const sheet = (id: string) => FAVORITES.find((f) => f.id === id) as Favorite;
const people = FAVORITES.filter((f) => f.wears.skin);
const combed = FAVORITES.filter((f) => f.wears.hair);
const shapesOf = (f: Favorite) => Object.values(f.pictures).flatMap((p) => p.shapes);

/** Where a ball leads the line, whoever throws it stands at the start. */
const THROW = ['softball', 'lacrosse', 'marching-drums', 'singing'];

/** The pictures someone is drawn in. */
function whereDrawn(f: Favorite): string[] {
  if (THROW.includes(f.id)) return [f.opening.who?.name ?? f.opening.picture ?? ''];
  const { shape } = f.runner;
  if (shape.kind !== 'thing') throw new Error(`${f.id}: somebody leads the line`);
  return [shape.picture, ...(shape.steps?.pictures ?? []), ...(shape.steps?.thrown ?? [])];
}

/** How far the hair reaches from the middle of the head, the way loose hair falls just then. */
function reach(head: FavoriteHead, worn: Worn): number {
  const { fall, top } = hairOf(head, worn, ['#000000', '#444444']);
  const far = Math.hypot(...head.flow);
  let most = 0;
  for (const s of [...fall, ...top]) {
    // Only outlines made of straight steps give their points plainly: those are the locks.
    if (/[aAcC]/.test(s.d)) continue;
    for (const [, x, y] of s.d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)) {
      const dx = Number(x) - head.at[0];
      const dy = Number(y) - head.at[1];
      most = Math.max(most, (dx * head.flow[0] + dy * head.flow[1]) / far / head.size);
    }
  }
  return most;
}

describe('hair', () => {
  it('can be chosen for everyone drawn, but a swimmer in a cap', () => {
    const without = people.filter((f) => !f.wears.hair).map((f) => f.id);
    expect(without).toEqual(['swimming']);
    for (const f of combed) {
      for (const name of whereDrawn(f)) {
        expect(f.pictures[name]?.head, `${f.id} ${name}`).toBeDefined();
      }
    }
  });

  it.each(combed.map((f) => [f.id, f] as const))('is drawn on every head in %s', (_, f) => {
    for (const worn of WORN) {
      for (const figure of FIGURES) {
        const now = dressed(f, { hair: { worn, color: '#b98d4f' }, figure });
        const told = `${worn} ${figure}`;
        // Still a sheet like any other: every path can be drawn and there is one head in a picture.
        const read = loadFavorite(JSON.parse(JSON.stringify(now)));
        expect(read.ok ? '' : read.problem, told).toBe('');
        for (const [name, p] of Object.entries(now.pictures)) {
          if (!p.head) continue;
          // On somebody with joints what falls from the head is a piece of its own.
          const falls = now.pictures[name.replace(/head$/, 'hair1')];
          const hair = [...p.shapes, ...(falls !== p ? (falls?.shapes ?? []) : [])].filter(
            (s) => s.fill === '#b98d4f',
          );
          const hidden = p.head.seen === 'covered' && (worn === 'short' || worn === 'up');
          expect(hair.length > 0, `${told} ${name}`).toBe(!hidden);
          expect(JSON.stringify(p), `${told} ${name}`).not.toContain('NaN');
        }
      }
    }
  });

  it('is longer when they ask for longer', () => {
    for (const f of combed) {
      for (const [name, p] of Object.entries(f.pictures)) {
        if (!p.head) continue;
        const medium = reach(p.head, 'medium');
        expect(medium, `${f.id} ${name}`).toBeGreaterThan(reach(p.head, 'short'));
        expect(reach(p.head, 'long'), `${f.id} ${name}`).toBeGreaterThan(medium + 0.8);
      }
    }
  });

  it('changes color by itself: the skin and the team stay as they are', () => {
    for (const f of combed) {
      const plain = wearing(f, undefined);
      const now = wearing(f, { hair: { color: '#dcb76c' } });
      expect(now.wears.hair?.colors[0]).toBe('#dcb76c');
      expect(now.wears.hair?.colors[1]).not.toBe(plain.wears.hair?.colors[1]);
      expect(now.wears.hair?.worn).toBe(plain.wears.hair?.worn);
      const others = (g: Favorite) => {
        const own = new Set<string | undefined>(g.wears.hair?.colors);
        return shapesOf(g).filter((s) => !own.has(s.fill) && !own.has(s.stroke));
      };
      expect(others(now)).toEqual(others(plain));
    }
  });

  it('swings smoothly from one step to the next, all the way round', () => {
    for (const f of combed) {
      const steps = f.runner.shape.kind === 'thing' ? f.runner.shape.steps : undefined;
      if (!steps || steps.every === 'hop') continue;
      steps.pictures.forEach((name, i) => {
        const next = steps.pictures[(i + 1) % steps.pictures.length] as string;
        const [a, b] = [name, next].map((n) => {
          const [x, y] = f.pictures[n]?.head?.flow ?? [0, 1];
          return Math.atan2(y, x);
        }) as [number, number];
        const turn = Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
        expect((turn * 180) / Math.PI, `${f.id} ${name} to ${next}`).toBeLessThan(50);
      });
    }
  });
});

describe('the figure', () => {
  const either = FAVORITES.filter((f) => f.wears.figure);

  it('can be chosen for everyone, but where the sport itself says', () => {
    const fixed = people.filter((f) => !f.wears.figure).map((f) => f.id);
    expect(fixed).toEqual(['mens-gymnastics', 'gymnastics']);
  });

  it.each(either.map((f) => [f.id, f] as const))('is drawn both ways in %s', (_, f) => {
    const [female, male] = FIGURES.map((figure) => dressed(f, { figure })) as [Favorite, Favorite];
    for (const [now, not] of [
      [female, 'male'],
      [male, 'female'],
    ] as const) {
      expect(shapesOf(now).some((s) => s.figure === not)).toBe(false);
    }
    for (const name of whereDrawn(f)) {
      const one = female.pictures[name]?.shapes ?? [];
      const other = male.pictures[name]?.shapes ?? [];
      expect(one.length, name).toBeGreaterThan(4);
      expect(other.length, name).toBeGreaterThan(4);
      expect(JSON.stringify(one), name).not.toBe(JSON.stringify(other));
    }
    // Until someone chooses, it is the sheet's own.
    const own = f.wears.figure === 'female' ? female : male;
    expect(dressed(f, undefined).pictures).toEqual(own.pictures);
  });

  it('plays on a field of its own where the sport has two', () => {
    const lacrosse = sheet('lacrosse');
    const [female, male] = FIGURES.map(
      (figure) => dressed(lacrosse, { figure }).ground.marks?.shapes,
    );
    expect(female?.some((s) => s.figure === 'male')).toBe(false);
    expect(male?.some((s) => s.figure === 'female')).toBe(false);
    // What isn't said of one of them is the same for both, the line around it before all.
    const shared = (shapes: typeof female) => shapes?.filter((s) => s.figure === undefined);
    expect(shared(female)?.map((s) => s.at)).toContain('edge');
    expect(shared(male)).toEqual(shared(female));
    for (const shapes of [female, male])
      expect(shapes?.filter((s) => s.figure).length).toBeGreaterThan(2);
  });

  it('brings hair that goes with it, until they choose that too', () => {
    const running = sheet('running');
    const worn = (dress: Dress) => dressed(running, dress).wears.hair?.worn;
    expect(worn({ figure: 'male' })).toBe('short');
    expect(worn({ figure: 'female' })).toBe('long');
    expect(worn({ figure: 'female', hair: { worn: 'short' } })).toBe('short');
    expect(worn({ figure: 'female', hair: { color: '#6a4326' } })).toBe('long');
  });

  it('is not asked of a sheet that says nothing of it', () => {
    const f = sheet('gymnastics');
    expect(dressed(f, { figure: 'male' })).toEqual(dressed(f, undefined));
  });
});

describe('a sheet with someone in it', () => {
  const broken = (change: (f: Favorite) => void) => {
    const f = structuredClone(sheet('gymnastics'));
    change(f);
    const read = loadFavorite(f);
    return read.ok ? '' : read.problem;
  };

  it('has to say what color their hair is, and which shape is the head', () => {
    expect(broken(() => {})).toBe('');
    expect(broken((f) => delete f.wears.hair)).toContain('what color the hair is');
    expect(
      broken((f) => {
        for (const s of shapesOf(f)) delete s.hair;
      }),
    ).toContain('mark one shape, the head');
  });

  it('has to say which figure it draws at first, if it can draw either', () => {
    expect(
      broken((f) => {
        const s = shapesOf(f)[0];
        if (s) s.figure = 'female';
      }),
    ).toContain('which figure is drawn at first');
  });
});

describe('hair that swings', () => {
  const jointed = combed.flatMap((f) =>
    Object.keys(peopleOf(f)).flatMap((who) =>
      f.pictures[`${who}-head`]?.head ? [[f.id, who, f] as const] : [],
    ),
  );
  it.each(jointed)('%s, %s: hangs in pieces, and not from the head as well', (_, who, f) => {
    for (const worn of WORN) {
      const { pictures } = dressed(f, { hair: { worn } });
      const pieces = [1, 2].filter((n) => pictures[`${who}-hair${n}`]);
      expect(pieces.length, worn).toBe(worn === 'long' ? 2 : worn === 'medium' ? 1 : 0);
      // What stays on the head is the same, whatever falls from it.
      if (pieces.length)
        expect(pictures[`${who}-head`]?.shapes.length).toBe(
          dressed(f, { hair: { worn: 'short' } }).pictures[`${who}-head`]?.shapes.length,
        );
    }
  });
});
