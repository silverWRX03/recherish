/**
 * The line as a soft pencil draws it. The paper has a tooth: graphite stays on its hills, and only where the hand presses
 * does it get down between them. It presses as it goes down the page, and hardly at all on the way up. Pressed hard,
 * graphite is smooth and shines a little. Where the line lies, and over itself, is the Party balloon's work
 * (`../foilLine.ts`).
 */
import { clamp, lerp, smoothstep } from '@recherish/engine';
import { EACH, type Lay, takes } from '../foil.ts';
import { FoilLine, type Stuff } from '../foilLine.ts';
import type { WholeLineBuild } from '../stage.ts';
import { rgbOf } from './coats.ts';
import { inLight, type Rgb } from './paint.ts';
import { between, fallsOf, weave } from './pixels.ts';

/** How hard the hand presses where the line goes this way, 0 to 1: down is 1 on the screen. */
export const pressing = (down: number): number => 0.3 + 0.7 * smoothstep(-0.55, 0.75, down);

/** Room at both sides for the ragged edge. */
const ROOM = 1.06;
const NONE = { x: 0, y: 0, soft: 0, dots: 1, color: '' };

function drawing(color: Rgb, press: (s: number) => number, ends: number): Lay {
  const tooth = weave('tooth', 52, 3);
  const hairs = weave('hairs', 64, 2);
  const rag = weave('rag', 24, 4);
  const sways = weave('laid', 8, 3);
  const [thin, deep, shine] = [inLight(color, 1.5), inLight(color, 0.62), inLight(color, 2.7)];
  return (o, on, cell) => {
    const { w: W, h: H, q } = on;
    const corner = 3.8 * o.girth;
    const dots = o.girth * q;
    const mark = o.place !== undefined;
    // Where each column and each row of the picture falls in the paper's tooth.
    const toothX = fallsOf(W, (x) => ((x + on.x * q) / dots) * 26);
    const toothY = fallsOf(H, (y) => ((y + on.y * q) / dots) * 26);
    return ({ s, p, R, now }, seen) => {
      if (!seen) return;
      const m = Math.ceil(R * 1.45);
      const g = s / o.girth + (o.seed ?? 0) * 7.3;
      // No hand is ever quite even.
      const hard = clamp(
        (mark ? 0.72 : press(s)) + sways.at(g * 2.1, 77) * 0.14 + sways.at(g * 9, 11) * 0.05,
        0,
        1.08,
      );
      const smooth = smoothstep(0.55, 1, hard) * 0.5;
      // It is taken up little by little at the end.
      const left = (mark ? o.to - s : ends - s) / o.girth;
      const wide = (0.66 + 0.34 * hard) * (0.45 + 0.55 * smoothstep(0, 1.6, left));
      const [wx, wy] = [-p.dy * R, p.dx * R];
      const [x0, y0] = [(p.x - on.x) * q, (p.y - on.y) * q];
      const [onLeft, onRight] = [rag.at(g * 5.5, 20) * 0.05, rag.at(g * 5.5, 90) * 0.05];
      const hairX = Math.floor(g * 0.9);
      const [hairDot, hairShare] = [hairX & 255, g * 0.9 - hairX];
      for (let j = 0; j <= m * 2; j++) {
        const px = (x0 + (wx * (j - m)) / m) | 0;
        const py = (y0 + (wy * (j - m)) / m) | 0;
        if (px < 0 || py < 0 || px >= W || py >= H) continue;
        const n = (py * W + px) * EACH;
        // Four fall on every dot, so that none is left out. Two of them say what it is like.
        const was = cell[n + 4] as number;
        if (was > 0 && now - was <= corner && (cell[n + 3] as number) > 1) {
          cell[n + 4] = now;
          continue;
        }
        const e = ((j - m) / m) * ROOM;
        const out = Math.abs(e) / wide + (e < 0 ? onLeft : onRight);
        if (out > 1.05) continue;
        const grain = between(
          tooth.v,
          toothX.dot[px] as number,
          toothX.share[px] as number,
          toothY.dot[py] as number,
          toothY.share[py] as number,
        );
        const hairY = e * 40 + 128;
        const hairRow = Math.floor(hairY);
        const hair = between(hairs.v, hairDot, hairShare, hairRow & 255, hairY - hairRow);
        // The lead is round: it lies on the paper in its middle, and hardly at its edges.
        const lies =
          hard * (1 - 0.5 * out * out * out) -
          (out > 0.72 ? 0.75 * smoothstep(0.72, 1.05, out) : 0);
        const cover = clamp(0.34 + lies * 0.95 + hair * 0.3 + grain * (1.05 - hard * 0.62), 0, 1);
        if (!takes(cell, n, now, cover, corner)) continue;
        const much = clamp(lies * 0.95 + hair * 0.2 + grain * 0.12, 0, 1);
        // Smooth graphite is a mirror, though a poor one: a soft light along the middle, in streaks.
        const glint =
          smooth > 0
            ? Math.exp(-(((e + 0.14) / 0.3) ** 2)) *
              smooth *
              clamp(0.5 + hair * 0.9 + grain * 0.35, 0, 1)
            : 0;
        for (let i = 0; i < 3; i++) {
          const c = lerp(thin[i] as number, deep[i] as number, much);
          cell[n + i] = (cell[n + i] as number) + lerp(c, shine[i] as number, glint);
        }
        cell[n + 3] = (cell[n + 3] as number) + 1;
      }
    };
  };
}

export const graphiteLine: WholeLineBuild = (stage, { runs, marks }) => {
  const { course } = stage.track;
  const { step } = course;
  const [first, last] = [runs[0], runs[runs.length - 1]];
  if (!first || !last) return { draw: () => undefined };
  const solid = first.strokes.findLast((s) => s.color.length <= 7) ?? first.strokes[0];
  if (!solid) return { draw: () => undefined };
  const smudge = first.strokes.find((s) => s.color.length > 7);
  const girth = (solid.width / 2) * stage.weight;
  const [from, to] = [first.from * step, last.to * step];
  // The hand knows a little before what comes next: it never presses all at once.
  const each = girth / 2;
  const down = Float32Array.from({ length: Math.ceil((to - from) / each) + 2 }, (_, i) => {
    let sum = 0;
    for (let d = -5; d <= 5; d++) sum += course.heading(from + (i + d) * each).y;
    return pressing(sum / 11);
  });
  const press = (s: number) => {
    const f = clamp((s - from) / each, 0, down.length - 1.001);
    const i = Math.floor(f);
    return lerp(down[i] as number, down[i + 1] as number, f - i);
  };
  const stuff: Stuff = {
    lay: drawing(rgbOf(solid.color), press, to),
    blunt: { start: first.act.from > 1, end: false },
    sharp: 60,
    paper: smudge ? { x: 0, y: 0, soft: 0.34, dots: 11, color: smudge.color } : NONE,
    itself: NONE,
  };
  const line = new FoilLine(stage.under, {
    rests: stage.rests,
    course,
    runs: runs.map((r) => ({ from: r.from * step, to: r.to * step, color: r.color })),
    girth: girth * ROOM,
    marks: marks.map((m) => ({ course: m.course, at: m.at })),
    free: null,
    ends: stage.lastArrival(),
    seed: stage.seed,
    stuff,
  });
  return {
    draw: ({ t, size, camera }, i) => line.draw({ t, s: i * step, size, camera }),
    dispose: () => line.dispose(),
  };
};
