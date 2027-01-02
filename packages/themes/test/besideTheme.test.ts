/** Parts of a life that are left to the theme, beside others with something they love in them (Decided #61). */
import { layLine } from '@recherish/engine';
import type { Project } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import {
  type Favorite,
  favoritesOf,
  type LinePlan,
  layoutKeepsake,
  stepAside,
  THEMES,
  themeFor,
} from '../src/index.ts';
import { ofALook } from '../src/madeOf.ts';
import { lineBox } from './lineBox.ts';

const LOOKS = THEMES.map((t) => t.id);
const BLUE: [string, string] = ['#1d4ed8', '#ffffff'];
const MAROON: [string, string] = ['#7a1f2b', '#f1c24b'];

interface Stage {
  favoriteId?: string;
  colors?: [string, string];
}
const SOCCER: Stage = { favoriteId: 'soccer' };
const DANCE: Stage = { favoriteId: 'dance' };

/** A life in this theme with these in its parts, one after the other; undefined leaves one to the theme. */
function life(
  themeId: string,
  parts: (Stage | undefined)[],
  {
    who = 'Jackson',
    theme = {},
    photos = 40,
    born,
  }: { who?: string; theme?: object; photos?: number; born?: string } = {},
): Project {
  const p = lineBox([who], photos, born ? { birthday: born } : {});
  return {
    ...p,
    theme: { ...p.theme, themeId, ...theme },
    chapters: p.chapters.map((c, i) => ({ ...c, ...parts[i] })),
  } as Project;
}
/** Five parts, the first of them from before the birthday: more than Emma has letters. */
const FIVE = { photos: 75, born: '2009-05-12' };
const EVERY_OTHER = [undefined, SOCCER, undefined, DANCE, undefined];

const laidOut = (story: Project) => {
  const favoriteFor = favoritesOf(story);
  return layoutKeepsake(story, themeFor(story.theme.themeId), favoriteFor ? { favoriteFor } : {});
};
function lineOf(story: Project): LinePlan {
  const { line } = laidOut(story);
  if (!line) throw new Error('not laid out as a line');
  return line;
}

/** Whoever draws each part of the life, as it was laid out. */
function drawnIn(story: Project): Favorite[] {
  const line = lineOf(story);
  return story.chapters.map((c) => {
    const title = line.titles.find((t) => t.kind === 'part' && t.id.endsWith(c.id));
    const act = line.acts[title?.act ?? -1];
    return line.favorites[act?.favorite ?? -1] as Favorite;
  });
}
/** What was asked for and what is there, part by part: the id of a favorite, or nothing for the theme. */
const shown = (story: Project) => drawnIn(story).map((f) => (ofALook(f.id) ? undefined : f.id));
const asked = (story: Project) => story.chapters.map((c) => c.favoriteId);
const teamIn = (story: Project) =>
  drawnIn(story).map((f) => f.wears.team?.map(([first]) => first as string));

describe.each(LOOKS)('a life in %s with something they love in some of its parts', (look) => {
  it('has the theme in every other part, at the beginning and at the end as well', () => {
    for (const parts of [
      [undefined, SOCCER],
      [SOCCER, undefined, DANCE],
      [undefined, undefined, undefined, SOCCER],
    ]) {
      const story = life(look, parts);
      expect(shown(story)).toEqual(asked(story));
      // It is this theme's own line, and one and the same wherever it comes back.
      const own = new Set(drawnIn(story).filter((f) => ofALook(f.id)));
      expect([...own].map((f) => f.id)).toEqual([`${look}-line`]);
    }
  });

  it('has each of them in a short name too', () => {
    for (const who of ['Zoe', 'Mia', 'Emma']) {
      const story = life(look, [undefined, SOCCER, undefined, DANCE], { who });
      expect(shown(story), who).toEqual(asked(story));
    }
  });

  it('has each of five in a name of four letters', () => {
    const story = life(look, EVERY_OTHER, { who: 'Emma', ...FIVE });
    expect(shown(story)).toEqual(EVERY_OTHER.map((s) => s?.favoriteId));
  });

  it('has whatever was chosen in a name of two letters, and still begins as the theme', () => {
    for (const who of ['Jo', 'Al', 'Ty']) {
      const story = life(look, [undefined, SOCCER, undefined, DANCE], { who });
      const [first, second, , last] = shown(story);
      expect([first, second, last], who).toEqual([undefined, 'soccer', 'dance']);
    }
  });

  it('has a place wide enough for its words wherever a letter is shared', () => {
    for (const who of ['Zoe', 'Mia', 'Emma', 'Al'])
      for (const { left, right } of lineOf(
        life(look, [undefined, SOCCER, undefined, DANCE], { who }),
      ).acts)
        if (left !== null && right !== null) expect(right - left, who).toBeGreaterThan(1000);
  });

  it('asks nothing of whoever chose one for the whole story: no part of it is the theme’s', () => {
    const story = life(look, [undefined, DANCE], { theme: { favoriteId: 'soccer' } });
    const [first, second, ...rest] = shown(story);
    expect([first, second, ...new Set(rest)]).toEqual(['soccer', 'dance', 'soccer']);
    expect(new Set(shown(life(look, [], { theme: { favoriteId: 'soccer' } })))).toEqual(
      new Set(['soccer']),
    );
  });
});

