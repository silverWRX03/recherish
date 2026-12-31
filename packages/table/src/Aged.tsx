/**
 * An old print looks its age: its paper, its edge and what the shop printed on it (`agedOf` says which). All of it is on
 * the white round the photo, and never on the photo.
 */
import { type Aged, rng } from '@recherish/engine';
import './aged.css';

/** What white paper has turned to, and how far it has got. */
const TURNED = {
  cut: ['#ecd9ad', 0.62],
  round: ['#f3e3c6', 0.6],
  plain: ['#f6ead2', 0.42],
} as const;

function mixed(a: string, b: string, k: number): string {
  const at = (c: string, i: number) => Number.parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
  const part = (i: number) => Math.round(at(a, i) + (at(b, i) - at(a, i)) * k);
  return `#${[0, 1, 2].map((i) => part(i).toString(16).padStart(2, '0')).join('')}`;
}

const cuts = new Map<string, string>();

/**
 * The wavy edge prints had until the sixties, cut that way by the shop: small even waves, a little past the straight
 * edge all round. A picture for `border-image`, 12 cut from each side.
 */
function wavy(paper: string): string {
  const had = cuts.get(paper);
  if (had) return had;
  const [side, corner, out, waves] = [264, 12, 3, 46];
  const all = side + corner * 2;
  const r = rng(0x1965, 'wavy');
  const say = (at: readonly [number, number]) => at.map((v) => v.toFixed(1)).join(' ');
  let d = '';
  // A wave from each low place to the next, and no two of them quite the same.
  const along = (at: (s: number, o: number) => [number, number]) => {
    let from = 4;
    d += `${d ? 'L' : 'M'}${say(at(from, 0.2))}`;
    for (let i = 1; i <= waves; i++) {
      const to = i < waves ? 4 + ((all - 8) * (i + r.range(-0.2, 0.2))) / waves : all - 4;
      const high = out * r.range(0.8, 1.3);
      d += `Q${say(at((from + to) / 2 + r.range(-0.5, 0.5), high))} ${say(at(to, r.range(0, 0.4)))}`;
      from = to;
    }
  };
  const far = all - 4;
  along((s, o) => [s, 4 - o]);
  along((s, o) => [far + o, s]);
  along((s, o) => [all - s, far + o]);
  along((s, o) => [4 - o, all - s]);
  const edge = 'stroke="#5a4020" stroke-opacity=".34" stroke-width=".7"';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${all}" height="${all}"><path d="${d}Z" fill="${paper}" ${edge}/></svg>`;
  const image = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  cuts.set(paper, image);
  return image;
}

/** What its paper needs to know, for a print on paper of this color: from `afar` only what it has turned to. */
export function agedStyle(aged: Aged, paper = '#f9f4ea', afar = false): Record<string, string> {
  const [to, k] = TURNED[aged.paper];
  const old = mixed(paper, to, aged.paper === 'plain' ? k * Math.min(1, aged.curl * 2) : k);
  if (afar) return { '--old': old };
  return {
    '--old': old,
    '--curl': String(aged.curl),
    ...(aged.paper === 'cut' ? { '--wavy': wavy(old) } : {}),
  };
}

/** The seven strokes a figure is written with, each from where to where, in a box 4 by 6. */
const STROKES: Record<string, readonly [number, number, number, number]> = {
  a: [0.5, 0, 3.5, 0],
  b: [4, 0.5, 4, 2.5],
  c: [4, 3.5, 4, 5.5],
  d: [0.5, 6, 3.5, 6],
  e: [0, 3.5, 0, 5.5],
  f: [0, 0.5, 0, 2.5],
  g: [0.5, 3, 3.5, 3],
};
const FIGURES = 'abcdef bc abged abgcd fgbc afgcd afgedc abc abcdefg abcdfg'.split(' ');

/** Figures as a camera wrote them with light, and how wide they are together. */
function inLight(words: string): { d: string; wide: number } {
  let [d, x] = ['', 0];
  for (const c of words) {
    if (c === ' ') x += 3;
    else if (c === "'") {
      d += `M${x} 0V1.6`;
      x += 1.8;
    } else {
      for (const stroke of FIGURES[Number(c)] ?? '') {
        const [x1, y1, x2, y2] = STROKES[stroke] as (typeof STROKES)[string];
        d += `M${(x + x1).toFixed(1)} ${y1}L${(x + x2).toFixed(1)} ${y2}`;
      }
      x += 5.8;
    }
  }
  return { d, wide: x - 1.8 };
}

/** The date on the edge of a print: printed there by the shop, or in the glowing figures of a camera. */
export function Stamp({ stamp }: { stamp: NonNullable<Aged['stamp']> }) {
  if (stamp.kind === 'print') return <span className="print-stamp">{stamp.words}</span>;
  const { d, wide } = inLight(stamp.words);
  return (
    <svg
      className="print-stamp print-stamp--glow"
      viewBox={`-1 -1 ${wide + 2} 8`}
      style={{ aspectRatio: (wide + 2) / 8 }}
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}
