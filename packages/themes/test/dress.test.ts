import type { Chapter, Dress } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import {
  apart,
  contrast,
  dressed,
  FAVORITES,
  type Favorite,
  type FavoritePicture,
  favoritesOf,
  shadeLike,
  wearing,
  written,
} from '../src/index.ts';
import { lineBox } from './lineBox.ts';

const sheet = (id: string) => FAVORITES.find((f) => f.id === id) as Favorite;
const channels = (hex: string) =>
  [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

/** Teams people really have, the hard ones included: all dark, all white, the color of the grass. */
const TEAMS: [string, string][] = [
  ['#000000', '#000000'],
  ['#ffffff', '#ffffff'],
  ['#1f8a4c', '#14532d'],
  ['#c8202f', '#1f4fbf'],
  ['#ffe14d', '#ffffff'],
  ['#5b2a91', '#9aa3ad'],
];

describe('shades', () => {
  it('keep a color as it was asked for', () => {
    for (const to of ['#c8202f', '#ffffff', '#000000', '#f3cba9']) {
      expect(shadeLike('#22305c', '#22305c', to)).toBe(to);
    }
  });

  it('step to lighter and darker as the drawing did, in the same color', () => {
    const [r, g, b] = channels(shadeLike('#ff8a5c', '#ff7a4d', '#1f4fbf'));
    expect(b).toBeGreaterThan(r);
    expect(b).toBeGreaterThan(g);
    const main = '#a9693f';
    expect(contrast(shadeLike('#33284d', '#4a3a6e', main), '#000000')).toBeLessThan(
      contrast(main, '#000000'),
    );
    expect(contrast(shadeLike('#6a5a90', '#4a3a6e', main), '#000000')).toBeGreaterThan(
      contrast(main, '#000000'),
    );
  });

  it('of gray stay gray', () => {
    for (const to of ['#ffffff', '#9aa3ad', '#808080', '#000000']) {
      const [r, g, b] = channels(shadeLike('#93204a', '#d63c6c', to));
      expect(Math.max(r, g, b) - Math.min(r, g, b), to).toBeLessThan(36);
    }
  });

  it('are still there on black and on white, so a fold can be seen', () => {
    for (const to of ['#000000', '#ffffff']) {
      expect(shadeLike('#93204a', '#d63c6c', to)).not.toBe(to);
      expect(shadeLike('#ffd873', '#d63c6c', to)).not.toBe(to);
    }
  });
});

describe('colors that have to be seen', () => {
  it('are left alone when they can be, and moved only as far as it takes', () => {
    expect(apart('#ffffff', '#1f6b35', 3)).toBe('#ffffff');
    for (const ground of ['#4f9e45', '#e9f3f8', '#1f2a44', '#808080']) {
      for (const color of ['#4f9e45', '#e9f3f8', '#1f2a44', '#c8202f']) {
        expect(contrast(apart(color, ground, 3), ground)).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('can be read when written on any team', () => {
    for (const on of TEAMS.flat()) {
      expect(contrast(written('#c8202f', on), on), on).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('a team in Real', () => {
  it('can be read in the large words on that ground too, whatever its colors', () => {
    const has = FAVORITES.filter((f) => f.real && f.wears.team);
    expect(has.length).toBeGreaterThan(20);
    for (const f of has)
      for (const [one, other] of TEAMS) {
        const now = dressed(f, { teams: { [f.id]: [one, other] } });
        const ground = (now.real?.ground.colors ?? now.ground.colors)[1];
        const old = f.real?.words ?? [f.titles.color, f.titles.accent];
        for (const [i, word] of (now.real?.words ?? []).entries())
          if (word !== old[i])
            expect(contrast(word, ground), `${f.id} ${one} ${other}`).toBeGreaterThan(2.8);
      }
  });
});

describe('dressing a favorite', () => {
  it('with nothing chosen leaves every sheet as it was drawn', () => {
    for (const f of FAVORITES) {
      const plain = wearing(f, undefined);
      if (!f.wears.hair && !f.wears.figure && !f.real) expect(plain).toBe(f);
      expect(plain.colors).toEqual(f.colors);
      expect(plain.line).toEqual(f.line);
      // A suit chosen when there still was a choice, or a team for another sport, changes nothing.
      const odd: Dress = {
        outfits: { [f.id]: 'briefs' },
        teams: { nobody: ['#000000', '#ffffff'] },
      };
      expect(dressed(f, odd)).toEqual(dressed(f, undefined));
    }
  });

  it('only lists colors the sheet really uses, each in one place', () => {
    for (const f of FAVORITES) {
      const { wears, ...rest } = f;
      const drawn = JSON.stringify(rest).toLowerCase();
      const listed = [...(wears.team?.flat() ?? []), ...(wears.skin ?? [])].map((c) =>
        c.toLowerCase(),
      );
      expect(new Set(listed).size, f.id).toBe(listed.length);
      expect(
        listed.filter((c) => !drawn.includes(c)),
        f.id,
      ).toEqual([]);
    }
  });

  it('every sport has a team, whatever else comes in two colors can be given others, and everyone drawn has a skin to choose', () => {
    const team = FAVORITES.filter((f) => f.wears.team).map((f) => f.id);
    const people = FAVORITES.filter((f) => f.wears.skin).map((f) => f.id);
    expect(team).toEqual([
      'soccer',
      'basketball',
      'baseball',
      'softball',
      'football',
      'flag-football',
      'volleyball',
      'lacrosse',
      'field-hockey',
      'hockey',
      'wrestling',
      'tennis',
      'golf',
      'track',
      'running',
      'swimming',
      'diving',
      'mens-gymnastics',
      'gymnastics',
      'cheer',
      'electric-guitar',
      'bass-guitar',
      'marching-drums',
      'singing',
      'theatre',
      'marching-band',
      'color-guard',
      'esports',
      'robotics',
      'farm',
    ]);
    expect(people).toEqual([
      'softball',
      'flag-football',
      'lacrosse',
      'field-hockey',
      'hockey',
      'wrestling',
      'track',
      'running',
      'swimming',
      'diving',
      'mens-gymnastics',
      'gymnastics',
      'cheer',
      'marching-drums',
      'singing',
      'dance',
      'marching-band',
      'color-guard',
    ]);
  });

  it('puts the team on it, and nothing of the old colors is left', () => {
    for (const f of FAVORITES) {
      if (!f.wears.team) continue;
      const now = dressed(f, { teams: { [f.id]: ['#12ab34', '#ab12cd'] } });
      expect(now.wears.team?.map((t) => t[0])).toEqual(['#12ab34', '#ab12cd']);
      const text = JSON.stringify(now).toLowerCase();
      for (const old of f.wears.team.flat()) expect(text, `${f.id} ${old}`).not.toContain(old);
      expect(now.colors).toEqual(['#12ab34', '#ab12cd', '#ffffff']);
    }
  });

  it('changes the skin and nothing else', () => {
    for (const f of FAVORITES) {
      if (!f.wears.skin) continue;
      const now = dressed(f, { skin: '#a9693f' });
      expect(now.wears.skin?.[0]).toBe('#a9693f');
      expect(now.colors).toEqual(f.colors);
      expect(now.line).toEqual(f.line);
      expect(now.titles).toEqual(f.titles);
      expect(now.prints).toEqual(f.prints);
    }
  });

  it('keeps the line and the words easy to see, whatever the team', () => {
    for (const f of FAVORITES) {
      if (!f.wears.team) continue;
      const ground = f.ground.colors[0].slice(0, 7);
      for (const team of TEAMS) {
        const now = dressed(f, { teams: { [f.id]: team } });
        const told = `${f.id} ${team}`;
        // At least as easy as it is in the sheet's own colors, or easy enough by itself.
        const asWas = (was: string, is: string, least: number) =>
          expect(contrast(is.slice(0, 7), ground), told).toBeGreaterThanOrEqual(
            Math.min(least, contrast(was.slice(0, 7), ground)) - 0.01,
          );
        asWas(f.titles.color, now.titles.color, 3);
        asWas(f.titles.accent, now.titles.accent, 3);
        asWas(f.drawings.color, now.drawings.color, 2.2);
      }
    }
  });

  it('has a line that stands out from across the room, whatever the team', () => {
    const bold = FAVORITES.filter((f) => f.line.afar);
    expect(bold.length).toBeGreaterThan(9);
    for (const f of bold) {
      const ground = f.ground.colors[0].slice(0, 7);
      for (const team of [undefined, ...(f.wears.team ? TEAMS : [])]) {
        const now = team ? dressed(f, { teams: { [f.id]: team } }) : f;
        // Straight across the line: how much of it isn't the color of the ground. The top stroke is
        // what is seen, and neither a shadow nor a dash counts.
        const solid = (now.line.afar ?? []).filter((s) => s.color.length <= 7 && !s.dash);
        let seen = 0;
        for (let x = -115; x <= 115; x++) {
          const top = solid.filter((s) => Math.abs(x - s.offset) < s.width / 2).pop();
          if (top && contrast(top.color, ground) >= 2.2) seen++;
        }
        expect(seen, `${f.id} ${team}`).toBeGreaterThanOrEqual(120);
        // Past this it would touch the photos beside it.
        for (const s of now.line.afar ?? []) {
          expect(Math.abs(s.offset) + s.width / 2, f.id).toBeLessThanOrEqual(115);
        }
      }
    }
  });

  it('writes the age where it can be read under a taped photo, whatever the team', () => {
    for (const f of FAVORITES) {
      if (!f.wears.team || f.prints.frame === 'card') continue;
      for (const team of TEAMS) {
        const { ink, paper } = dressed(f, { teams: { [f.id]: team } }).prints;
        expect(contrast(ink, paper), `${f.id} ${team}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('writes the number so that it is seen on the jersey, whatever the team', () => {
    const hockey = sheet('hockey');
    const number = (f: Favorite) =>
      Object.values(f.pictures)
        .flatMap((p) => p.shapes)
        .find((s) => s.written)?.stroke ?? '';
    expect(number(hockey)).toBe('#ffffff');
    for (const team of TEAMS) {
      const now = number(dressed(hockey, { teams: { hockey: team } }));
      expect(contrast(now, team[0]), `${team}`).toBeGreaterThanOrEqual(2.6);
    }
    // A white jersey has its number in the team's other color, and a dark one in white as ever.
    expect(number(dressed(hockey, { teams: { hockey: ['#ffffff', '#c8202f'] } }))).toBe('#c8202f');
    expect(number(dressed(hockey, { teams: { hockey: ['#14532d', '#ffe14d'] } }))).toBe('#ffffff');
  });

  it('dresses a diver by the rules: a one-piece for her, nothing above the waist for him', () => {
    const diving = sheet('diving');
    const team = diving.wears.team?.flat().map((c) => c.toLowerCase()) ?? [];
    /** How far down the diver the suit begins, standing with both arms up. */
    const top = (dress: Dress) => {
      const { shape } = diving.runner;
      const name = shape.kind === 'thing' ? shape.picture : '';
      const p = dressed(diving, dress).pictures[name] as FavoritePicture;
      const suit = p.shapes.filter((s) => {
        const paint = s.fill ?? '';
        const colors = p.blends[paint]?.stops.map(([, c]) => c) ?? [paint];
        return colors.some((c) => team.includes(c.toLowerCase()));
      });
      const ys = suit.flatMap((s) => (s.d.match(/-?[\d.]+/g) ?? []).filter((_, i) => i % 2));
      return (Math.min(...ys.map(Number)) - p.box[1]) / p.box[3];
    };
    expect(top({ figure: 'female' })).toBeLessThan(0.35);
    expect(top({ figure: 'male' })).toBeGreaterThan(0.42);
    // Briefs chosen for her while that could still be chosen don't come back.
    expect(top({ figure: 'female', outfits: { diving: 'briefs' } })).toBeLessThan(0.35);
  });

  it('is the same every time, and never changes the sheet itself', () => {
    const f = sheet('hockey');
    const before = JSON.stringify(f);
    const dress: Dress = { skin: '#643720', teams: { hockey: ['#14532d', '#f4b92e'] } };
    expect(dressed(f, dress)).toEqual(dressed(f, structuredClone(dress)));
    expect(JSON.stringify(f)).toBe(before);
  });

  it('is what the keepsake is drawn with, each sport in its own team', () => {
    const box = lineBox(['Eli'], 20, { favorite: 'hockey' });
    box.theme.dress = { skin: '#8a4f2c', teams: { hockey: ['#14532d', '#f4b92e'] } };
    const [early, later] = box.chapters as [Chapter, Chapter];
    later.favoriteId = 'soccer';
    const worn = favoritesOf(box);
    const first = worn?.(early);
    const second = worn?.(later);
    expect(first?.wears.team?.[0][0]).toBe('#14532d');
    expect(first?.wears.skin?.[0]).toBe('#8a4f2c');
    expect(second?.id).toBe('soccer');
    expect(second?.wears).toEqual(sheet('soccer').wears);
  });
});
