/**
 * The line near its two ends, where it can be of other colors: the last metres of a lane rope before the wall are red,
 * so that whoever swims beside it knows how far it is.
 */
import type { LineSpec, Stage } from './stage.ts';

type Strokes = LineSpec['strokes'];

export interface Zone {
  /** From here to there, in points of the line. */
  a: number;
  b: number;
  /** Their dashes are measured from where the whole stretch begins. */
  strokes: Strokes;
  afar?: Strokes;
}

const periodOf = (dash: readonly number[]) => dash.reduce((sum, d) => sum + d, 0);

/**
 * The line from one end to the other, where some of it is of other colors; nothing for one that has none. Only its real
 * ends have any, not where another part of the life goes on.
 *
 * The line can only change at its points, and those lie further from each other than two floats of a rope. So each piece
 * takes as many whole ones as fit, a hair closer together or further apart: none of them is of two colors.
 */
export function zonesOf(stage: Stage, { act, course, from, to, mark }: LineSpec): Zone[] {
  const { line } = stage.fav(act);
  if (mark || !line.ends) return [];
  const { step } = course;
  const w = stage.weight;
  const stops = course.length - stage.gap;
  const point = (s: number) => Math.min(Math.max(Math.round(s / step), from), to);
  const others = line.ends
    .flatMap(({ from: near, to: far, colors, afar }) => {
      // The two ends of a very short line would meet.
      if (far * w > stops / 2) return [];
      const strokes = line.strokes.map((s, n) => ({ ...s, color: colors[n] ?? s.color }));
      const off = line.afar?.map((s, n) => ({ ...s, color: afar?.[n] ?? s.color }));
      const both = { strokes, ...(off && { afar: off }) };
      return [
        { a: point(near * w), b: point(far * w), ...both },
        { a: point(stops - far * w), b: near ? point(stops - near * w) : to, ...both },
      ];
    })
    .filter((z) => z.b > z.a)
    .sort((p, q) => p.a - q.a);
  if (!others.length) return [];

  const all: Zone[] = [];
  const plain = { strokes: line.strokes, ...(line.afar && { afar: line.afar }) };
  for (const z of others) {
    const at = all.at(-1)?.b ?? from;
    if (z.a > at) all.push({ a: at, b: z.a, ...plain });
    all.push({ ...z, a: Math.max(z.a, at) });
  }
  const at = all.at(-1)?.b ?? from;
  if (at < to) all.push({ a: at, b: to, ...plain });

  const pitch = Math.min(...line.strokes.flatMap((s) => (s.dash ? [periodOf(s.dash)] : [])));
  if (!Number.isFinite(pitch)) return all;
  let gone = 0;
  return all.map((z) => {
    const begins = ((z.a - from) * step) / w;
    const long = (Math.min(z.b * step, stops) - z.a * step) / w;
    const many = Math.max(1, Math.round(long / pitch));
    const wider = long / (many * pitch);
    const before = gone * pitch;
    gone += many;
    const strokes = z.strokes.map((s) =>
      s.dash
        ? {
            ...s,
            dash: s.dash.map((d) => d * wider),
            start: begins - (before - s.start) * wider,
          }
        : s,
    );
    return { ...z, strokes };
  });
}

/** How one of those pieces looks from far away, for a line that says so. */
export function afarOf(stage: Stage, { act, course, from, to }: LineSpec): Strokes | undefined {
  const { afar, ends } = stage.fav(act).line;
  const w = stage.weight;
  const middle = (((from + to) / 2) * course.step) / w;
  const back = (course.length - stage.gap) / w - middle;
  const there = ends?.find((e) => [middle, back].some((s) => s > e.from && s < e.to));
  // Its dashes, too, go on as they were.
  const gone = Math.max(0, from * course.step - act.from) / w;
  return afar?.map((s, n) => ({
    ...s,
    color: there?.afar?.[n] ?? s.color,
    start: s.dash ? s.start - gone : s.start,
  }));
}

/** The same stretch in pieces, each in its own colors, for a line that is laid in one go: each is measured by itself. */
export function inZones(stage: Stage, spec: LineSpec): LineSpec[] {
  const zones = zonesOf(stage, spec);
  if (!zones.length) return [spec];
  return zones.map(({ a, b, strokes }) => {
    const gone = ((a - spec.from) * spec.course.step) / stage.weight;
    return {
      ...spec,
      from: a,
      to: b,
      strokes: strokes.map((s) => (s.dash ? { ...s, start: s.start - gone } : s)),
    };
  });
}
