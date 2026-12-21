import { createProject, type Project } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import {
  compose,
  cubicBezier,
  EASINGS,
  fitPose,
  flyPath,
  fromPicture,
  lensFor,
  MAX_PATH_SPEED,
  MAX_TILT_DEG,
  PRINT_LONG_EDGE,
  placements,
  rng,
  STAGE,
  toPicture,
} from '../src/index.ts';
import { compile, seekTo } from '../src/timeline.ts';

function sample(): Project {
  const base = createProject({
    projectId: '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b',
    seed: 7,
    subjects: ['Emma'],
    occasion: 'graduation',
    now: '2026-12-20T21:00:00.000Z',
  });
  const assets = Array.from({ length: 6 }, (_, i) => ({
    id: `a${i}`,
    type: 'image' as const,
    path: `media/originals/a${i}.jpg`,
    width: i % 2 ? 3000 : 4000,
    height: i % 2 ? 4000 : 3000,
    dateSource: 'unknown' as const,
  }));
  return {
    ...base,
    assets,
    groups: [
      ...base.groups,
      { id: 'g1', parentId: 'root', transform: { x: 2000, y: 300, scale: 1, rotationDeg: 0 } },
    ],
    chapters: [{ id: 'c0', groupId: 'g1', order: 0, title: 'School days', mood: 'building' }],
    nodes: assets.map((a, i) => ({
      id: `n${i}`,
      kind: 'photo' as const,
      assetId: a.id,
      groupId: i < 3 ? 'root' : 'g1',
      ...(i >= 3 ? { chapterId: 'c0' } : {}),
      transform: { x: i * 420, y: (i % 2) * 260, scale: 1, rotationDeg: i - 2.5 },
      quarterTurns: 0 as const,
      ...(i === 4 ? { back: { note: 'You wore that hat for a year.', inStory: true } } : {}),
    })),
    camera: {
      stops: [
        { id: 's0', target: { kind: 'overview' }, holdSec: 3, transitionSec: 0, easing: 'gentle' },
        {
          id: 's1',
          target: { kind: 'node', nodeId: 'n1' },
          holdSec: 3,
          transitionSec: 2,
          easing: 'gentle',
        },
        {
          id: 's2',
          target: { kind: 'group', groupId: 'g1' },
          holdSec: 3,
          transitionSec: 2.5,
          easing: 'drift',
        },
        {
          id: 's3',
          target: { kind: 'node', nodeId: 'n4' },
          holdSec: 8,
          transitionSec: 1.5,
          easing: 'gentle',
        },
      ],
      ending: 'open_horizon',
      endingSec: 10,
    },
  };
}

describe('seekTo is pure', () => {
  const tl = compile(sample());

  it('gives the same frame for the same t, every time', () => {
    const r = rng(1234, 'times');
    for (let i = 0; i < 500; i++) {
      const t = r.range(-5, tl.duration + 5);
      expect(seekTo(tl, t)).toStrictEqual(seekTo(tl, t));
    }
  });

  it('gives the same frames from a freshly compiled timeline', () => {
    const again = compile(sample());
    for (let t = 0; t <= tl.duration; t += 0.37) {
      expect(seekTo(again, t)).toStrictEqual(seekTo(tl, t));
    }
  });

  it('does not depend on the order frames are asked for', () => {
    const forward = Array.from({ length: 200 }, (_, i) => seekTo(tl, (i / 199) * tl.duration));
    const backward = Array.from({ length: 200 }, (_, i) =>
      seekTo(tl, ((199 - i) / 199) * tl.duration),
    ).reverse();
    expect(backward).toStrictEqual(forward);
  });

  it('clamps outside the story and survives NaN', () => {
    expect(seekTo(tl, -10)).toStrictEqual(seekTo(tl, 0));
    expect(seekTo(tl, tl.duration + 99).ended).toBe(true);
    expect(seekTo(tl, Number.NaN).t).toBe(0);
  });
});

