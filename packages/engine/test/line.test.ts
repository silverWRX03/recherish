import { describe, expect, it } from 'vitest';
import {
  acrossAt,
  actAt,
  fitPoints,
  hopAt,
  hopsIn,
  type LineTrack,
  landingsIn,
  layLine,
  leapAt,
  lensFor,
  type MoveFeel,
  planLegs,
  runnerAt,
  STAGE,
  splineThrough,
  toPicture,
  whenAt,
} from '../src/index.ts';

const rolls: MoveFeel = {
  pace: 3000,
  strike: 0.8,
  beat: 0.5,
  sway: 0,
  hop: { height: 0, length: 400, fade: 0 },
  rise: 1,
};
const hops: MoveFeel = { ...rolls, strike: 0, hop: { height: 1, length: 500, fade: 0 } };

const curves = splineThrough([
  { x: 0, y: 0, dir: 0 },
  { x: 1000, y: -600 },
  { x: 2200, y: 300 },
  { x: 4000, y: 0, dir: 0 },
]);
const course = layLine([0, 0], curves);

function track(): LineTrack {
  return {
    course,
    acts: [
      { from: 0, to: 2000, feel: rolls },
      { from: 2000, to: course.length, feel: hops },
    ],
    rests: new Map(),
    follow: 3000,
  };
}

