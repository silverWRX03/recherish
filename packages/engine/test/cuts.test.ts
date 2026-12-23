import { createProject, type Project, type Stop } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import {
  closing,
  compile,
  LEAST_HELD_SEC,
  type LineTrack,
  layLine,
  onBeat,
  seekTo,
} from '../src/index.ts';

const BEAT = 0.5;

function sample(holds: number[]): Project {
  const base = createProject({
    projectId: '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b',
    seed: 7,
    subjects: ['Emma'],
    occasion: 'graduation',
    now: '2026-12-20T21:00:00.000Z',
  });
  const assets = holds.map((_, i) => ({
    id: `a${i}`,
    type: 'image' as const,
    path: `media/originals/a${i}.jpg`,
    width: 4000,
    height: 3000,
    dateSource: 'unknown' as const,
  }));
  const stops: Stop[] = [
    { id: 's-all', target: { kind: 'overview' }, holdSec: 3.4, transitionSec: 0, easing: 'gentle' },
    ...holds.map((holdSec, i) => ({
      id: `s${i}`,
      target: { kind: 'node' as const, nodeId: `n${i}` },
      holdSec,
      transitionSec: 1.3,
      easing: 'gentle' as const,
    })),
  ];
  return {
    ...base,
    assets,
    nodes: assets.map((a, i) => ({
      id: `n${i}`,
      kind: 'photo' as const,
      assetId: a.id,
      groupId: 'root',
      transform: { x: i * 700, y: (i % 2) * 300, scale: 1, rotationDeg: i - 1 },
      quarterTurns: 0 as const,
    })),
    camera: { ...base.camera, stops, endingSec: 4.2 },
  };
}

const cuts = new Set(['s1', 's2']);
const made = () => compile(sample([2.4, 3.1, 4.7, 3]), undefined, { cuts, beat: BEAT });

describe('onBeat', () => {
  it('makes a time longer, up to whole beats, and never shorter', () => {
    expect(onBeat(3.1, 0.5)).toBe(3.5);
    expect(onBeat(3.5, 0.5)).toBe(3.5);
    expect(onBeat(3.1, undefined)).toBe(3.1);
  });
});

describe('a story with cuts', () => {
  it('changes only on the beat', () => {
    const t = made();
    for (const s of t.segments) {
      expect(Math.abs(s.start / BEAT - Math.round(s.start / BEAT))).toBeLessThan(1e-6);
    }
    expect(Math.abs(t.duration / BEAT - Math.round(t.duration / BEAT))).toBeLessThan(1e-6);
  });

  it('goes from hold to hold without a flight where it cuts, and flies elsewhere', () => {
    const kinds = made().segments.map((s) => s.kind);
    expect(kinds).toEqual(['hold', 'move', 'hold', 'hold', 'hold', 'move', 'hold', 'ending']);
  });

  it('holds every photo three seconds or more', () => {
    for (const s of made().segments) {
      if (s.kind === 'hold') expect(s.dur).toBeGreaterThanOrEqual(LEAST_HELD_SEC);
    }
  });

  it('has the photo it cuts to there at once, and the one before it back in its place', () => {
    const t = made();
    const at = t.stopTimes[2] as number;
    expect(Object.keys(seekTo(t, at - 1e-4).nodes)).toEqual(['n0']);
    expect(seekTo(t, at).nodes).toEqual({ n1: { lift: 1, flip: 0 } });
  });

  it('jumps at a cut and nowhere else', () => {
    const t = made();
    const cutAt = [2, 3].map((i) => t.stopTimes[i] as number);
    const step = 1 / 240;
    for (let s = 0; s < t.duration - step; s += step) {
      const [a, b] = [seekTo(t, s).camera, seekTo(t, s + step).camera];
      const far = Math.hypot(a.x - b.x, a.y - b.y) * a.zoom;
      const near = Math.abs(Math.log(b.zoom / a.zoom));
      if (cutAt.some((c) => c > s && c <= s + step)) continue;
      expect(far).toBeLessThan(12);
      expect(near).toBeLessThan(0.02);
    }
  });

  it('comes slowly closer while a photo is held, and never past what was framed for it by much', () => {
    for (const cut of [
      { in: true, out: true },
      { in: true, out: false },
      { in: false, out: true },
    ]) {
      let last = 0;
      for (let s = 0; s <= 3; s += 0.05) {
        const k = closing(cut, s, 3);
        expect(k).toBeGreaterThanOrEqual(last);
        expect(k).toBeGreaterThan(0.9);
        expect(k).toBeLessThan(1.03);
        last = k;
      }
    }
  });

  it('still flies to a view the line has to be drawn to', () => {
    const course = layLine([0, 0], [[1000, 0, 2000, 0, 3000, 0]]);
    const feel = { pace: 2000, strike: 0.2, beat: 1, sway: 0, rise: 1.2 };
    const line: LineTrack = {
      course,
      acts: [
        {
          from: 0,
          to: Number.POSITIVE_INFINITY,
          feel: { ...feel, hop: { height: 0, length: 0, fade: 0, air: 1 } },
        },
      ],
      rests: new Map([
        ['s0', 1000],
        ['s1', 1000],
        ['s2', 2500],
      ]),
      follow: 3000,
    };
    const t = compile(sample([3, 3, 3]), undefined, { cuts, beat: BEAT, line });
    const kinds = t.segments.map((s) => s.kind);
    expect(kinds).toEqual(['hold', 'move', 'hold', 'hold', 'move', 'hold', 'ending']);
  });
});

it('a story without them plays as it always did', () => {
  const p = sample([2.4, 3.1]);
  expect(compile(p).segments.map((s) => [s.kind, Math.round(s.dur * 100) / 100])).toEqual([
    ['hold', 3.4],
    ['move', expect.any(Number)],
    ['hold', 2.4],
    ['move', expect.any(Number)],
    ['hold', 3.1],
    ['ending', expect.any(Number)],
  ]);
});
