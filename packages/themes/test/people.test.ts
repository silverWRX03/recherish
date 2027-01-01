import { bodyOf, HORSE_STANCES, movementOf, STANCES, standing, UPRIGHT } from '@recherish/engine';
import { describe, expect, it } from 'vitest';
import {
  cutOf,
  dressed,
  FAVORITES,
  jointed,
  loadFavorite,
  peopleOf,
  pieceName,
  piecesOf,
  turnedPath,
  type Wears,
} from '../src/index.ts';

const people = FAVORITES.filter((f) => Object.keys(peopleOf(f)).length > 0);

describe('a path that is moved and turned', () => {
  it('goes to where it is put', () => {
    expect(turnedPath('M0,0 L10,0', { x: 5, y: 5, deg: 90 }).d).toBe('M5,5 L5,15');
    expect(turnedPath('m1,1 l10,0 v5 h-10 z', { x: 0, y: 0, deg: 0 }).d).toBe(
      'M1,1 L11,1 L11,6 L1,6 Z',
    );
  });

  it('knows how far a round one reaches', () => {
    const { through } = turnedPath('M-10,0 a10,10 0 1 1 20,0 a10,10 0 1 1 -20,0 Z', {
      x: 100,
      y: 0,
      deg: 30,
    });
    for (const i of [0, 1] as const) {
      const all = through.map((p) => p[i]);
      expect(Math.max(...all) - Math.min(...all)).toBeGreaterThan(15);
      expect(Math.max(...all) - Math.min(...all)).toBeLessThan(21);
    }
  });
});