describe('the camera moves smoothly', () => {
  const tl = compile(sample());

  it('never jumps between neighbouring frames at 30 fps', () => {
    let prev = seekTo(tl, 0).camera;
    for (let f = 1; f <= Math.ceil(tl.duration * 30); f++) {
      const cam = seekTo(tl, f / 30).camera;
      const viewW = STAGE.width / Math.min(prev.zoom, cam.zoom);
      const jump = Math.hypot(cam.x - prev.x, cam.y - prev.y) / viewW;
      expect(jump, `jump at frame ${f}`).toBeLessThan(0.12);
      expect(Math.abs(Math.log(cam.zoom / prev.zoom)), `zoom jump at frame ${f}`).toBeLessThan(
        0.12,
      );
      prev = cam;
    }
  });

  it('respects the sideways speed cap (T7)', () => {
    const p = placements(sample());
    const a = p.get('n0');
    const b = p.get('n5');
    if (!a || !b) throw new Error('missing');
    const path = flyPath(
      { x: a.x, y: a.y, zoom: 3, rotationDeg: 0 },
      { x: b.x + 9000, y: b.y, zoom: 3, rotationDeg: 0 },
      STAGE,
    );
    expect(path.length / MAX_PATH_SPEED).toBeGreaterThan(1);
  });

  it('lands exactly on each stop', () => {
    const from = { x: 0, y: 0, zoom: 1, rotationDeg: 0 };
    const to = { x: 3000, y: -500, zoom: 4, rotationDeg: 10 };
    const path = flyPath(from, to, STAGE);
    const near = path.at(1 - 1e-9);
    expect(near.x).toBeCloseTo(to.x, 3);
    expect(near.y).toBeCloseTo(to.y, 3);
    expect(near.zoom).toBeCloseTo(to.zoom, 6);
  });

  it('rises to travel and lands on the next view', () => {
    const from = { x: 0, y: 0, zoom: 2, rotationDeg: 0 };
    const to = { x: 4000, y: 0, zoom: 2, rotationDeg: 0 };
    const mid = flyPath(from, to, STAGE).at(0.5);
    expect(mid.zoom).toBeLessThan(2);
    expect(mid.x).toBeCloseTo(2000, 6);
  });
});

describe('the camera never parks', () => {
  const tl = compile(sample());

  it('rests on each view only for an instant, drifting in and out of it', () => {
    for (let i = 1; i < tl.stopTimes.length; i++) {
      const start = tl.stopTimes[i] as number;
      const end = i + 1 < tl.stopTimes.length ? (tl.stopTimes[i + 1] as number) : tl.duration;
      const holdEnd = start + (seekToHoldLength(i) ?? 0);
      const mid = (start + holdEnd) / 2;
      const at = (t: number) => seekTo(tl, t).camera;
      const still = at(mid);
      // Moving a quarter of the way into the hold, and a quarter of the way before its end...
      expect(at(start + (holdEnd - start) * 0.2), `drifting in to stop ${i}`).not.toEqual(still);
      expect(at(start + (holdEnd - start) * 0.8), `leaning away from stop ${i}`).not.toEqual(still);
      // ...and never moving fast while holding (a gentle drift, not a pan).
      const a = at(start + (holdEnd - start) * 0.25);
      const b = at(start + (holdEnd - start) * 0.25 + 1 / 30);
      expect(Math.abs(Math.log(b.zoom / a.zoom))).toBeLessThan(0.01);
      expect(end).toBeGreaterThan(start);
    }
  });

  function seekToHoldLength(i: number): number | undefined {
    return sample().camera.stops[i]?.holdSec;
  }
});

