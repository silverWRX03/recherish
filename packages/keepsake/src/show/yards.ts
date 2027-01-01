/** The numbers on a football field: 50 in its middle and ten less for every ten yards from there, toward both goals. */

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

/** Which one each line gets, of an odd number of lines ten yards apart; past the 10 there are none. */
export const yardsAt = (lines: number): number[] =>
  Array.from({ length: lines }, (_, i) => Math.max(0, 5 - Math.abs(i - (lines - 1) / 2)));