describe('people with joints', () => {
  it('are somewhere', () => expect(people.map((f) => f.id)).toContain('gymnastics'));

  it.each(people.map((f) => [f.id, f] as const))('%s: has every piece, dressed', (_, f) => {
    for (const [who, one] of Object.entries(peopleOf(f))) {
      const { pieces, nameOf } = cutOf(one);
      // Loose cloth is only there on whoever wears some, and loose hair once it is known how they wear it.
      for (const p of pieces)
        if (!/^(tails|skirt|hair\d)$/.test(p))
          expect(f.pictures[nameOf(p, who)], `${who} ${p}`).toBeDefined();
      if ('coat' in one && one.coat) {
        expect(HORSE_STANCES[one.stands]).toBeDefined();
        continue;
      }
      const head = f.pictures[pieceName('head', who)];
      expect(head?.shapes.filter((s) => s.hair === 'over')).toHaveLength(1);
      expect(STANCES[one.stands]).toBeDefined();
      if (one.hold) expect(f.pictures[one.hold.picture]).toBeDefined();
    }
  });

  it.each(people.map((f) => [f.id, f] as const))('%s: wears what the family chooses', (_, f) => {
    if (!f.wears.team) return;
    const wearing = JSON.stringify(
      Object.entries(dressed(f, { teams: { [f.id]: ['#00a651', '#fff200'] } }).pictures).filter(
        ([name]) => Object.keys(peopleOf(f)).some((who) => name.startsWith(`${who}-`)),
      ),
    );
    const before = JSON.stringify(
      Object.entries(f.pictures).filter(([name]) =>
        Object.keys(peopleOf(f)).some((who) => name.startsWith(`${who}-`)),
      ),
    );
    expect(wearing).not.toBe(before);
  });

  it.each(people.map((f) => [f.id, f] as const))('%s: are kept with a saved keepsake', (_, f) => {
    const theirs = dressed(f, {
      teams: { [f.id]: ['#00a651', '#fff200'] },
      skin: '#8a5a3c',
      hair: { worn: 'long' },
    });
    const read = loadFavorite(JSON.parse(JSON.stringify(theirs)));
    expect(read.ok ? '' : read.problem).toBe('');
    if (read.ok) expect(read.favorite.pictures).toEqual(theirs.pictures);
  });

  it('may be a horse, and one that was saved as whole pictures still loads', () => {
    const f = FAVORITES.find((q) => q.id === 'horses');
    if (f?.runner.shape.kind !== 'thing') throw new Error('no horse');
    const { person: _, picture, ...shape } = f.runner.shape;
    const whole = f.pictures[picture];
    const old = {
      ...f,
      pictures: { ...f.pictures, stand: whole, gallop1: whole, gallop2: whole },
      runner: {
        ...f.runner,
        shape: {
          ...shape,
          picture: 'stand',
          steps: { pictures: ['gallop1', 'gallop2'], every: 64 },
        },
      },
      finish: { ...f.finish, thrown: true, takes: undefined },
    };
    const read = loadFavorite(JSON.parse(JSON.stringify(old)));
    expect(read.ok ? '' : read.problem).toBe('');
    if (!read.ok || read.favorite.runner.shape.kind !== 'thing') return;
    expect(read.favorite.runner.shape.steps?.pictures).toEqual(['gallop1', 'gallop2']);
    expect(Object.keys(peopleOf(read.favorite))).toHaveLength(0);
  });

  it('are either somebody in clothes or a horse with a coat', () => {
    const f = FAVORITES.find((q) => q.id === 'horses');
    if (f?.runner.shape.kind !== 'thing') throw new Error('no horse');
    const { shape } = f.runner;
    const read = (more: object) => {
      const person = { ...shape.person, ...more };
      return loadFavorite(
        JSON.parse(JSON.stringify({ ...f, runner: { ...f.runner, shape: { ...shape, person } } })),
      );
    };
    expect(read({}).ok).toBe(true);
    expect(read({ coat: undefined }).ok).toBe(false);
    expect(read({ waits: 'run' }).ok).toBe(false);
    expect(read({ halts: undefined }).ok).toBe(false);
  });

  it('stand still where nobody moves, on their own feet', () => {
    const f = FAVORITES.find((q) => q.id === 'gymnastics');
    if (!f || f.runner.shape.kind !== 'thing') throw new Error('no gymnast');
    const still = f.pictures[f.runner.shape.picture];
    const [, top, , high] = still?.box ?? [0, 0, 0, 0];
    expect(top + high).toBeGreaterThan(-5);
    expect(top + high).toBeLessThan(30);
    expect(still?.head).toBeDefined();
    const pose = STANCES.salute ?? UPRIGHT;
    const { head } = bodyOf(pose, { x: 0, y: standing(pose) });
    expect(Math.abs((still?.head?.at[1] ?? 0) - head.y)).toBeLessThan(110);
  });

  it('turn over only where water is under them, if they dive', () => {
    const divers = people.flatMap(({ runner: { shape } }) =>
      shape.kind === 'thing' && shape.person?.dives ? [shape.person] : [],
    );
    expect(divers.length).toBeGreaterThan(0);
    const turns = (name: string) =>
      Math.max(
        ...Array.from({ length: 41 }, (_, i) => Math.abs(movementOf(name).poseAt(i / 40).turn)),
      );
    for (const d of divers) {
      // On the board they jump, as in practice; the dive that ends the story goes in head first.
      for (const name of d.does.flat()) expect(turns(name), name).toBeLessThan(90);
      expect(Math.max(...(d.lands ?? []).map(turns))).toBeGreaterThan(120);
    }
  });

  it('are turned from wood for Real, with a ball at each joint', () => {
    const wears: Wears = {
      skin: '#c08a63',
      skinFar: '#a07050',
      chest: { color: '#112233', edge: '#112233' },
      hips: { color: '#112233', edge: '#112233' },
    };
    const [flat, wood] = [piecesOf(wears), piecesOf(wears, true, true)];
    expect(wood[pieceName('shinN')]?.shapes.length).toBeGreaterThan(
      flat[pieceName('shinN')]?.shapes.length ?? 0,
    );
    expect(wood[pieceName('chest')]).toEqual(flat[pieceName('chest')]);
    const f = FAVORITES.find((q) => q.id === 'gymnastics');
    if (f)
      expect(jointed(f, true).pictures[pieceName('thighN')]).not.toEqual(
        f.pictures[pieceName('thighN')],
      );
  });
});
