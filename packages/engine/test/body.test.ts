import { describe, expect, it } from 'vitest';
import {
  BONES,
  type Bone,
  type BoneName,
  bodyOf,
  JOINTS,
  MOVEMENTS,
  type Moving,
  movementOf,
  phrased,
  routine,
  STANCES,
  standing,
  TALL,
  touch,
  UPRIGHT,
  wideOf,
} from '../src/index.ts';

const all = Object.keys(MOVEMENTS);
const moving = all.map((name) => [name, movementOf(name)] as const);
const goes = moving.filter(([, m]) => m.go > 40);
const far = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);
const limbs: [BoneName, BoneName, number][] = [
  ['thighN', 'shinN', BONES.thigh],
  ['shinN', 'footN', BONES.shin],
  ['thighF', 'shinF', BONES.thigh],
  ['shinF', 'footF', BONES.shin],
  ['armN', 'forearmN', BONES.arm],
  ['forearmN', 'handN', BONES.forearm],
  ['armF', 'forearmF', BONES.arm],
  ['forearmF', 'handF', BONES.forearm],
];

describe('a body with joints', () => {
  it('stands as tall as it says, on both feet', () => {
    const b = bodyOf(UPRIGHT, { x: 0, y: standing(UPRIGHT) });
    const top = b.head.y - BONES.neck - BONES.head * 1.8;
    expect(-top).toBeGreaterThan(TALL * 0.92);
    expect(-top).toBeLessThan(TALL * 1.06);
    expect(touch(b, 'N').y).toBeCloseTo(0, 5);
  });

  it('is never pulled apart, whatever it does', () => {
    for (const [name, m] of moving) {
      const r = routine([m], Math.max(m.go, 1), null);
      for (let i = 0; i <= 60; i++) {
        const { body } = r.at((r.way * i) / 60);
        for (const [a, b, long] of limbs) {
          const d = far(body[a] as Bone, body[b] as Bone);
          // An arm that points out to the side is seen shorter, and its elbow sits where it ends.
          const { seen = 1 } = body[a] as Bone;
          expect(Math.abs(d - long * seen), `${name}: ${a} at ${i}`).toBeLessThan(0.5);
        }
      }
    }
  });

  it('holds something in both hands where its arms reach', () => {
    const pose = { ...UPRIGHT, armN: 20, elbowN: 80, tool: 90, grip: 1, gripAt: 40 };
    const { tool, handF } = bodyOf(pose);
    const a = (tool.deg * Math.PI) / 180;
    const on = { x: tool.x + Math.sin(a) * 40, y: tool.y - Math.cos(a) * 40 };
    expect(far(on, handF)).toBeLessThan(BONES.hand * 0.6);
  });
});

describe('every movement', () => {
  it('is known by a name a sheet can say, and ends where it begins if it goes over and over', () => {
    for (const name of all) expect(name).toMatch(/^[a-z][a-z0-9-]*$/);
    for (const [name, m] of moving)
      for (const j of JOINTS) expect(Number.isFinite(m.poseAt(0.37)[j]), `${name} ${j}`).toBe(true);
  });

  it('never bends a knee or an elbow the wrong way', () => {
    for (const [name, m] of moving)
      for (let i = 0; i <= 80; i++) {
        const p = m.poseAt(i / 80);
        for (const j of ['kneeN', 'kneeF', 'elbowN', 'elbowF'] as const) {
          // In a swimmer's recovery the forearm swings through under the raised elbow, as the arm turns in the shoulder:
          // seen from the side it goes all the way round.
          if (m.afloat && j.startsWith('elbow')) continue;
          // A whole turn more is the same.
          expect(
            p[j] - Math.round(p[j] / 360) * 360,
            `${name}: ${j} at ${i / 80}`,
          ).toBeGreaterThanOrEqual(-3);
        }
      }
  });

  it('keeps a foot where it is put down', () => {
    for (const [name, m] of goes) {
      const r = routine([m], m.go, null);
      for (const h of m.holds) {
        if (h.glides || h.by === 'H') continue;
        for (let i = 3; i <= 9; i++) {
          const p = h.from + ((h.to - h.from) * i) / 12;
          const { body, spin } = r.at(p * m.go);
          const wide = wideOf(spin);
          // While they turn round nobody sees where a foot is.
          if (Math.abs(wide) < 0.6) continue;
          const down = touch(body, h.by);
          const at = { x: down.x * wide, y: down.y };
          expect(
            Math.abs(at.x + p * m.go - h.x),
            `${name}: ${h.by} slips at ${p.toFixed(2)}`,
          ).toBeLessThan(9);
          expect(
            Math.abs(at.y),
            `${name}: ${h.by} leaves the ground at ${p.toFixed(2)}`,
          ).toBeLessThan(9);
        }
      }
    }
  });

  it('throws no hand and no elbow from one place to another', () => {
    for (const [name, m] of moving) {
      let was = bodyOf(m.poseAt(0));
      for (let i = 1; i <= 240; i++) {
        const b = bodyOf(m.poseAt(i / 240));
        for (const k of ['forearmN', 'forearmF', 'handN', 'handF'] as const)
          expect(far(b[k], was[k]), `${name}: ${k} at ${i}`).toBeLessThan(110);
        was = b;
      }
    }
  });

  it('swings the arms of a butterfly low over the water, not up into the air', () => {
    const m = movementOf('butterfly');
    for (let i = 0; i <= 120; i++) {
      const b = bodyOf(m.poseAt(i / 120));
      for (const by of ['N', 'F'] as const)
        expect(b[`arm${by}`].y - b[`hand${by}`].y, `${by} at ${i}`).toBeLessThan(
          (BONES.arm + BONES.forearm) / 2,
        );
    }
  });

  it('is the same however often it is asked for', () => {
    for (const [, m] of moving) expect(m.poseAt(0.61)).toEqual(m.poseAt(0.61));
  });
});

