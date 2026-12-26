/**
 * The line as something real that lies on the ground: a tube of brass, a ribbon of satin. How it shines at every slope
 * was worked out once, as a ball of it (`scripts/real/`), and every dot of the line is looked up on that ball. Where
 * it lies, over itself and in its own shadow, is the Party balloon's work (`../foilLine.ts`).
 */
import { clamp } from '@recherish/engine';
import { EACH, type Lay, takes } from '../foil.ts';
import { FoilLine, type Stuff } from '../foilLine.ts';
import { type LineSpec, markDrawn, type WholeLineBuild } from '../stage.ts';
import { farStrokes } from '../strokes.ts';
import { type Coat, hexOf, rgbOf } from './coats.ts';
import { inLight } from './paint.ts';
import { shineOf } from './real.ts';

/** How much wider it is in the last view. */
const FAR_WIDE = 1.36;
/** As a part of what shines: its very edge mirrors the ground, and nobody sees round it. */
const EDGE = 0.94;

export function layingDown(
  { dots, side }: { dots: Uint8ClampedArray; side: number },
  flat: number,
): Lay {
  const half = side / 2;
  return function* (o, on, cell, pause) {
    const { w: W, h: H, q } = on;
    const step = 1 / (q * 1.45);
    const corner = 3.8 * o.girth;
    const ahead = o.girth * 0.03;
    let ds = step;
    let rest = 0;
    for (let s = o.from; s <= o.to; s += ds) {
      if (++rest % 8 === 0 && pause) yield;
      const p = o.at(s);
      const next = o.at(s + ahead);
      const bend = (p.r * (p.dx * next.dy - p.dy * next.dx)) / ahead;
      ds = step / (1 + Math.abs(bend));
      const R = p.r * q;
      if (R < 1) continue;
      const [nx, ny] = [-p.dy, p.dx];
      const [x0, y0] = [(p.x - on.x) * q, (p.y - on.y) * q];
      const m = Math.ceil(R * 1.45);
      const now = s - o.from + 1;
      // A ribbon never lies quite flat: it leans to one side and to the other, and rises and falls along its way.
      const g = s / o.girth + (o.seed ?? 0);
      const leans = flat * (Math.sin(g * 0.62 + 1.9 * Math.sin(g * 0.17)) * 0.42 - bend * 0.16);
      const rises = flat * Math.sin(g * 0.83 + 1.4 * Math.sin(g * 0.23 + 1)) * 0.4;
      for (let way = -1; way <= 1; way += 2) {
        const [ox, oy] = [nx * R * way, ny * R * way];
        for (let j = way < 0 ? 1 : 0; j <= m; j++) {
          const e = j / m;
          const px = (x0 + ox * e) | 0;
          const py = (y0 + oy * e) | 0;
          if (px < 0 || py < 0 || px >= W || py >= H) continue;
          const n = (py * W + px) * EACH;
          if (!takes(cell, n, now, (1 - e) * R + 0.5, corner)) continue;
          let a = way * e * (1 - flat * 0.62) + leans * (1 - e * 0.35);
          let t = rises;
          // The hem: woven thicker, and turned down at the very edge.
          if (flat && e > 0.84) a += way * flat * (e < 0.89 ? -0.34 : e > 0.96 ? 0.5 : 0.2);
          const long = Math.hypot(a, t);
          if (long > EDGE) {
            a *= EDGE / long;
            t *= EDGE / long;
          }
          const col = clamp(((a * nx + t * p.dx + 1) * half) | 0, 0, side - 1);
          const row = clamp(((a * ny + t * p.dy + 1) * half) | 0, 0, side - 1);
          const c = (row * side + col) * 4;
          for (let k = 0; k < 3; k++)
            cell[n + k] = (cell[n + k] as number) + (dots[c + k] as number);
          cell[n + 3] = (cell[n + 3] as number) + 1;
        }
      }
    }
  };
}