describe('the lens', () => {
  const view = { width: 1920, height: 1080 };
  const pose = { x: 1200, y: -400, zoom: 0.08, rotationDeg: 7 };

  it('leans back far away and looks straight down at a photo', () => {
    expect(lensFor(0.02, view.height).tiltDeg).toBeCloseTo(MAX_TILT_DEG, 6);
    const close = (view.height * 0.7) / PRINT_LONG_EDGE;
    expect(lensFor(close, view.height).tiltDeg).toBe(0);
  });

  it('traces a point of the picture back to the same point of the table', () => {
    const lens = lensFor(pose.zoom, view.height);
    expect(lens.tiltDeg).toBeGreaterThan(10);
    for (const [sx, sy] of [
      [0, 0],
      [-900, -500],
      [900, 500],
      [300, -200],
    ]) {
      const w = fromPicture(pose, pose.zoom, lens, sx as number, sy as number);
      const back = toPicture(pose, pose.zoom, lens, w.x, w.y);
      expect(back.x).toBeCloseTo(sx as number, 6);
      expect(back.y).toBeCloseTo(sy as number, 6);
    }
    // The far side of the table is smaller, the near side larger.
    expect(toPicture(pose, pose.zoom, lens, pose.x, pose.y - 3000).scale).toBeLessThan(1);
    expect(toPicture(pose, pose.zoom, lens, pose.x, pose.y + 3000).scale).toBeGreaterThan(1);
  });

  it('fits a whole table in view, leaning back, with room around it', () => {
    const b = { minX: -20000, minY: -6000, maxX: 20000, maxY: 6000 };
    const fit = fitPose(b, view, 0.86);
    const lens = lensFor(fit.zoom, view.height);
    expect(lens.tiltDeg).toBeGreaterThan(20);
    const corners = [
      [b.minX, b.minY],
      [b.maxX, b.minY],
      [b.minX, b.maxY],
      [b.maxX, b.maxY],
    ].map(([x, y]) => toPicture(fit, fit.zoom, lens, x as number, y as number));
    for (const c of corners) {
      expect(Math.abs(c.x)).toBeLessThanOrEqual(view.width / 2 + 1);
      expect(Math.abs(c.y)).toBeLessThanOrEqual(view.height / 2 + 1);
    }
    const wide = Math.max(...corners.map((c) => c.x)) - Math.min(...corners.map((c) => c.x));
    expect(wide / view.width).toBeGreaterThan(0.8);
  });

  it('leans less in a flatter world, such as a page seen from above', () => {
    expect(lensFor(0.02, view.height, 18).tiltDeg).toBeCloseTo(18, 6);
    expect(lensFor(0.02, view.height, 0).tiltDeg).toBe(0);
    // The same box, fitted for each world: each fit uses its own lean, and both keep it in view.
    const b = { minX: -20000, minY: -6000, maxX: 20000, maxY: 6000 };
    for (const tilt of [0, 18, MAX_TILT_DEG]) {
      const fit = fitPose(b, view, 0.86, 0, tilt);
      const lens = lensFor(fit.zoom, view.height, tilt);
      for (const [x, y] of [
        [b.minX, b.minY],
        [b.maxX, b.maxY],
      ]) {
        const c = toPicture(fit, fit.zoom, lens, x as number, y as number);
        expect(Math.abs(c.x)).toBeLessThanOrEqual(view.width / 2 + 1);
        expect(Math.abs(c.y)).toBeLessThanOrEqual(view.height / 2 + 1);
      }
    }
  });

  it('compiles the same story for a flatter world, still the same every time', () => {
    const project = sample();
    const page = compile(project, STAGE, { maxTiltDeg: 18 });
    const again = compile(project, STAGE, { maxTiltDeg: 18 });
    for (let t = 0; t <= page.duration; t += 0.7) expect(seekTo(again, t)).toEqual(seekTo(page, t));
    expect(page.stopTimes).toEqual(compile(project).stopTimes);
  });
});

