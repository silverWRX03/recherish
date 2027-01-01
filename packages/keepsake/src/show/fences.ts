/** Where a field with people round it ends, and what runs out to its fence: foul lines, and the bare strip before it. */
import type { ActPlan, Favorite, LinePlan } from '@recherish/themes';
import type { Dot } from './made/stroke.ts';
import { middleOf } from './stage.ts';

type Marks = NonNullable<Favorite['ground']['marks']>;
type Mark = Marks['shapes'][number];
type Part = Pick<ActPlan, 'left' | 'right'>;

/** The front row is right behind that. Where a field begins there is room for a goal and its net, however large it is. */
export function edgesOf({ field, scale }: Pick<LinePlan, 'field' | 'scale'>, act: Part) {
  return {
    L: act.left ?? field.minX - 300 * Math.max(1, scale ** 0.6),
    R: act.right ?? field.maxX + 460,
    T: field.minY - 260,
    D: field.maxY + 260,
  };
}

/** A foul line: from the plate to the fence, where its pole stands. */
export interface FoulLine {
  from: Dot;
  to: Dot;
}

/** The foul lines of a part, as its sheet begins them: each goes straight on until it meets the fence. */
export function foulLines(plan: LinePlan, act: Part, marks: Marks): FoulLine[] {
  const d = marks.shapes.find((s) => s.toFence)?.d;
  if (!d || act.left !== null) return [];
  const { T, D } = edgesOf(plan, act);
  const u = plan.scale ** 0.6;
  const [x0, y0] = [plan.field.minX, middleOf(plan, act)];
  return d.split(/(?=M)/).flatMap((piece) => {
    const [a, b] = [...piece.matchAll(/(-?[\d.]+)[\s,]+(-?[\d.]+)/g)].map(
      (m): Dot => [x0 + Number(m[1]) * u, y0 + Number(m[2]) * u],
    );
    if (!a || !b) return [];
    const y = b[1] < a[1] ? T : D;
    return [{ from: a, to: [a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]), y] }];
  });
}

/**
 * The bare strip along a fence, which tells whoever looks up at the ball that they are close to it. It lies in fair ground:
 * from one foul line round to the other, or from seam to seam.
 */
export function trackOf(
  plan: LinePlan,
  act: Part,
  marks: Marks,
): { shape: Mark; d: string } | null {
  const shape = marks.shapes.find((s) => s.at === 'fence');
  if (!shape) return null;
  const { L, R, T, D } = edgesOf(plan, act);
  const deep = (shape.deep ?? 300) * plan.scale ** 0.6;
  const [t, b] = [T + deep, D - deep];
  const fouls = foulLines(plan, act, marks);
  /** Where it begins along one side: at the fence, and at its inner edge. */
  const start = (y: number, inner: number): [number, number] => {
    const line = fouls.find((f) => f.to[1] === y);
    if (!line) return [L, L];
    const { from, to } = line;
    return [to[0], to[0] + ((from[0] - to[0]) * (inner - y)) / (from[1] - y)];
  };
  const [[top, topIn], [low, lowIn]] = [start(T, t), start(D, b)];
  if (act.right !== null)
    return {
      shape,
      d: `M${top},${T} L${R},${T} L${R},${t} L${topIn},${t} Z M${low},${D} L${R},${D} L${R},${b} L${lowIn},${b} Z`,
    };
  // Its inner edge goes round the corners of the outfield in a bow.
  const [x, bow] = [R - deep, deep * 2.4];
  const inner = `L${lowIn},${b} L${x - bow},${b} Q${x},${b} ${x},${b - bow} L${x},${t + bow} Q${x},${t} ${x - bow},${t} L${topIn},${t}`;
  return { shape, d: `M${top},${T} L${R},${T} L${R},${D} L${low},${D} ${inner} Z` };
}