/** How it lies there: its end is as wide as all of it, and its shadow is as far from it as it is high. */
export function laid(shine: { dots: Uint8ClampedArray; side: number }, flat: number): Stuff {
  const high = 1 - flat * 0.72;
  const soft = 0.2 + 0.12 * high;
  return {
    lay: layingDown(shine, flat),
    blunt: true,
    sharp: 58,
    paper: {
      x: 0.5 * high,
      y: 0.62 * high,
      soft,
      dots: 12,
      color: `rgba(8,4,4,${flat ? 0.36 : 0.78})`,
    },
    itself: {
      x: 0.34 * high,
      y: 0.42 * high,
      soft: soft * 0.8,
      dots: 24,
      color: 'rgba(12,4,4,.6)',
    },
  };
}

/** How wide, how far toward the light, and in how much of it: something round and polished, and something flat. */
const ROUND = [
  [1, 0, 0.3],
  [0.92, 0.02, 0.58],
  [0.76, 0.03, 0.86],
  [0.5, 0.09, 1.12],
] as const;
const FLAT = [
  [1, 0, 0.72],
  [0.92, 0, 1],
  [0.52, 0.1, 1.16],
] as const;

/** From across the room a name that shines is hard to make out: there it is thicker, and plainer. */
function fromAfar(color: string, width: number, flat: boolean): Coat[] {
  const at = (wide: number, lean: number, paint: string): Coat => ({
    color: paint,
    width: width * wide,
    lean: width * lean,
    offset: 0,
    start: 0,
    ends: 'cut',
    texture: 'smooth',
  });
  return [
    // What is round throws a shadow from there too; a ribbon lies flat, and folded back it would shade itself.
    ...(flat ? [] : [at(1.16, -0.3, '#0a060433'), at(1.04, -0.26, '#0a060459')]),
    ...(flat ? FLAT : ROUND).map(([wide, lean, light]) =>
      at(wide, lean, hexOf(inLight(rgbOf(color), light))),
    ),
    ...(flat ? [] : [at(0.16, 0.17, '#fff8dc'), at(0.07, -0.3, '#ffe6a0b0')]),
  ];
}

/** The whole line, laid in one go. Under whoever draws it, its end is cut straight. */
export const laidLine: WholeLineBuild = (stage, { runs, marks }) => {
  const { step } = stage.track.course;
  const first = runs[0];
  const line = first && stage.fav(first.act).real?.line;
  if (!line || !('shines' in line)) return { draw: () => undefined };
  const lines = new FoilLine(stage.under, {
    course: stage.track.course,
    runs: runs.map((r) => ({ from: r.from * step, to: r.to * step, color: r.color })),
    girth: line.half * stage.weight,
    marks: marks.map((m) => ({ course: m.course, at: m.at })),
    free: null,
    ends: stage.lastArrival(),
    seed: stage.seed,
    stuff: laid(shineOf(line.shines), line.flat),
  });
  const look = fromAfar(line.afar, line.half * 2 * FAR_WIDE, line.flat > 0.5);
  // In satin the shine goes on along the ribbon, and is seen from there too.
  const most = line.flat > 0.5 ? 0.85 : 1;
  // Where one part of the life goes on into the next, the line does too: in one piece, no end shows there.
  const long: LineSpec[] = [];
  for (const run of runs) {
    const before = long[long.length - 1];
    if (before && before.to === run.from) before.to = run.to;
    else long.push({ ...run });
  }
  const far = long.map((run) => farStrokes(stage, run, look, most));
  const farMarks = marks.map((mark) => ({ mark, drawn: farStrokes(stage, mark, look, most) }));
  return {
    draw(frame, i) {
      const { t, size, camera } = frame;
      lines.draw({ t, s: i * step, size, camera });
      const s = frame.runner?.s ?? 0;
      for (const one of far) one.draw(frame, i);
      for (const { mark, drawn } of farMarks) drawn.draw(frame, markDrawn(mark, s) * mark.to);
    },
    dispose: () => lines.dispose(),
  };
};
