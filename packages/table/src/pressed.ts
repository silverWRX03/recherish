/**
 * Pressed flowers, for a quiet look: flat, thin and faded, as they come out of a heavy book after years. Drawn once as a
 * picture each; the same seed is the same flower.
 */
import { rng } from '@recherish/engine';

/** A bunch tied with a ribbon, or a single stem. */
export const PRESSED = ['bunch', 'fern', 'lavender', 'cosmos', 'forget-me-not', 'daisy'] as const;
export type PressedKind = (typeof PRESSED)[number];

/** Each is drawn 1000 high, and so wide. */
export const PRESSED_WIDE: Record<PressedKind, number> = {
  bunch: 800,
  fern: 440,
  lavender: 320,
  cosmos: 440,
  'forget-me-not': 560,
  daisy: 440,
};

type R = ReturnType<typeof rng>;
type Pt = readonly [number, number];

const n = (v: number) => v.toFixed(1);
const at = (x: number, y: number) => `${n(x)} ${n(y)}`;

/** A stem from one place to another, bent to one side, as a curve that can be asked for places on it. */
function curve(from: Pt, to: Pt, bend: number) {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const mid: Pt = [(from[0] + to[0]) / 2 - dy * bend, (from[1] + to[1]) / 2 + dx * bend];
  const point = (k: number): Pt => [
    (1 - k) ** 2 * from[0] + 2 * (1 - k) * k * mid[0] + k * k * to[0],
    (1 - k) ** 2 * from[1] + 2 * (1 - k) * k * mid[1] + k * k * to[1],
  ];
  const turn = (k: number): number => {
    const [a, b] = [point(Math.max(0, k - 0.02)), point(Math.min(1, k + 0.02))];
    return (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  };
  return { point, turn, d: `M${at(...from)}Q${at(...mid)} ${at(...to)}` };
}

/** A stem: flat, a little darker along one side. */
const stem = (d: string, wide: number, color = '#7c7a52') =>
  `<path d="${d}" fill="none" stroke="#4d4a2c" stroke-opacity=".5" stroke-width="${n(wide + 1.6)}" stroke-linecap="round"/>` +
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${n(wide)}" stroke-linecap="round"/>` +
  `<path d="${d}" fill="none" stroke="#c9c39a" stroke-opacity=".55" stroke-width="${n(wide * 0.3)}" stroke-linecap="round"/>`;

/**
 * A petal, or a leaf: from the middle outwards along x, thin enough to see the one under it, with fine veins and an
 * edge that has gone brown.
 */
function petal(r: R, long: number, wide: number, [near, far, edge]: readonly string[], veins = 5) {
  const w = wide / 2;
  const tip = r.range(-0.12, 0.12) * wide;
  const [a, b] = [w * r.range(0.9, 1.12), w * r.range(0.9, 1.12)];
  const notch = long * r.range(0.93, 0.985);
  const shape =
    `M0 0C${at(long * 0.22, -a * 0.95)} ${at(long * 0.66, -a * 1.2)} ${at(long * 0.96, -a * 0.36 + tip)}` +
    `Q${at(notch, tip)} ${at(long * 0.96, b * 0.36 + tip)}` +
    `C${at(long * 0.66, b * 1.2)} ${at(long * 0.22, b * 0.95)} 0 0Z`;
  const lines = Array.from({ length: veins }, (_, i) => {
    const s = (i - (veins - 1) / 2) / (veins / 2);
    return `M${at(long * 0.08, s * w * 0.1)}Q${at(long * 0.5, s * w * 0.98)} ${at(long * r.range(0.78, 0.92), s * w * 0.62 + tip)}`;
  }).join('');
  return (
    `<path d="${shape}" fill="${far}" fill-opacity=".86"/>` +
    `<path d="M0 0C${at(long * 0.2, -a * 0.6)} ${at(long * 0.45, -a * 0.66)} ${at(long * 0.62, tip)}C${at(long * 0.45, b * 0.66)} ${at(long * 0.2, b * 0.6)} 0 0Z" fill="${near}" fill-opacity=".42"/>` +
    `<path d="${lines}" fill="none" stroke="${edge}" stroke-opacity=".34" stroke-width="${n(Math.max(wide * 0.018, 0.7))}"/>` +
    `<path d="${shape}" fill="none" stroke="${edge}" stroke-opacity=".5" stroke-width="${n(Math.max(wide * 0.022, 0.9))}"/>`
  );
}

const placed = (what: string, [x, y]: Pt, turn = 0, scale: number | Pt = 1) =>
  `<g transform="translate(${at(x, y)}) rotate(${n(turn)}) scale(${typeof scale === 'number' ? scale.toFixed(3) : scale.map((s) => s.toFixed(3)).join(' ')})">${what}</g>`;

/** Many small grains, as the heart of a flower is. */
function grains(r: R, wide: number, many: number, colors: readonly string[]) {
  let d = '';
  for (let i = 0; i < many; i++) {
    const [a, q] = [r.next() * Math.PI * 2, Math.sqrt(r.next()) * wide];
    d += `<circle cx="${n(Math.cos(a) * q)}" cy="${n(Math.sin(a) * q)}" r="${n(wide * r.range(0.09, 0.17))}" fill="${colors[r.int(0, colors.length - 1)]}"/>`;
  }
  return d;
}

const ROSE = ['#8d5564', '#c79aa0', '#7a4650'];
const PALE = ['#b9a67c', '#efe5cd', '#93815c'];
const BLUE = ['#66789c', '#93a6c4', '#4f5f80'];
const GREEN = ['#5d6440', '#858b61', '#474a2b'];

/** A flower of the garden, eight broad petals, pressed from the front or a little from the side. */
function cosmos(r: R, wide: number, flat = 1): string {
  const all = Array.from({ length: 8 }, (_, i) => i)
    // Those under the others first.
    .sort((a, b) => (a % 2) - (b % 2))
    .map((i) =>
      placed(
        petal(r, (wide / 2) * r.range(0.88, 1.04), wide * r.range(0.27, 0.33), ROSE, 7),
        [0, 0],
        i * 45 + r.range(-7, 7),
      ),
    )
    .join('');
  const heart = grains(r, wide * 0.085, 46, ['#8a6a2c', '#c39a45', '#5f4720', '#a97f33']);
  return placed(`${all}${heart}`, [0, 0], 0, [1, flat]);
}

function daisy(r: R, wide: number, flat = 1): string {
  const many = 19;
  const all = Array.from({ length: many }, (_, i) =>
    placed(
      petal(r, (wide / 2) * r.range(0.86, 1.05), wide * r.range(0.085, 0.11), PALE, 3),
      [0, 0],
      (i * 360) / many + r.range(-5, 5),
    ),
  ).join('');
  return placed(
    `${all}<circle r="${n(wide * 0.13)}" fill="#a97a26"/>${grains(r, wide * 0.12, 70, ['#8a5f1c', '#d0a13f', '#b98a30', '#6f4b16'])}`,
    [0, 0],
    0,
    [1, flat],
  );
}

/** One of the small blue ones. */
function tiny(r: R, wide: number): string {
  const turn = r.next() * 72;
  const all = Array.from({ length: 5 }, (_, i) =>
    placed(petal(r, wide / 2, wide * 0.42, BLUE, 3), [0, 0], turn + i * 72 + r.range(-6, 6)),
  ).join('');
  return `${all}<circle r="${n(wide * 0.12)}" fill="#e3cf8e"/><circle r="${n(wide * 0.05)}" fill="#7c5f2c"/>`;
}

/** A leaf with a rib down its middle. */
const leaf = (r: R, long: number, wide: number) =>
  `${petal(r, long, wide, GREEN, 5)}<path d="M0 0L${at(long * 0.94, 0)}" stroke="#c4c29a" stroke-opacity=".6" stroke-width="${n(wide * 0.04)}"/>`;

/** One arm of a fern: a row of small round teeth down each side, in one outline, and a rib. */
function arm(r: R, long: number): string {
  const [teeth, wide] = [7, long * 0.15];
  const side = (s: number) =>
    Array.from({ length: teeth }, (_, i) => {
      const k = s > 0 ? teeth - 1 - i : i;
      const [a, b] = [k / teeth, (k + 1) / teeth].map((v) => v * long);
      const high = wide * (1 - k / (teeth + 1.5)) * r.range(0.86, 1.1) * s;
      const [from, to] = (s > 0 ? [b, a] : [a, b]) as [number, number];
      const [c1, c2] =
        s > 0
          ? [to + (from - to) * 0.98, to + (from - to) * 0.5]
          : [from + (to - from) * 0.5, from + (to - from) * 1.14];
      return `C${at(c1, high * 1.15)} ${at(c2, high * 1.15)} ${at(to, k || s < 0 ? high * 0.22 : 0)}`;
    }).join('');
  const shape = `M0 0${side(-1)}L${at(long * 1.03, 0)}${side(1)}Z`;
  const [near, far, edge] = GREEN as [string, string, string];
  const veins = Array.from({ length: teeth }, (_, i) => {
    const [x, high] = [((i + 0.1) / teeth) * long, wide * 0.72 * (1 - i / (teeth + 1.5))];
    return `M${at(x, 0)}L${at(x + long * 0.075, -high)}M${at(x, 0)}L${at(x + long * 0.075, high)}`;
  }).join('');
  return (
    `<path d="${shape}" fill="${far}" fill-opacity=".9" stroke="${edge}" stroke-opacity=".5" stroke-width="1.1"/>` +
    `<path d="${veins}" stroke="${near}" stroke-opacity=".5" stroke-width=".9"/>` +
    `<path d="M0 0L${at(long, 0)}" stroke="${near}" stroke-width="${n(Math.max(long * 0.018, 1))}"/>`
  );
}

function fern(r: R, from: Pt, to: Pt, bend: number, wide: number): string {
  const c = curve(from, to, bend);
  let all = stem(c.d, wide * 0.03, '#6d6a42');
  const many = 23;
  for (let i = 3; i < many; i++) {
    const k = i / many;
    // Shortest at the tip, longest a third of the way up.
    const long = wide * 0.5 * Math.min(1, (1 - k) * 1.5 + 0.06) * Math.min(1, 0.45 + k * 2.4);
    for (const side of [-1, 1]) {
      const a = c.turn(k) + side * (66 - k * 22) + r.range(-3, 3);
      all += placed(arm(r, long), c.point(k), a);
    }
  }
  return all + placed(arm(r, wide * 0.1), c.point(1), c.turn(1));
}

function lavender(r: R, from: Pt, to: Pt, bend: number, wide: number): string {
  const c = curve(from, to, bend);
  let all = stem(c.d, wide * 0.06, '#7d7d5c');
  const buds = ['#5f5580', '#8b80a8', '#4c4468'];
  for (let i = 0; i < 9; i++) {
    const k = 0.6 + i * 0.045;
    for (const side of [-1, 1, -0.45, 0.45]) {
      const long = wide * r.range(0.3, 0.4) * (1 - i * 0.045);
      all += placed(
        petal(r, long, long * 0.52, buds, 3),
        c.point(k),
        c.turn(k) + side * r.range(38, 56),
      );
    }
  }
  return all + placed(petal(r, wide * 0.3, wide * 0.15, buds, 2), c.point(0.99), c.turn(1));
}

function spray(r: R, from: Pt, to: Pt, bend: number, wide: number, many: number): string {
  const c = curve(from, to, bend);
  let [stems, blooms] = [stem(c.d, wide * 0.022), ''];
  for (const [k, side] of [
    [0.3, -1],
    [0.44, 1],
  ] as const)
    stems += placed(leaf(r, wide * 0.42, wide * 0.12), c.point(k), c.turn(k) + side * 38);
  for (let i = 0; i < many; i++) {
    const k = 0.62 + (i / many) * 0.36;
    const root = c.point(k);
    const a = ((c.turn(k) + (i % 2 ? 1 : -1) * r.range(16, 74)) * Math.PI) / 180;
    const long = wide * r.range(0.16, 0.42) * (1.25 - (k - 0.62) * 1.6);
    const end: Pt = [root[0] + Math.cos(a) * long, root[1] + Math.sin(a) * long];
    stems += stem(curve(root, end, r.range(-0.12, 0.12)).d, wide * 0.012);
    blooms += placed(tiny(r, wide * r.range(0.2, 0.27)), end, 0);
  }
  return stems + blooms + placed(tiny(r, wide * 0.24), c.point(1));
}

/** Satin ribbon, tied in a bow that lies flat, with its two ends cut on a slant. */
function bow(wide: number): string {
  const [w, light, mid, deep] = [wide, '#c4ccd8', '#8f9db2', '#5f6d84'];
  const fold = (d: string, fill: string) =>
    `<path d="${d}" fill="${fill}"/><path d="${d}" fill="none" stroke="${deep}" stroke-opacity=".55" stroke-width="${n(w * 0.008)}"/>`;
  const satin = (id: string, x1: number, y1: number, x2: number, y2: number) =>
    `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}"><stop offset="0" stop-color="${deep}"/><stop offset=".22" stop-color="${mid}"/><stop offset=".46" stop-color="${light}"/><stop offset=".66" stop-color="${mid}"/><stop offset="1" stop-color="${deep}"/></linearGradient>`;
  const p = (x: number, y: number) => at(x * w, y * w);
  const tail = (s: number, long: number) =>
    `M${p(0.01 * s, 0.02)}C${p(0.07 * s, 0.2)} ${p(0.2 * s, 0.3)} ${p(0.16 * s, long * 0.7)}` +
    `C${p(0.14 * s, long * 0.84)} ${p(0.2 * s, long * 0.92)} ${p(0.23 * s, long)}` +
    `L${p(0.285 * s, long * 0.93)}L${p(0.345 * s, long * 0.985)}` +
    `C${p(0.3 * s, long * 0.88)} ${p(0.25 * s, long * 0.8)} ${p(0.275 * s, long * 0.66)}` +
    `C${p(0.31 * s, 0.28)} ${p(0.17 * s, 0.14)} ${p(0.06 * s, -0.01)}Z`;
  const loop = (s: number, up: number) =>
    `M0 0C${p(0.14 * s, -0.17 * up)} ${p(0.42 * s, -0.3 * up)} ${p(0.5 * s, -0.12 * up)}` +
    `C${p(0.55 * s, 0.03)} ${p(0.36 * s, 0.13)} 0 ${n(0.035 * w)}Z`;
  const inner = (s: number, up: number) =>
    `M${p(0.07 * s, -0.03)}C${p(0.2 * s, -0.13 * up)} ${p(0.37 * s, -0.19 * up)} ${p(0.42 * s, -0.09 * up)}` +
    `C${p(0.4 * s, -0.01)} ${p(0.22 * s, 0.02)} ${p(0.07 * s, -0.03)}Z`;
  return (
    `<defs>${satin('t1', -0.3 * w, 0.1 * w, 0, 0.34 * w)}${satin('t2', 0, 0.36 * w, 0.32 * w, 0.12 * w)}` +
    `${satin('l1', -0.3 * w, -0.24 * w, -0.2 * w, 0.12 * w)}${satin('l2', 0.3 * w, -0.24 * w, 0.2 * w, 0.12 * w)}</defs>` +
    fold(tail(-1, 0.62), 'url(#t1)') +
    fold(tail(1, 0.72), 'url(#t2)') +
    fold(loop(-1, 1), 'url(#l1)') +
    fold(loop(1, 0.86), 'url(#l2)') +
    `<path d="${inner(-1, 1)}${inner(1, 0.86)}" fill="${deep}" fill-opacity=".62"/>` +
    fold(
      `M${p(-0.062, -0.05)}Q${p(0, -0.085)} ${p(0.062, -0.05)}Q${p(0.085, 0.01)} ${p(0.055, 0.075)}Q${p(0, 0.095)} ${p(-0.055, 0.075)}Q${p(-0.085, 0.01)} ${p(-0.062, -0.05)}Z`,
      mid,
    ) +
    `<path d="M${p(-0.03, -0.055)}Q${p(-0.006, 0.01)} ${p(-0.026, 0.072)}M${p(0.028, -0.055)}Q${p(0.008, 0.01)} ${p(0.03, 0.07)}" fill="none" stroke="${light}" stroke-opacity=".8" stroke-width="${n(w * 0.018)}"/>`
  );
}

function bunch(r: R): string {
  const tie: Pt = [392, 712];
  const down = (x: number, y: number, wide: number) =>
    stem(curve(tie, [x, y], r.range(-0.05, 0.05)).d, wide);
  return (
    down(330, 962, 6) +
    down(372, 982, 7) +
    down(412, 974, 6) +
    down(452, 960, 6.5) +
    down(486, 936, 5) +
    fern(r, tie, [150, 96], -0.1, 250) +
    fern(r, tie, [622, 130], 0.12, 220) +
    lavender(r, tie, [404, 26], -0.05, 118) +
    lavender(r, tie, [500, 62], 0.08, 108) +
    spray(r, tie, [262, 190], -0.08, 300, 8) +
    spray(r, tie, [628, 330], 0.14, 270, 7) +
    placed(leaf(r, 190, 62), [372, 640], -152) +
    placed(leaf(r, 170, 56), [420, 640], -24) +
    placed(cosmos(r, 236, 0.94), [312, 440], -18) +
    placed(daisy(r, 168, 0.95), [470, 372], 12) +
    placed(cosmos(r, 188, 0.86), [470, 546], 24) +
    placed(daisy(r, 128, 0.9), [244, 588], -20) +
    placed(bow(300), tie, -4)
  );
}

const made = new Map<string, string>();

/** The picture of one, for an `<img>`. */
export function pressed(kind: PressedKind, seed: number): string {
  const key = `${kind}|${seed}`;
  const had = made.get(key);
  if (had) return had;
  const url = `data:image/svg+xml,${encodeURIComponent(pressedSvg(kind, seed))}`;
  made.set(key, url);
  return url;
}

export function pressedSvg(kind: PressedKind, seed: number): string {
  const r = rng(seed, `pressed:${kind}`);
  const wide = PRESSED_WIDE[kind];
  const [foot, bend]: [Pt, number] = [[wide / 2 + r.range(-14, 14), 985], r.range(-0.07, 0.07)];
  const top = (y: number): Pt => [wide / 2 + r.range(-24, 24), y];
  const long = curve(foot, top(210), bend);
  const one = (): string => {
    switch (kind) {
      case 'bunch':
        return bunch(r);
      case 'fern':
        return fern(r, foot, top(26), bend, 400);
      case 'lavender':
        return (
          lavender(r, foot, top(40), bend, 190) +
          lavender(r, [foot[0] + 10, 985], [wide * 0.78, 250], 0.08, 160)
        );
      case 'forget-me-not':
        return spray(r, foot, top(110), bend, 460, 11);
      default:
        return (
          stem(long.d, 8) +
          placed(leaf(r, 190, 56), long.point(0.34), long.turn(0.34) - 34) +
          placed(leaf(r, 160, 48), long.point(0.5), long.turn(0.5) + 36) +
          placed(
            kind === 'cosmos' ? cosmos(r, 380, 0.95) : daisy(r, 350, 0.95),
            long.point(1),
            r.range(-20, 20),
          )
        );
    }
  };
  // Pressed flat, it lies closer to the paper than any photo: a thin shadow, and a stain where its sap went.
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${wide} 1000" width="${wide}" height="1000">` +
    `<defs><filter id="s" x="-10%" y="-10%" width="120%" height="120%"><feColorMatrix type="saturate" values=".74"/><feColorMatrix values="1 0 0 0 .012  0 .985 0 0 .004  0 0 .93 0 0  0 0 0 1 0" result="f"/><feDropShadow in="f" dx="2.5" dy="4" stdDeviation="3" flood-color="#4a3218" flood-opacity=".34"/></filter></defs>` +
    `<g filter="url(#s)" opacity=".93">${one()}</g></svg>`
  );
}