describe('a life with nothing they love in any part', () => {
  it.each(LOOKS)('is laid out by %s as it always was', (look) => {
    const { line } = laidOut(life(look, []));
    // These two have a way of their own to lay out a life, and it has no line.
    const own = look === 'family-table' || look === 'remembrance';
    expect(line?.favorites.map((f) => f.id)).toEqual(own ? undefined : [`${look}-line`]);
  });

  it('stays quiet in a memorial, also where something they loved is in another part', () => {
    const [ink] = drawnIn(life('remembrance', [undefined, SOCCER]));
    expect(themeFor('remembrance').world.light).toBe('soft');
    expect(ink?.finish.confetti).toBe(false);
    expect(ink?.chapterTurn).toBe('none');
    expect(ink?.runner.shape.kind).toBe('none');
  });
});

describe('the colors of one part', () => {
  const blue = { ...SOCCER, colors: BLUE };
  const maroon = { ...SOCCER, colors: MAROON };
  /** Cloth and paint are never quite the color somebody picked, but always nearer to it than to the other team's. */
  const near = (team: string[] | undefined, want: readonly string[]) => {
    const parts = (c: string) => [1, 3, 5].map((i) => Number.parseInt(c.slice(i, i + 2), 16));
    const apart = (a: string, b: string) =>
      parts(a).reduce((s, v, i) => s + Math.abs(v - (parts(b)[i] as number)), 0);
    return apart(team?.[0] ?? '#000000', want[0] as string);
  };

  it('are its own, right beside the same in other colors and further on', () => {
    const teams = teamIn(life('celebration', [blue, maroon, undefined, maroon]));
    for (const [i, own, other] of [
      [0, BLUE, MAROON],
      [1, MAROON, BLUE],
      [3, MAROON, BLUE],
    ] as const)
      expect(near(teams[i], own)).toBeLessThan(near(teams[i], other));
    expect(teams[1]).toEqual(teams[3]);
  });

  it('count before those for the whole story, and only in that part', () => {
    const theme = { dress: { teams: { soccer: MAROON } } };
    const [first, second] = teamIn(life('celebration', [blue, SOCCER], { theme }));
    expect(near(first, BLUE)).toBeLessThan(near(first, MAROON));
    expect(near(second, MAROON)).toBeLessThan(near(second, BLUE));
  });

  it('make two of it only where they differ: in the same ones it goes on as one', () => {
    const acts = (...parts: Stage[]) => lineOf(life('celebration', parts)).acts.length;
    expect(acts(blue, blue)).toBe(acts(SOCCER, SOCCER));
    expect(acts(blue, maroon)).toBe(acts(blue, blue) + 1);
    // Written another way it is the same color.
    expect(acts(blue, { ...SOCCER, colors: ['#1D4ED8', '#FFFFFF'] })).toBe(acts(blue, blue));
  });

  it('change nothing in what it is made of: that is said once for both', () => {
    const line = lineOf(life('party', [blue, maroon], { theme: { madeFor: { soccer: 'clay' } } }));
    expect(line.madeOf).toEqual({ soccer: 'clay' });
    expect(line.favorites.filter((f) => f.id === 'soccer')).toHaveLength(2);
  });
});

describe('whoever waits by half a letter', () => {
  it.each([60, 75, 90, 120])('hides no photo of %i', (photos) => {
    for (const look of LOOKS) {
      const story = life(look, EVERY_OTHER, { who: 'Emma', ...FIVE, photos });
      expect(story.chapters).toHaveLength(5);
      const { project, line } = laidOut(story);
      if (!line) throw new Error('not laid out as a line');
      const act = line.acts.find((a) => line.favorites[a.favorite]?.id === 'dance');
      const dancer = line.favorites[act?.favorite ?? -1] as Favorite;
      const course = layLine(line.start, line.curves, 12);
      const [at, h] = [course.at(act?.from ?? 0), course.heading(act?.from ?? 0)];
      const beside = stepAside(dancer, line.scale);
      const feet = { x: at.x - h.y * beside, y: at.y + h.x * beside };
      const tall = dancer.runner.size * line.scale ** 0.6;
      const files = new Map(project.assets.map((a) => [a.id, a]));
      for (const n of project.nodes) {
        const file = n.kind === 'note' ? undefined : files.get(n.assetId);
        if (!file?.width || !file.height) continue;
        const k = (360 * n.transform.scale) / Math.max(file.width, file.height) / 2;
        const { x, y } = n.transform;
        // Only from her middle to where her head is: an arm may reach over an edge.
        const over =
          Math.abs(x - feet.x) < file.width * k &&
          y + file.height * k > feet.y - tall * 0.95 &&
          y - file.height * k < feet.y;
        expect(over, `${look}: ${n.id}`).toBe(false);
      }
    }
  });
});

describe('the last view', () => {
  it.each(LOOKS)('in %s has no title that grows over the edge of its own ground', (look) => {
    for (const who of ['Emma', 'Jackson'])
      for (const photos of [60, 120]) {
        const line = lineOf(life(look, EVERY_OTHER, { who, ...FIVE, photos }));
        for (const t of line.titles) {
          if (t.kind !== 'part' || !t.grows) continue;
          const act = line.acts[t.act];
          const turn = (t.rotationDeg * Math.PI) / 180;
          const middle = t.x + t.grows.x * Math.cos(turn) - t.grows.y * Math.sin(turn);
          // Letters are at least a third as wide as they are high, in every face we have.
          const half = (Math.max(...t.lines.map((l) => l.length)) * t.size * t.grows.by) / 6;
          expect(middle - half, t.lines.join(' ')).toBeGreaterThan(act?.left ?? -Infinity);
          expect(middle + half, t.lines.join(' ')).toBeLessThan(act?.right ?? Infinity);
        }
      }
  });
});