describe('the line', () => {
  it('goes through every point it was given, and is smooth where curves meet', () => {
    expect(curves).toHaveLength(3);
    expect(curves.map((c) => [c[4], c[5]])).toEqual([
      [1000, -600],
      [2200, 300],
      [4000, 0],
    ]);
    for (let i = 0; i < curves.length - 1; i++) {
      const a = curves[i] as (typeof curves)[number];
      const b = curves[i + 1] as (typeof curves)[number];
      const into = Math.atan2(a[5] - a[3], a[4] - a[2]);
      const out = Math.atan2(b[1] - a[5], b[0] - a[4]);
      expect(Math.abs(Math.atan2(Math.sin(into - out), Math.cos(into - out)))).toBeLessThan(1e-6);
    }
  });

  it('is measured evenly along its length', () => {
    let last = course.at(0);
    for (let s = 100; s <= course.length - 100; s += 100) {
      const p = course.at(s);
      const d = Math.hypot(p.x - last.x, p.y - last.y);
      expect(d).toBeGreaterThan(92);
      expect(d).toBeLessThanOrEqual(100.5);
      const h = course.heading(s);
      expect(Math.hypot(h.x, h.y)).toBeCloseTo(1, 5);
      last = p;
    }
    expect(course.ends.at(-1)).toBeCloseTo(course.length, 0);
  });

  it('is handed from one favorite to the next where their stretches meet', () => {
    const t = track();
    expect(actAt(t.acts, 100)).toBe(0);
    expect(actAt(t.acts, 2100)).toBe(1);
    const { legs, dur } = planLegs(t, 500, 3500);
    expect(legs).toHaveLength(2);
    expect(legs.map((l) => [l.from, l.to, l.act])).toEqual([
      [500, 2000, 0],
      [2000, 3500, 1],
    ]);
    expect(legs[0]?.handsOver).toBe(true);
    expect(legs[1]?.takesOver).toBe(true);
    // There is a moment to see it handed over.
    const [first, second] = legs as [(typeof legs)[number], (typeof legs)[number]];
    expect(second.start).toBeGreaterThan(first.start + first.dur + 0.3);
    expect(dur).toBeGreaterThanOrEqual(second.start + second.dur);
  });

  it('never goes back, and stands still between moves', () => {
    const t = track();
    const { legs } = planLegs(t, 500, 3500);
    let last = 0;
    for (let at = 0; at < 8; at += 1 / 30) {
      const r = runnerAt(legs, t.acts, at, 500);
      expect(r.s).toBeGreaterThanOrEqual(last - 1e-6);
      expect(r.s).toBeLessThanOrEqual(3500 + 1e-6);
      last = r.s;
    }
    expect(last).toBeCloseTo(3500, 3);
    // The same moment is the same place, whatever was asked before.
    expect(runnerAt(legs, t.acts, 1.2, 500)).toEqual(runnerAt(legs, t.acts, 1.2, 500));
  });

  it('leaves the ground only for a favorite that hops, and always lands', () => {
    expect(hopAt(rolls, 250, 900)).toBe(0);
    let high = 0;
    for (let s = 0; s <= 1500; s += 10) high = Math.max(high, hopAt(hops, s, 1500 - s));
    expect(high).toBeGreaterThan(0.5);
    expect(hopAt(hops, 0, 1500)).toBeCloseTo(0, 5);
    expect(hopAt(hops, 1500, 0)).toBeCloseTo(0, 5);
  });

  it('makes whole hops, and can keep its feet on the ground for most of each one', () => {
    for (const way of [80, 700, 1500, 5210]) {
      expect(Number.isInteger(hopsIn(hops, way))).toBe(true);
      expect(hopsIn(hops, way)).toBeGreaterThan(0);
    }
    // Up all the way, and up only in the middle third, as over a hurdle.
    expect(leapAt(0.5)).toBe(1);
    expect(leapAt(0.2)).toBeGreaterThan(0);
    expect(leapAt(0.2, 1 / 3)).toBe(0);
    expect(leapAt(0.5, 1 / 3)).toBe(1);
    expect(leapAt(0.8, 1 / 3)).toBe(0);
  });

  it('is on the ground wherever something may stand for it to come down on', () => {
    for (const way of [200, 700, 1500, 5210]) {
      const each = way / hopsIn(hops, way);
      const steps = landingsIn(hops, way, true);
      expect(steps).toHaveLength(hopsIn(hops, way) - 1);
      steps.forEach((s, k) => {
        expect(s).toBeCloseTo((k + 1) * each, 6);
      });
      for (const s of landingsIn(hops, way, false)) {
        expect(hopAt(hops, s, way - s)).toBeCloseTo(0, 5);
        expect(s).toBeGreaterThan(0);
        expect(s).toBeLessThan(way);
      }
    }
    expect(landingsIn({ ...rolls, hop: { ...rolls.hop, length: 0 } }, 1500, false)).toEqual([]);
  });

  it('goes across the line from place to place, and comes to rest in the middle of it', () => {
    const places = [-90, 40, 10];
    const way = 5210;
    expect(acrossAt(places, 600, 0, way)).toBe(0);
    expect(acrossAt(places, 600, way, 0)).toBeCloseTo(0, 6);
    landingsIn({ ...hops, hop: { ...hops.hop, length: 600 } }, way, false).forEach((s, k) => {
      if (way - s < 720) return;
      expect(acrossAt(places, 600, s, way - s)).toBeCloseTo(places[k % 3] as number, 6);
    });
    // Smoothly: never a jump from one moment to the next.
    for (let s = 0; s < way; s += 10) {
      const step = acrossAt(places, 600, s + 10, way - s - 10) - acrossAt(places, 600, s, way - s);
      expect(Math.abs(step)).toBeLessThan(6);
    }
  });

  it('tells when the runner is at a place', () => {
    const t = track();
    const { legs } = planLegs(t, 500, 3500);
    for (const leg of legs) {
      const { feel } = t.acts[leg.act] as (typeof t.acts)[number];
      for (const share of [0.1, 0.5, 0.93]) {
        const s = leg.from + (leg.to - leg.from) * share;
        expect(runnerAt(legs, t.acts, whenAt(leg, feel, s), 500).s).toBeCloseTo(s, 0);
      }
    }
  });
});

describe('the last view', () => {
  it('holds everything it is given, as close as it can', () => {
    const points: [number, number][] = [
      [-3000, -2000],
      [4000, -1500],
      [500, 2600],
    ];
    const lean = { deg: 29, far: 0.17, near: 0.5 };
    const pose = fitPoints(points, STAGE, 0.94, 0, lean);
    const lens = lensFor(pose.zoom, STAGE.height, lean);
    const seen = points.map(([x, y]) => toPicture(pose, pose.zoom, lens, x, y));
    const reach = Math.max(
      ...seen.map((p) => Math.max(Math.abs(p.x) / STAGE.width, Math.abs(p.y) / STAGE.height) * 2),
    );
    expect(reach).toBeLessThanOrEqual(0.96);
    expect(reach).toBeGreaterThan(0.9);
  });
});
