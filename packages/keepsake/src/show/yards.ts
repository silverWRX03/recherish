/** Where the lines on a field are: its two ends, its middle, and the yards between them with their numbers. */
import type { ActPlan, Favorite, LinePlan } from '@recherish/themes';

type Marks = NonNullable<Favorite['ground']['marks']>;

/** One of the places that come every so often: where it is, and the how manieth from the middle. */
interface Every {
  x: number;
  n: number;
}

/** One part's field, from `L` to `R`. Where another favorite's ground begins it is cut off. */
export interface FieldEnds {
  L: number;
  R: number;
  /** Where its middle line is; null where the seam cut that off. */
  middle: number | null;
  /** How much further apart than they are in the real one all things lie that come every so often. */
  spread: number;
  /** How much nearer to its own end something lies because there is less field than in the real one: 1 is where it is. */
  gives: number;
  every(gap: number): Every[];
  /** Whether a place is past a goal line, in an end zone. */
  inZone(x: number): boolean;
}

/**
 * A field is as long as the name needs, and has to be right at both its ends all the same. At an end of its own it is
 * measured from what the line ends in, so that a goal stands on its line however large the name is written.
 */
export function fieldOf(
  { field, finish, scale }: Pick<LinePlan, 'field' | 'finish' | 'scale'>,
  act: Pick<ActPlan, 'left' | 'right'>,
  marks: Partial<Pick<Marks, 'end' | 'whole' | 'zone'>> = {},
): FieldEnds {
  const u = scale ** 0.6;
  const { end, whole, zone = 0 } = marks;
  const L = act.left ?? field.minX;
  const R = act.right ?? (end === undefined ? field.maxX : finish.x + end * u);
  const own = { left: act.left === null, right: act.right === null };
  const both = own.left && own.right;
  const spread = whole && both ? (R - L) / (whole * u) : 1;
  let middle = (L + R) / 2;
  if (whole && own.left !== own.right)
    middle = own.left ? L + (whole / 2) * u : R - (whole / 2) * u;
  const inside = (x: number, room = 0) =>
    x >= L + (own.left ? 0 : room) && x <= R - (own.right ? 0 : room);
  return {
    L,
    R,
    middle: inside(middle) ? middle : null,
    spread,
    gives: Math.min(1, spread),
    inZone: (x) =>
      !!whole && zone > 0 && Math.abs(x - middle) > (whole / 2 - zone) * u * spread + 1,
    every(gap) {
      const wide = gap * u * spread;
      // Without a real field to measure by, they go on for as long as there is ground, clear of its ends.
      const most = whole
        ? Math.floor((whole / 2 - zone) / gap + 0.01)
        : Math.min(24, Math.floor(((R - L) / 2 - wide * 0.4) / wide));
      const all = Array.from({ length: Math.max(0, most) * 2 + 1 }, (_, i) => i - most);
      return all
        .map((n) => ({ x: middle + n * wide, n }))
        .filter(({ x }) => !whole || inside(x, wide * 0.1));
    },
  };
}

/** Straight strokes with their corners cut, as a stencil leaves them: one wide and one high, from the top left. */
const DIGITS: Readonly<Record<string, string>> = {
  0: 'M.24,0 L.76,0 L1,.13 L1,.87 L.76,1 L.24,1 L0,.87 L0,.13 Z',
  1: 'M.2,.16 L.5,0 L.5,1 M.2,1 L.8,1',
  2: 'M0,.13 L.24,0 L.76,0 L1,.13 L1,.42 L0,1 L1,1',
  3: 'M0,.13 L.24,0 L.76,0 L1,.13 L1,.37 L.76,.49 L.36,.49 M.76,.49 L1,.61 L1,.87 L.76,1 L.24,1 L0,.87',
  4: 'M.74,1 L.74,0 L0,.68 L1,.68',
  5: 'M1,0 L0,0 L0,.44 L.76,.44 L1,.57 L1,.87 L.76,1 L.24,1 L0,.87',
};

/** One of them, standing on the ground line at 0 and with the yard line going down between its digits. */
export function yardNumber(tens: number, tall: number): string {
  // Six feet high, four wide, and a foot from the line.
  const [wide, off] = [tall * 0.5, tall * 0.25];
  const put = (digit: number, left: number) =>
    (DIGITS[digit] as string).replace(/([\d.]+),([\d.]+)/g, (_, x: string, y: string) =>
      [left + Number(x) * wide, (Number(y) - 1) * tall].map((v) => v.toFixed(1)).join(','),
    );
  return `${put(tens, -off - wide)} ${put(0, off)}`;
}

/**
 * The small arrow beside a number, its point toward the nearer goal: `way` is 1 to the right and -1 to the left. It is a
 * foot and a half wide where it begins and its sides are three feet long; it begins half a foot past the number, whose
 * strokes are so `bold`, and fifteen inches below its top.
 */
export function yardArrow(way: 1 | -1, tall: number, bold = 0): string {
  const inch = tall / 72;
  const from = tall * 0.75 + bold / 2 + 6 * inch;
  const at = (x: number, y: number) => `${(x * way).toFixed(1)},${(y * inch - tall).toFixed(1)}`;
  return `M${at(from, 15)} L${at(from, 33)} L${at(from + Math.sqrt(36 ** 2 - 9 ** 2) * inch, 24)} Z`;
}

/**
 * The lines between so many lanes and beside them, in a ground from `T` to `D`: the lanes are as wide as there is room for,
 * and whoever runs along `y` has one of them to themselves.
 */
export function laneLines(many: number, T: number, D: number, y: number): number[] {
  const wide = (D - T) / (many + 1);
  const first = T + (((((y - T) / wide + 0.5) % 1) + 1) % 1) * wide;
  return Array.from({ length: many + 1 }, (_, i) => first + i * wide);
}

/**
 * Which number the line has that is so many times ten yards from the middle, in a field of so many of them from the
 * middle to a goal: 50 in the middle of a hundred yards, and none at the goal and past it.
 */
export const yardsAt = (n: number, half = 5): number => Math.max(0, half - Math.abs(n));