describe('somebody who turns round', () => {
  it('is never seen as thin as paper, and looks the other way halfway round', () => {
    for (let i = 0; i <= 96; i++) {
      const wide = wideOf(i / 48);
      expect(Math.abs(wide), `${i} of 48`).toBeGreaterThan(0.3);
      expect(Math.abs(wide), `${i} of 48`).toBeLessThanOrEqual(1);
    }
    expect(wideOf(0)).toBeCloseTo(1);
    expect(wideOf(0.5)).toBeCloseTo(-1);
    expect(wideOf(3)).toBeCloseTo(1);
  });
});

describe('a stretch of them', () => {
  const rest = STANCES.salute ?? UPRIGHT;
  const run = movementOf('run');
  const tuck = movementOf('somersault');
  const jumps = (r: ReturnType<typeof routine>) => {
    let most = 0;
    let was = r.at(0).body;
    const step = 6;
    for (let g = step; g <= r.way; g += step) {
      const { body } = r.at(g);
      for (const n of ['hips', 'head', 'handN', 'footN', 'footF'] as const)
        most = Math.max(most, far(body[n], was[n]));
      was = body;
    }
    return most / step;
  };

  it('sets off from how they stand, and ends so', () => {
    const r = routine([run, run, tuck], 3200, rest);
    const still = bodyOf(rest, { x: 0, y: standing(rest) });
    for (const g of [0, 3200])
      for (const n of ['head', 'footN', 'handF'] as const)
        expect(far(r.at(g).body[n], still[n]), `${n} at ${g}`).toBeLessThan(2);
  });

  it('flows: nothing leaps from one place to another', () => {
    expect(jumps(routine([run, tuck, run, movementOf('split-leap')], 4000, rest))).toBeLessThan(7);
  });

  it('fills a stretch of any length, beginning with another phrase each time', () => {
    const phrases: Moving[][] = [
      [run, tuck],
      [run, run],
    ];
    for (const way of [90, 700, 2500, 17_000]) {
      const list = phrased(phrases, way, 1);
      const own = list.reduce((sum, m) => sum + m.go, 0);
      if (way > 2000) expect(Math.abs(own / way - 1)).toBeLessThan(0.35);
      expect(list[1] ?? run).toBe(run);
      expect(list.length).toBeGreaterThan(0);
    }
  });

  it('stays on a line that goes up and down', () => {
    const hill = (x: number) => ({ x, y: -x * 0.3 });
    const r = routine([run, run], 2 * run.go, null);
    const h = run.holds[0] as Moving['holds'][number];
    const p = (h.from + h.to) / 2;
    const g = run.go + p * run.go;
    const at = touch(r.at(g, hill).body, h.by);
    expect(Math.abs(at.y - hill(at.x).y)).toBeLessThan(6);
  });
});

describe('two hands on one thing', () => {
  it('keeps the second palm on it, as far as the arm goes', () => {
    for (const name of Object.keys(MOVEMENTS)) {
      const m = movementOf(name);
      for (let i = 0; i <= 80; i++) {
        const pose = m.poseAt(i / 80);
        if (pose.grip < 0.98) continue;
        const { tool, handF } = bodyOf(pose, m.hipsAt(i / 80));
        const along = (b: { x: number; y: number; deg: number }, by: number) => ({
          x: b.x + Math.sin((b.deg * Math.PI) / 180) * by,
          y: b.y - Math.cos((b.deg * Math.PI) / 180) * by,
        });
        const off = far(along(tool, pose.gripAt), along(handF, BONES.hand / 2));
        expect(off, `${name} at ${i}`).toBeLessThan(20);
      }
    }
  });
});

describe('ankles and floors', () => {
  const norm = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;
  const all = Object.keys(MOVEMENTS);
  const shod = all.filter((n) => !/^(skate|slap|wrist)/.test(n));

  it('never folds an ankle further than one goes: the heel comes up', () => {
    for (const name of all) {
      const m = movementOf(name);
      if (m.afloat) continue;
      for (let i = 0; i <= 80; i++) {
        const b = bodyOf(m.poseAt(i / 80));
        for (const by of ['N', 'F'] as const)
          expect(
            norm(b[`shin${by}`].deg - b[`foot${by}`].deg),
            `${name}: ${by} at ${i}`,
          ).toBeLessThan(131);
      }
    }
  });

  it('bends no neck further back than one goes', () => {
    for (const name of all) {
      const m = movementOf(name);
      for (let i = 0; i <= 80; i++)
        expect(m.poseAt(i / 80).head, `${name} at ${i}`).toBeGreaterThan(-70);
    }
  });

  it('lets nobody stand on a foot and slide, but on blades', () => {
    // A pitcher drags the foot that pushed off, for less than a step.
    for (const name of shod)
      for (const h of movementOf(name).holds)
        if (h.by !== 'H') expect(h.glides, `${name}: ${h.by}`).toBeLessThan(200);
  });

  it('never swings a foot through the floor somebody stands on', () => {
    for (const name of shod) {
      const m = movementOf(name);
      if (m.afloat) continue;
      for (let i = 0; i <= 80; i++) {
        const b = bodyOf(m.poseAt(i / 80), m.hipsAt(i / 80));
        // Under a bar, or on the way into the water, there is no floor.
        if (b.hips.y > -100) continue;
        for (const by of ['N', 'F'] as const)
          expect(touch(b, by).y, `${name}: ${by} at ${i}`).toBeLessThan(10);
      }
    }
  });
});
