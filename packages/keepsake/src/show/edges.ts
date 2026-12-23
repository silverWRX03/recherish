/** The torn edge of an old print: the paper's own color, a little past its straight edge all round. */
import { rng } from '@recherish/engine';

/** One side's length and the corner's, in the photo's own units. */
const SIDE = 380;
const CORNER = 12;
/** How far the teeth reach, at most. */
const REACH = 3.4;

const made = new Map<string, string>();

/** A picture for `border-image`, cut `CORNER` from each side. Drawn once for each color of paper. */
export function deckled(paper: string): string {
  const had = made.get(paper);
  if (had) return had;
  const r = rng(0xdec, 'deckled');
  const all = SIDE + CORNER * 2;
  const pts: string[] = [];
  /** One side, from its corner on. */
  const side = (at: (along: number, out: number) => [number, number]) => {
    let s = CORNER;
    pts.push(at(4, 1.6).join());
    while (s < all - CORNER - 3) {
      pts.push(
        at(s, r.next() ** 1.4 * REACH)
          .map((v) => v.toFixed(1))
          .join(),
      );
      s += 3.5 + r.next() * 8;
    }
    pts.push(at(all - CORNER, 1.8).join());
  };
  // The straight edge of the paper lies 4 in, and the teeth between it and the outside.
  const far = all - 4;
  side((a, o) => [a, 4 - o]);
  side((a, o) => [far + o, a]);
  side((a, o) => [all - a, far + o]);
  side((a, o) => [4 - o, all - a]);
  const picture = `<svg xmlns="http://www.w3.org/2000/svg" width="${all}" height="${all}"><path d="M${pts.join('L')}Z" fill="${paper}"/></svg>`;
  const image = `url("data:image/svg+xml,${encodeURIComponent(picture)}")`;
  made.set(paper, image);
  return image;
}
