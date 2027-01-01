import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Dress } from '@recherish/schema';
import { dressed, FAVORITES } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { MADE_HERE } from '../../../scripts/real/pictures.ts';
import { type RealSheet, realNames } from '../src/real.ts';
import { rgbOf } from '../src/show/made/coats.ts';
import { litTables, PLAIN } from '../src/show/made/real.ts';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const real = FAVORITES.filter((f) => f.real);

/** Where a picture lies: a favorite's own beside its sheet, and what several of them use in one place. */
const placeOf = (name: string) => {
  const [folder, one] = name.split('/') as [string, string];
  return {
    home: folder === 'materials' ? `${root}materials` : `${root}favorites/${folder}/real`,
    one,
  };
};
/** One of the many on a picture: `guitar/all/pick`. */
const thingOn = (name: string) => name.split('/')[2];
type Listed = Omit<RealSheet, 'picture' | 'mask'> & { mask?: boolean };
const listed = (home: string): Record<string, Listed> =>
  JSON.parse(readFileSync(`${home}/pictures.json`, 'utf8'));

/** How many dots wide and high it is, as the file itself says. */
function sizeOf(file: string): [number, number] {
  const b = readFileSync(file);
  const kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  const bits = b.readUInt32LE(21);
  return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
}

/** Everyone who can be chosen: her and him, with their hair in every way. */
const dresses: Dress[] = (['female', 'male'] as const).flatMap((figure) =>
  (['short', 'medium', 'long', 'up'] as const).map((worn) => ({ figure, hair: { worn } })),
);
const needed = [
  ...new Set(real.flatMap((f) => dresses.flatMap((d) => realNames([dressed(f, d)])))),
];

describe('the finished pictures of the real thing', () => {
  it('are all there, whoever was chosen, and every view lies on its picture', () => {
    expect(needed.length).toBeGreaterThan(0);
    for (const name of needed) {
      const { home, one } = placeOf(name);
      const sheet = listed(home)[one];
      expect(sheet, name).toBeDefined();
      const [w, h] = sizeOf(`${home}/${one}.webp`);
      expect(sheet?.views.length, name).toBeGreaterThan(0);
      for (const [x, y, wide, high] of sheet?.views ?? []) {
        expect(x + wide, name).toBeLessThanOrEqual(w);
        expect(y + high, name).toBeLessThanOrEqual(h);
      }
      for (const [first, many] of Object.values(sheet?.names ?? {}))
        expect(first + many, name).toBeLessThanOrEqual(sheet?.views.length ?? 0);
      expect(existsSync(`${home}/${one}.mask.webp`), name).toBe(sheet?.mask === true);
      if (sheet?.mask) expect(sizeOf(`${home}/${one}.mask.webp`), name).toEqual([w, h]);
    }
  });

  it('can be made again, every one of them, and none lies there that nobody needs', () => {
    const alone = needed.filter((n) => !n.endsWith('/all'));
    expect(MADE_HERE.map((p) => p.name).sort()).toEqual([...alone].sort());
    for (const f of real)
      if (f.real?.all) expect(existsSync(`${root}scripts/real/things/${f.id}.ts`), f.id).toBe(true);
    const homes = new Set(needed.map((n) => placeOf(n).home));
    for (const home of homes) {
      const there = readdirSync(home)
        .filter((f) => f !== 'pictures.json')
        .map((f) => f.replace(/(\.mask)?\.webp$/, ''));
      expect(new Set(there)).toEqual(new Set(Object.keys(listed(home))));
    }
  });

  it('have everything on them that a sheet draws, and turn hair and shadow with whoever they belong to', () => {
    const views = (name: string) => {
      const { home, one } = placeOf(name);
      const sheet = listed(home)[one];
      const own = thingOn(name);
      return own ? sheet?.names?.[own]?.[1] : sheet?.views.length;
    };
    const missing = new Set<string>();
    for (const f of real)
      for (const d of dresses)
        for (const p of Object.values(dressed(f, d).pictures)) {
          if (typeof p.real !== 'object') continue;
          const own = views(p.real.picture);
          if (!own) {
            missing.add(p.real.picture);
            continue;
          }
          for (const also of [p.real.hair, p.real.shade && `${p.real.picture}-shade`])
            if (also && views(also) !== own) missing.add(also);
        }
    expect([...missing]).toEqual([]);
  });

  it('are small enough: the download grows by less than 60 MB', () => {
    const bytes = (home: string) =>
      // One that needs nothing of its own, such as a ball in front of a hoop, has no folder.
      (existsSync(home) ? readdirSync(home) : []).reduce(
        (all, f) => all + statSync(`${home}/${f}`).size,
        0,
      );
    const own = real.map((f) => bytes(`${root}favorites/${f.id}/real`));
    const all = own.reduce((a, b) => a + b, 0) + bytes(`${root}materials`);
    expect(all).toBeLessThan(60e6);
  });

  it('make a saved keepsake no more than 2 MB larger, less than one photo from a phone', () => {
    const inside = (name: string) => {
      const { home, one } = placeOf(name);
      const files = [`${home}/${one}.webp`, `${home}/${one}.mask.webp`].filter(existsSync);
      // As it lies in the page itself, three bytes are written as four letters.
      return files.reduce((all, f) => all + (statSync(f).size * 4) / 3, 0);
    };
    const heavy = real.map((f) => {
      const each = dresses.map((d) =>
        [...new Set(realNames([dressed(f, d)]))].reduce((all, n) => all + inside(n), 0),
      );
      return [f.id, Math.round(Math.max(...each) / 1e4) / 100] as const;
    });
    expect(heavy.filter(([, mb]) => mb > 2).sort((a, b) => b[1] - a[1])).toEqual([]);
  });
});

describe('a color somebody chose, on the real thing', () => {
  // From the lightest skin that can be chosen to the darkest, and two teams' colors.
  it.each(['#f6d5bd', '#e2ad86', '#c78a5e', '#a9693f', '#7a5038', '#4a2e20', '#c8202f', '#14284a'])(
    'is that color where it lies in plain light, darker in the shade, and it shines: %s',
    (color) => {
      const plain = Math.round(PLAIN * 255);
      litTables(color).forEach((table, n) => {
        const own = rgbOf(color)[n] as number;
        expect(Math.abs((table[plain] as number) - own)).toBeLessThan(4);
        expect(table[plain >> 1]).toBeLessThan(own);
        expect(table[255]).toBeGreaterThan(own);
        for (let i = 1; i < 256; i++)
          expect(table[i]).toBeGreaterThanOrEqual(table[i - 1] as number);
      });
    },
  );
});
