import { describe, expect, it } from 'vitest';
import {
  type Bone,
  HOOVES,
  HORSE,
  HORSE_BONES,
  HORSE_FENCE,
  HORSE_MOVES,
  HORSE_STANDS,
  HORSE_TALL,
  type HorseBody,
  hoofOn,
  horseDoes,
  horseOf,
  routine,
  strideOut,
} from '../src/index.ts';

const all = Object.keys(HORSE_MOVES).map((name) => [name, horseDoes(name)] as const);
const goes = all.filter(([, m]) => m.go > 40);
type Part = Exclude<keyof HorseBody, 'look'>;
const far = (a: Bone, b: Bone) => Math.hypot(a.x - b.x, a.y - b.y);
const chain = (names: readonly (keyof typeof HORSE_BONES)[], last: string) =>
  names.flatMap((bone, i) =>
    (['N', 'F'] as const).map(
      (side) =>
        [`${bone}${side}`, `${names[i + 1] ?? last}${side}`, HORSE_BONES[bone]] as [
          Part,
          Part,
          number,
        ],
    ),
  );
const limbs = [
  ...chain(['arm', 'forearm', 'foreCannon'], 'foreHoof'),
  ...chain(['thigh', 'gaskin', 'hindCannon'], 'hindHoof'),
];
const still = horseOf(HORSE_STANDS, { x: 0, y: HORSE.standing(HORSE_STANDS) });
/** How many hooves are down at a moment of a movement. */
const down = (name: string, p: number) =>
  new Set(
    horseDoes(name)
      .holds.filter((h) => p >= h.from && p <= h.to)
      .map((h) => h.by),
  ).size;
const phases = Array.from({ length: 200 }, (_, i) => i / 200);

describe('a horse with joints', () => {
  it('stands square on all four hooves', () => {
    for (const by of HOOVES) expect(Math.abs(hoofOn(still, by).y), by).toBeLessThan(1);
    const top = Math.min(...Object.values(still).map((b) => (b as Bone).y));
    expect(-top).toBeGreaterThan(HORSE_TALL * 0.75);
    expect(-top).toBeLessThan(HORSE_TALL);
  });

  it('is never pulled apart, whatever it does', () => {
    for (const [name, m] of all) {
      const r = routine([m], Math.max(m.go, 1), null);
      for (let i = 0; i <= 60; i++) {
        const { body } = r.at((r.way * i) / 60);
        for (const [a, b, long] of limbs)
          expect(Math.abs(far(body[a], body[b]) - long), `${name}: ${a} at ${i}`).toBeLessThan(0.5);
      }
    }
  });

  it('puts its hooves down, and they stay there until they leave the ground', () => {
    for (const [name, m] of goes) {
      const r = routine([m], m.go, null);
      for (const h of m.holds) {
        if (h.glides) continue;
        for (let i = 3; i <= 9; i++) {
          const p = h.from + ((h.to - h.from) * i) / 12;
          const at = hoofOn(r.at(p * m.go).body, h.by);
          const off = `${name}: ${h.by} at ${p.toFixed(2)}`;
          expect(Math.abs(at.x + p * m.go - h.x), off).toBeLessThan(9);
          expect(Math.abs(at.y), off).toBeLessThan(9);
        }
      }
    }
  });

  it('never goes through the ground', () => {
    for (const [name, m] of goes) {
      const r = routine([m], m.go, null);
      for (const p of phases)
        for (const by of HOOVES)
          expect(
            hoofOn(r.at(p * m.go).body, by).y,
            `${name}: ${by} at ${p.toFixed(2)}`,
          ).toBeLessThan(6);
    }
  });

  it('bends its legs only the way a horse can', () => {
    for (const [name, m] of all)
      for (const p of phases) {
        const pose = m.poseAt(p);
        for (const joint of ['kneeN', 'kneeF', 'stifleN', 'stifleF', 'hockN', 'hockF'] as const)
          expect(pose[joint], `${name}: ${joint} at ${p.toFixed(2)}`).toBeGreaterThan(-3);
      }
  });

  it('gallops in four beats, and canters in three, each with a moment in the air', () => {
    const beats = (name: string) => {
      const from = horseDoes(name)
        .holds.map((h) => ((h.from % 1) + 1) % 1)
        .sort((a, b) => a - b);
      return from.filter((f, i) => i === 0 || f - (from[i - 1] as number) > 0.04);
    };
    // One that is down as a stride begins is told in two parts, and counts once.
    expect(new Set(horseDoes('gallop').holds.map((h) => h.by)).size).toBe(4);
    expect(beats('gallop').length).toBeGreaterThanOrEqual(4);
    expect(beats('canter').length).toBeGreaterThanOrEqual(3);
    for (const name of ['gallop', 'canter'])
      expect(phases.filter((p) => down(name, p) === 0).length, name).toBeGreaterThan(8);
    expect(phases.some((p) => down('walks-on', p) < 2)).toBe(false);
  });

  it('is over the fence with all four hooves at once', () => {
    const m = horseDoes('jumps-a-fence');
    const r = routine([m], m.go, null);
    const { body } = r.at(HORSE_FENCE);
    for (const by of HOOVES) expect(hoofOn(body, by).y, by).toBeLessThan(-40);
  });

  it('is the same however often it is asked for', () => {
    for (const [, m] of all) expect(m.poseAt(0.61)).toEqual(m.poseAt(0.61));
  });
});