describe('prints in the story', () => {
  const project = sample();
  const tl = compile(project);

  it('lifts the print the camera is looking at', () => {
    const arrive = tl.stopTimes[1] as number;
    expect(seekTo(tl, arrive + 1).nodes.n1).toEqual({ lift: 1, flip: 0 });
  });

  it('turns over a print whose note is in the story, then turns it back', () => {
    const arrive = tl.stopTimes[3] as number;
    expect(seekTo(tl, arrive + 0.1).nodes.n4?.flip).toBe(0);
    expect(seekTo(tl, arrive + 4).nodes.n4?.flip).toBe(1);
    expect(seekTo(tl, arrive + 7.95).nodes.n4?.flip).toBeCloseTo(0, 5);
  });

  it('ends in the warm light of the open horizon', () => {
    expect(seekTo(tl, tl.duration).light).toBe(1);
    expect(seekTo(tl, (tl.stopTimes[3] as number) + 1).light).toBe(0);
  });

  it('keeps the light to the open horizon, unless asked for it at every ending', () => {
    const settle = { ...project, camera: { ...project.camera, ending: 'gentle_settle' as const } };
    const plain = compile(settle);
    expect(seekTo(plain, plain.duration).light).toBe(0);
    const evening = compile(settle, undefined, { lightAtEveryEnding: true });
    expect(seekTo(evening, evening.duration).light).toBe(1);
    expect(seekTo(evening, (evening.stopTimes[3] as number) + 1).light).toBe(0);
    // Only the light differs: the camera ends in the same place.
    expect(seekTo(evening, evening.duration).camera).toEqual(seekTo(plain, plain.duration).camera);
  });

  it('knows which chapter it is in', () => {
    expect(seekTo(tl, 0.5).chapter).toBe(-1);
    expect(seekTo(tl, (tl.stopTimes[2] as number) + 1).chapter).toBe(0);
  });
});

describe('helpers', () => {
  it('cubic-bezier matches its end points and is monotonic for the presets', () => {
    for (const pts of Object.values(EASINGS)) {
      const f = cubicBezier(pts);
      expect(f(0)).toBe(0);
      expect(f(1)).toBe(1);
      let last = 0;
      for (let x = 0; x <= 1; x += 0.01) {
        const y = f(x);
        expect(y).toBeGreaterThanOrEqual(last - 1e-9);
        last = y;
      }
    }
  });

  it('composes a rotated, scaled group', () => {
    const t = compose(
      { x: 100, y: 0, scale: 2, rotationDeg: 90 },
      { x: 10, y: 0, scale: 0.5, rotationDeg: 5 },
    );
    expect(t.x).toBeCloseTo(100, 9);
    expect(t.y).toBeCloseTo(20, 9);
    expect(t.scale).toBe(1);
    expect(t.rotationDeg).toBe(95);
  });

  it('seeded randomness repeats exactly', () => {
    const a = rng(99, 'scatter');
    const b = rng(99, 'scatter');
    const c = rng(99, 'other');
    const seqA = Array.from({ length: 5 }, () => a.next());
    expect(Array.from({ length: 5 }, () => b.next())).toEqual(seqA);
    expect(Array.from({ length: 5 }, () => c.next())).not.toEqual(seqA);
  });
});

describe('what a keepsake tells the timeline', () => {
  it('frames the opening around everything, words included', () => {
    const p = sample();
    const plain = seekTo(compile(p), 0).camera;
    const wide = seekTo(
      compile(p, STAGE, { bounds: { minX: -6000, minY: -4000, maxX: 6000, maxY: 4000 } }),
      0,
    ).camera;
    expect(wide.zoom).toBeLessThan(plain.zoom);
  });

  it('knows when each chapter arrives, even at a view it framed itself', () => {
    const p = sample();
    const pose = { x: 2400, y: 400, zoom: 0.5, rotationDeg: 0 };
    const framed: Project = {
      ...p,
      camera: {
        ...p.camera,
        stops: p.camera.stops.map((s) =>
          s.id === 's2' ? { ...s, target: { kind: 'pose' as const, pose } } : s,
        ),
      },
    };
    const before = compile(framed);
    const after = compile(framed, STAGE, { stopChapters: new Map([['s2', 'c0']]) });
    expect(after.chapterTimes).toHaveLength(1);
    expect(after.chapterTimes[0]).toBe(after.stopTimes[2]);
    // Without being told, the camera only reaches the chapter at its next print.
    expect(before.chapterTimes[0]).toBe(before.stopTimes[3]);
    expect(seekTo(after, (after.stopTimes[2] as number) + 0.5).chapter).toBe(0);
  });
});