describe('a stretch of a horse', () => {
  const goesBy = {
    sets: [horseDoes('sets-off'), horseDoes('canter')],
    halts: [horseDoes('canter'), horseDoes('halt')],
    phrases: [[horseDoes('gallop')]],
  };
  const ways = [900, 1500, 2100, 3300, 5200, 9000, 19_000];

  it('sets off from how it stands, and ends so', () => {
    for (const way of ways) {
      const r = strideOut(goesBy, way, 0, HORSE_STANDS);
      expect(r.way).toBeCloseTo(way, 3);
      for (const g of [0, way])
        for (const n of ['head', 'foreHoofN', 'hindHoofF', 'tailC'] as const)
          expect(far(r.at(g).body[n], still[n]), `${n} at ${g} of ${way}`).toBeLessThan(2);
    }
  });

  it('flows: nothing leaps from one place to another', () => {
    for (const way of ways) {
      const r = strideOut(goesBy, way, 0, HORSE_STANDS);
      let was = r.at(0).body;
      for (let g = 6; g <= way; g += 6) {
        const { body } = r.at(g);
        // A hoof on its way forward goes several times as fast as the horse.
        for (const n of ['croup', 'head', 'foreHoofN', 'foreHoofF', 'hindHoofN'] as const)
          expect(far(body[n], was[n]) / 6, `${n} at ${g} of ${way}`).toBeLessThan(11);
        was = body;
      }
    }
  });

  it('comes to its fence at the same place, however long the way there is', () => {
    const lands = [horseDoes('jumps-a-fence')];
    const [jump, halt] = [lands[0], horseDoes('halt')].map((m) => m?.go ?? 0) as [number, number];
    for (const way of [2060, 2700, 5200]) {
      const r = strideOut({ ...goesBy, lands }, way, 0, HORSE_STANDS);
      const { body } = r.at(way - halt - jump + HORSE_FENCE);
      for (const by of HOOVES) expect(hoofOn(body, by).y, `${by} of ${way}`).toBeLessThan(-40);
    }
  });

  it('stands with all four hooves on a line that goes up and down', () => {
    const hill = (x: number) => ({ x, y: -x * 0.3 });
    const m = horseDoes('gallop');
    const r = routine([m, m], 2 * m.go, null);
    for (const h of m.holds) {
      const p = (h.from + h.to) / 2;
      if (p < 0 || p > 1) continue;
      const at = hoofOn(r.at(m.go + p * m.go, hill).body, h.by);
      expect(Math.abs(at.y - hill(at.x).y), h.by).toBeLessThan(9);
    }
  });
});
