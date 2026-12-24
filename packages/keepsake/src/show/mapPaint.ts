/**
 * The road map, painted once from a seed: a made-up stretch of country with a coast, a forest and
 * mountains, and no names on it. It is nobody's real map, so the family's own words are the only ones
 * there. Then the summer it had: rubbed pale along its folds, and bleached a little by the sun.
 */
import { clamp, lerp, type Rng, rng, smoothstep } from '@recherish/engine';
import { COMPASS, RULER } from '@recherish/themes';
import { clear } from './textures.ts';

/** The map is drawn in units of its own, this many from top to bottom, however large it lies. */
export const TALL = 6750;
/** Its white edge, with the letters of the grid. */
export const EDGE = 150;
/** Pixels it is painted with, at most: the last view shows all of it, and has to fit in memory. */
const MOST = 22e6;

const INK = '#2f3a3d';
/** A step finer, and a good third of a right angle round. */
const TURN = [2.05 * Math.cos(0.65), 2.05 * Math.sin(0.65)] as const;
const TAU = Math.PI * 2;
/** Never a font of ours: it may not have come yet when this is painted. */
const LETTERS = 'Arial, sans-serif';

type G = CanvasRenderingContext2D;
type P = readonly [number, number];

/** Painted here and never again: the TV video keeps it as an image (`film/stills.ts`). */
export function canvas(w: number, h: number, paint?: (g: G) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.dataset.still = '';
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  paint?.(c.getContext('2d') as G);
  return c;
}

/** Smooth bumps along a line, about 0.5: a coast, hills, the way a road wanders. */
export function bumps(r: Rng): (x: number, octaves?: number) => number {
  const v = Array.from({ length: 256 }, () => r.next());
  const at = (x: number) => {
    const i = Math.floor(x);
    return lerp(v[i & 255] as number, v[(i + 1) & 255] as number, smoothstep(0, 1, x - i));
  };
  return (x, octaves = 3) => {
    let sum = 0;
    let all = 0;
    for (let k = 0, a = 0.5; k < octaves; k++, a /= 2) {
      sum += at(x * 2 ** k + k * 37) * a;
      all += a;
    }
    return sum / all;
  };
}

/** The same in two directions. It is asked millions of times, so it is written out plainly. */
function rough(r: Rng): (x: number, y: number) => number {
  const v = Float32Array.from({ length: 4096 }, () => r.next());
  return (x, y) => {
    const a = Math.floor(x);
    const b = Math.floor(y);
    const [u, w] = [x - a, y - b];
    const p = u * u * (3 - 2 * u);
    const q = w * w * (3 - 2 * w);
    const i = a & 63;
    const j = (b & 63) << 6;
    const i1 = (a + 1) & 63;
    const j1 = ((b + 1) & 63) << 6;
    const top = (v[i + j] as number) * (1 - p) + (v[i1 + j] as number) * p;
    const low = (v[i + j1] as number) * (1 - p) + (v[i1 + j1] as number) * p;
    return top * (1 - q) + low * q;
  };
}

interface Country {
  /** How wide it is, in its own units. */
  wide: number;
  /** Where the sea ends at a height. */
  shore: (y: number) => number;
  /** Where something is lettered, so that no town and no peak is drawn among the letters. */
  words: readonly Words[];
  r: Rng;
}

/** Its middle, and how far it reaches to each side. */
export interface Words {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Its letters as they stand, line by line: no road and no river runs through them. */
  lines?: readonly Lettered[];
}

/** One line of a name: from letter to letter through the middle of each, and how high it is with its room. */
export interface Lettered {
  through: readonly P[];
  high: number;
}

/**
 * `wide` by `TALL` units of map, in `cols` by `rows` panels. The country keeps its order at any
 * width: the sea on the left, a forest behind the coast, and mountains on the right. `share` of the
 * pixels is enough where only a part of it is seen.
 */
export function paintMap(
  wide: number,
  cols: number,
  rows: number,
  seed: number,
  land: string,
  words: readonly Words[],
  share = 1,
): Painted {
  const q = Math.min(0.55, Math.sqrt((MOST * share) / (wide * TALL)));
  const slow = bumps(rng(seed, 'map:shore'));
  const quick = bumps(rng(seed, 'map:coves'));
  // Made anew for every painting, so that each one has the same things in the same places.
  const country = (): Country => ({
    wide,
    words,
    shore: (y) =>
      1300 +
      (slow(y / 900 + 4, 4) - 0.5) * 1100 +
      (quick(y / 160 + 9, 3) - 0.5) * 190 +
      110 * Math.sin(y / 1500 + (seed % 7)),
    r: rng(seed, 'map:things'),
  });
  const ground = relief(country(), seed, land);
  const paint = (g: G) => {
    g.imageSmoothingQuality = 'high';
    g.drawImage(ground, 0, 0, wide, TALL);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    const c = country();
    paintSea(g, c);
    paintWater(g, c, seed);
    paintRoads(g, c, seed);
    paintGrid(g, c);
    paintWear(g, wide, cols, rows, rng(seed, 'map:worn'));
  };
  let paper: HTMLCanvasElement | undefined;
  return {
    q,
    image: canvas(wide * q, TALL * q, (g) => {
      g.scale(q, q);
      paint(g);
    }),
    closer(at, sharp) {
      const [w, h] = [at.w * sharp, at.h * sharp];
      return canvas(w, h, (g) => {
        g.save();
        g.scale(sharp, sharp);
        g.translate(-at.x, -at.y);
        paint(g);
        g.restore();
        paper ??= grain(rng(seed, 'map:grain'));
        g.fillStyle = g.createPattern(paper, 'repeat') as CanvasPattern;
        g.fillRect(0, 0, w, h);
        // Its edges go over into the rest of the map.
        g.globalCompositeOperation = 'destination-out';
        const soft = Math.min(w, h) * 0.14;
        for (const [x, y] of [
          [soft, 0],
          [-soft, 0],
          [0, soft],
          [0, -soft],
        ] as const) {
          const [x0, y0] = [x < 0 ? w : 0, y < 0 ? h : 0];
          const s = g.createLinearGradient(x0, y0, x0 + x, y0 + y);
          s.addColorStop(0, '#000');
          s.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = s;
          g.fillRect(0, 0, w, h);
        }
      });
    },
  };
}

export interface Painted {
  image: HTMLCanvasElement;
  /** Its pixels to one unit of the map. */
  q: number;
  /** A piece of the same map with more pixels to a unit, soft at its edges, for where it is seen up close. */
  closer(at: { x: number; y: number; w: number; h: number }, sharp: number): HTMLCanvasElement;
}

/** Paper from close by: short fibers, light and dark, on a tile that repeats without a seam. */
function grain(r: Rng): HTMLCanvasElement {
  const n = 420;
  return canvas(n, n, (g) => {
    g.lineWidth = 1;
    for (let i = 0; i < 5200; i++) {
      const [x, y, a] = [r.next() * n, r.next() * n, r.next() * TAU];
      const long = 2 + r.next() ** 2 * 11;
      g.strokeStyle =
        r.next() > 0.5 ? clear('#fffef4', r.next() * 0.2) : clear('#463c28', r.next() * 0.13);
      for (const dx of [0, -n]) {
        for (const dy of [0, -n]) {
          g.beginPath();
          g.moveTo(x + dx, y + dy);
          g.lineTo(x + dx + Math.cos(a) * long, y + dy + Math.sin(a) * long);
          g.stroke();
        }
      }
    }
  });
}

/** The lie of the land, lit from the upper left, as printed maps have it. */
function relief({ wide, shore }: Country, seed: number, land: string): HTMLCanvasElement {
  const cell = Math.max(8, Math.sqrt((wide * TALL) / 1.25e6));
  const w = Math.ceil(wide / cell);
  const h = Math.ceil(TALL / cell);
  const height = rough(rng(seed, 'map:height'));
  const woods = rough(rng(seed, 'map:woods'));
  // Where the hills behind the coast are, and where the mountains begin and are all there is.
  const hills = wide * 0.31;
  const [foot, top] = [wide * 0.55, wide * 0.75];
  const high = new Float32Array(w * h);
  for (let j = 0; j < h; j++) {
    const y = j * cell;
    const sea = shore(y);
    const [near, far] = [hills + 300 * Math.sin(y / 1300), 500 * Math.sin(y / 1700)];
    for (let i = 0; i < w; i++) {
      const x = i * cell;
      if (x < sea - 60) continue;
      const range =
        0.18 +
        0.5 * Math.exp(-(((x - near) / (wide * 0.075)) ** 2)) +
        1.15 * smoothstep(foot, top, x + far);
      // Finer and finer ridges, each lot turned a little, so that no range runs straight across.
      let sum = 0;
      let u = x / 900;
      let v = y / 900;
      for (let o = 0, a = 0.5; o < 6; o++, a *= 0.52) {
        sum += a * (1 - Math.abs(2 * height(u + o * 17, v + o * 9) - 1)) ** 1.6;
        const turned = u * TURN[0] - v * TURN[1];
        v = u * TURN[1] + v * TURN[0];
        u = turned;
      }
      high[j * w + i] = smoothstep(0, 1500, x - sea) * range * sum;
    }
  }
  const n = Number.parseInt(land.slice(1, 7), 16);
  const plain = [n >> 16, (n >> 8) & 255, n & 255] as const;
  const [green, tan, pale] = [
    [202, 215, 173],
    [222, 200, 164],
    [247, 242, 230],
  ] as const;
  return canvas(w, h, (g) => {
    const d = g.createImageData(w, h);
    const steep = 7.5 * (8 / cell);
    for (let j = 0; j < h; j++) {
      const y = j * cell;
      for (let i = 0; i < w; i++) {
        const k = j * w + i;
        const x = i * cell;
        const up = high[k] as number;
        const dx =
          (high[j * w + Math.min(i + 1, w - 1)] as number) -
          (high[j * w + Math.max(i - 1, 0)] as number);
        const dy =
          (high[Math.min(j + 1, h - 1) * w + i] as number) -
          (high[Math.max(j - 1, 0) * w + i] as number);
        const light = clamp(1 - (dx + dy) * steep, 0.5, 1.28);
        const wood =
          smoothstep(
            0.46,
            0.6,
            woods(x / 1100, y / 1100) * 0.6 + woods(x / 370 + 9, y / 370) * 0.4,
          ) *
          (1 - smoothstep(0.62, 0.9, up)) *
          0.9;
        const [t1, t2] = [smoothstep(0.2, 0.62, up), smoothstep(0.78, 1.15, up)];
        for (let c = 0; c < 3; c++) {
          let v = lerp(lerp(plain[c] as number, tan[c] as number, t1), pale[c] as number, t2);
          v = lerp(v, green[c] as number, wood);
          // The shadows of a hill lean to blue.
          d.data[k * 4 + c] =
            light > 1
              ? lerp(v, 255, light - 1)
              : v * lerp(1, light, 0.82) + (c === 2 ? (1 - light) * 26 : 0);
        }
        d.data[k * 4 + 3] = 255;
      }
    }
    g.putImageData(d, 0, 0);
  });
}

/** How softly a road ends beside a name, as a share of how high the letters are. */
const SOFT = 0.09;

/**
 * What this prints breaks off softly round the letters of every name, as map makers do it: the land as it was
 * before is kept there, and laid over it again. So a name stands free, and the way itself is not another one.
 */
function clearOfNames(g: G, words: readonly Words[], print: () => void) {
  const m = g.getTransform();
  const kept = words.flatMap(({ lines = [] }) => {
    if (!lines.length) return [];
    const reach = lines.flatMap(({ through, high }) =>
      through.flatMap(([x, y]) => [
        [m.a * (x - high) + m.e, m.d * (y - high) + m.f],
        [m.a * (x + high) + m.e, m.d * (y + high) + m.f],
      ]),
    ) as [number, number][];
    const x0 = Math.max(0, Math.floor(Math.min(...reach.map(([x]) => x))));
    const y0 = Math.max(0, Math.floor(Math.min(...reach.map(([, y]) => y))));
    const x1 = Math.min(g.canvas.width, Math.ceil(Math.max(...reach.map(([x]) => x))));
    const y1 = Math.min(g.canvas.height, Math.ceil(Math.max(...reach.map(([, y]) => y))));
    if (x1 <= x0 || y1 <= y0) return [];
    const land = canvas(x1 - x0, y1 - y0, (c) => {
      c.setTransform(m.a, 0, 0, m.d, m.e - x0, m.f - y0);
      c.lineCap = c.lineJoin = 'round';
      for (const { through, high } of lines) {
        c.filter = `blur(${(SOFT * high * m.a).toFixed(2)}px)`;
        trace(c, through, high, '#000');
      }
      c.filter = 'none';
      c.resetTransform();
      c.globalCompositeOperation = 'source-in';
      c.drawImage(g.canvas, -x0, -y0);
    });
    return [{ land, x0, y0 }];
  });
  print();
  g.save();
  g.resetTransform();
  for (const { land, x0, y0 } of kept) g.drawImage(land, x0, y0);
  g.restore();
}

/** Whether a small thing drawn there would touch the letters of a name. */
const amongLetters = (words: readonly Words[], p: P) =>
  words.some(({ lines = [] }) =>
    lines.some(({ through, high }) =>
      through.some((a, i) => fromLine(p, a, through[i + 1] ?? a) < high / 2 + 30),
    ),
  );

/** How far a place is from a line between two others. */
function fromLine([x, y]: P, [ax, ay]: P, [bx, by]: P): number {
  const [dx, dy] = [bx - ax, by - ay];
  const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(x - ax - dx * t, y - ay - dy * t);
}

function trace(g: G, pts: readonly P[], width: number, color: string) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  bent(g, pts);
  g.stroke();
}

/** Through the middles between the points, round each point: no corner shows from close by. */
function bent(g: G, pts: readonly P[], dx = 0) {
  const [first, last] = [pts[0], pts[pts.length - 1]];
  if (!first || !last) return;
  g.lineTo(first[0] + dx, first[1]);
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b] = [pts[i] as P, pts[i + 1] as P];
    g.quadraticCurveTo(a[0] + dx, a[1], (a[0] + b[0]) / 2 + dx, (a[1] + b[1]) / 2);
  }
  g.lineTo(last[0] + dx, last[1]);
}

function paintSea(g: G, { shore, r }: Country) {
  const coast: P[] = [];
  for (let y = -60; y <= TALL + 60; y += 16) coast.push([shore(y), y]);
  const fill = (dx: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(-200, -60);
    bent(g, coast, dx);
    g.lineTo(-200, TALL + 60);
    g.fill();
  };
  // Deeper in bands, the way old charts have it.
  fill(0, '#a9cbca');
  for (const dx of [-90, -230, -430, -700]) fill(dx, 'rgba(110,166,172,.3)');
  for (let k = 1; k < 5; k++) {
    trace(
      g,
      coast.map(([x, y]) => [x - k * 34 - k * k * 4, y] as const),
      6,
      `rgba(255,255,250,${0.5 - k * 0.09})`,
    );
  }
  trace(g, coast, 9, '#4f8088');
  g.fillStyle = '#e9e2c6';
  g.lineWidth = 5;
  for (let i = 0; i < 16; i++) {
    const y = 300 + r.next() * (TALL - 600);
    g.beginPath();
    g.ellipse(
      shore(y) - 90 - r.next() * 170,
      y,
      12 + r.next() * 22,
      9 + r.next() * 14,
      r.next() * 3,
      0,
      TAU,
    );
    g.fill();
    g.stroke();
  }
  compass(g, COMPASS.x * TALL, COMPASS.y * TALL, COMPASS.r * TALL);
}

/** A rose for the winds, out at sea. */
function compass(g: G, x: number, y: number, size: number) {
  g.save();
  g.translate(x, y);
  g.globalAlpha = 0.62;
  g.strokeStyle = g.fillStyle = '#3f6f78';
  g.lineWidth = 5;
  for (const k of [0.62, 0.7]) {
    g.beginPath();
    g.arc(0, 0, size * k, 0, TAU);
    g.stroke();
  }
  for (let i = 0; i < 8; i++) {
    const long = i % 2 ? 0.52 : 1;
    const half = i % 2 ? 0.09 : 0.13;
    g.save();
    g.rotate((i * TAU) / 8);
    // Each point is light on one side and dark on the other.
    for (const side of [-1, 1]) {
      g.fillStyle = side < 0 ? '#3f6f78' : '#eef2e4';
      g.beginPath();
      g.moveTo(0, -size * long);
      g.lineTo(side * size * half, -size * half);
      g.lineTo(0, 0);
      g.fill();
    }
    g.beginPath();
    g.moveTo(0, -size * long);
    g.lineTo(size * half, -size * half);
    g.lineTo(0, 0);
    g.lineTo(-size * half, -size * half);
    g.closePath();
    g.lineWidth = 3;
    g.stroke();
    g.restore();
  }
  g.fillStyle = '#3f6f78';
  g.font = `800 ${size * 0.36}px ${LETTERS}`;
  g.textAlign = 'center';
  g.fillText('N', 0, -size * 1.12);
  g.restore();
}

/** Rivers from the high ground to the sea, and lakes. */
function paintWater(g: G, { wide, shore, words, r }: Country, seed: number) {
  const rivers = Array.from({ length: 5 }, (_, i) => {
    const n = bumps(rng(seed, `map:river:${i}`));
    const y0 = ((i + 0.3 + r.next() * 0.4) * TALL) / 5;
    const y1 = clamp(y0 + r.range(-500, 500), 500, TALL - 500);
    const [x0, x1] = [wide * r.range(0.62, 0.92), shore(y1)];
    const at = (t: number): P => {
      const off = Math.sin(Math.PI * t) ** 0.6;
      return [
        lerp(x0, x1, t) + (n(t * 14, 3) - 0.5) * 260 * off,
        lerp(y0, y1, t) + (n(t * 11 + 40, 4) - 0.5) * 900 * off,
      ];
    };
    return at;
  });
  clearOfNames(g, words, () => {
    const steps = Math.round(wide / 18);
    for (const at of rivers) {
      for (let k = 1; k <= steps; k++) {
        trace(g, [at((k - 1) / steps), at(k / steps)], lerp(5, 19, k / steps), '#7fb0b6');
      }
    }
  });
  g.fillStyle = '#8fbdc2';
  g.strokeStyle = '#4f8088';
  g.lineWidth = 6;
  const lakes = Math.max(3, Math.round(wide / 3600));
  for (let i = 0; i < lakes; i++) {
    const n = rough(rng(seed, `map:lake:${i}`));
    const x = wide * (0.34 + (0.56 * (i + r.next() * 0.8)) / lakes);
    const y = r.range(700, TALL - 700);
    const [rx, ry] = [r.range(90, 210), r.range(80, 150)];
    const round = Array.from({ length: 73 }, (_, k): P => {
      const a = (k / 72) * TAU;
      const e = 0.62 + 0.62 * n(9 + 1.5 * Math.cos(a), 9 + 1.5 * Math.sin(a));
      return [x + Math.cos(a) * rx * e, y + Math.sin(a) * ry * e];
    });
    // Half a lake behind a name is a blot on it.
    if (round.some((p) => amongLetters(words, p))) continue;
    g.beginPath();
    for (const p of round) g.lineTo(...p);
    g.fill();
    g.stroke();
  }
}

/** Small roads from town to town, and the main ones with an edge to them. */
function paintRoads(g: G, { wide, shore, words, r }: Country, seed: number) {
  const lettered = ([x, y]: P) =>
    words.some((o) => Math.abs(x - o.x) < o.w + 45 && Math.abs(y - o.y) < o.h + 45);
  const road = (a: P, b: P, name: string): P[] => {
    const n = bumps(rng(seed, `map:road:${name}`));
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const steps = Math.max(12, Math.round(d / 45));
    return Array.from({ length: steps + 1 }, (_, k) => {
      const t = k / steps;
      const off =
        (n(t * Math.max(3, d / 700), 3) - 0.5) *
        Math.min(520, d * 0.45) *
        Math.sin(Math.PI * t) ** 0.7;
      return [
        lerp(a[0], b[0], t) - ((b[1] - a[1]) / d) * off,
        lerp(a[1], b[1], t) + ((b[0] - a[0]) / d) * off,
      ];
    });
  };
  // Towns keep their distance from each other: of a few places, the one furthest from the rest.
  const towns: { at: P; size: number }[] = [];
  const apart = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  for (let i = 0; i < wide / 260; i++) {
    const places = Array.from({ length: 5 }, (): P => {
      const y = r.range(300, TALL - 300);
      const from = shore(y) + 160;
      return [r.range(from, Math.max(wide - 300, from)), y];
    });
    const room = (p: P) => (lettered(p) ? -1 : Math.min(...towns.map((t) => apart(t.at, p)), 1e6));
    towns.push({
      at: places.reduce((a, b) => (room(b) > room(a) ? b : a)),
      size: r.next(),
    });
  }
  // A road goes straight to the next town, and never past one that is nearer to both.
  const small: P[][] = [];
  towns.forEach(({ at: a }, i) => {
    towns.slice(i + 1).forEach(({ at: b }, j) => {
      const d = apart(a, b);
      if (towns.some(({ at: c }) => c !== a && c !== b && apart(a, c) < d && apart(b, c) < d))
        return;
      small.push(road(a, b, `${i}:${i + 1 + j}`));
    });
  });
  // One along the coast, one from left to right above and one below, and some across them.
  const along = (y: number, off: number): P => [shore(y) + off, y];
  const [upper, lower] = [r.range(1900, 2700), r.range(4300, 5000)];
  const ways: [P, P][] = [
    [along(-40, 130), along(2900, 170)],
    [along(2900, 170), along(TALL + 40, 200)],
    [along(1400, 120), [wide * 0.5, upper]],
    [
      [wide * 0.5, upper],
      [wide + 60, upper + 450],
    ],
    [along(5000, 160), [wide * 0.47, lower]],
    [
      [wide * 0.47, lower],
      [wide + 60, lower + 900],
    ],
  ];
  const across = Math.max(2, Math.round(wide / 4500));
  for (let k = 1; k <= across; k++) {
    const x = (wide * (k + 0.25)) / (across + 0.9);
    ways.push([
      [x + r.range(-300, 300), -50],
      [x + r.range(-300, 300), TALL + 50],
    ]);
  }
  const main = ways.map(([a, b], i) => road(a, b, `main:${i}`));
  clearOfNames(g, words, () => {
    for (const p of small) trace(g, p, 7, 'rgba(126,112,96,.75)');
    for (const p of main) trace(g, p, 30, '#8c6a44');
    for (const p of main) trace(g, p, 19, '#f6dc8e');
  });

  for (const { at, size } of towns) {
    if (lettered(at) || amongLetters(words, at)) continue;
    g.fillStyle = '#fbf7e8';
    g.strokeStyle = INK;
    g.lineWidth = 6;
    g.beginPath();
    g.arc(at[0], at[1], size > 0.8 ? 25 : 15, 0, TAU);
    g.fill();
    g.stroke();
    if (size <= 0.8) continue;
    g.fillStyle = INK;
    g.beginPath();
    g.arc(at[0], at[1], 9, 0, TAU);
    g.fill();
  }
  // High points, each with its small triangle.
  g.fillStyle = '#7c5a40';
  for (let i = 0; i < wide / 460; i++) {
    const x = r.range(wide * 0.66, wide - 300);
    const y = r.range(300, TALL - 300);
    if (lettered([x, y]) || amongLetters(words, [x, y])) continue;
    g.beginPath();
    g.moveTo(x, y - 24);
    g.lineTo(x + 21, y + 14);
    g.lineTo(x - 21, y + 14);
    g.fill();
  }
}

/** The grid, the white edge with its letters and numbers, and how far a finger's width is. */
function paintGrid(g: G, { wide }: Country) {
  const faint = 'rgba(70,100,104,.2)';
  const cell = 1000;
  const [nx, ny] = [Math.floor(wide / cell), Math.floor(TALL / cell)];
  for (let i = 1; i <= nx; i++) trace(g, vertical(i * cell), 4, faint);
  for (let j = 1; j <= ny; j++) trace(g, level(j * cell, wide), 4, faint);
  g.strokeStyle = '#f7f1de';
  g.lineWidth = EDGE * 2;
  g.strokeRect(0, 0, wide, TALL);
  g.strokeStyle = INK;
  g.lineWidth = 7;
  g.strokeRect(EDGE, EDGE, wide - EDGE * 2, TALL - EDGE * 2);
  g.lineWidth = 3;
  g.strokeRect(EDGE - 22, EDGE - 22, wide - EDGE * 2 + 44, TALL - EDGE * 2 + 44);
  g.fillStyle = INK;
  g.font = `700 76px ${LETTERS}`;
  g.textAlign = 'center';
  // No I and no O, which look like numbers.
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  for (let i = 0; i < nx; i++) {
    const name = letters[i % letters.length] as string;
    for (const y of [100, TALL - 46]) g.fillText(name, i * cell + 500, y);
  }
  for (let j = 0; j < ny; j++) {
    for (const x of [66, wide - 66]) g.fillText(String(j + 1), x, j * cell + 526);
  }
  g.strokeStyle = INK;
  g.lineWidth = 6;
  g.lineJoin = 'miter';
  for (let k = 0; k < 4; k++) {
    const long = (RULER.w * TALL) / 4;
    const x = wide - RULER.right * TALL + k * long;
    const y = RULER.y * TALL;
    g.fillStyle = k % 2 ? '#f7f1de' : INK;
    g.fillRect(x, y, long, 34);
    g.strokeRect(x, y, long, 34);
  }
}

const vertical = (x: number): P[] => [
  [x, 0],
  [x, TALL],
];
const level = (y: number, wide: number): P[] => [
  [0, y],
  [wide, y],
];

/** Folded and unfolded all summer: pale along the folds, and rubbed through where two of them cross. */
function paintWear(g: G, wide: number, cols: number, rows: number, r: Rng) {
  const [w, h] = [wide / cols, TALL / rows];
  for (let i = 0; i < cols; i++) {
    // Every other panel still leans the other way.
    const s = g.createLinearGradient(i * w, 0, (i + 1) * w, 0);
    const ends = ['rgba(60,54,40,.13)', 'rgba(255,252,236,.2)'];
    if (i % 2) ends.reverse();
    s.addColorStop(0, ends[0] as string);
    s.addColorStop(0.5, 'rgba(128,120,100,0)');
    s.addColorStop(1, ends[1] as string);
    g.fillStyle = s;
    g.fillRect(i * w, 0, w, TALL);
  }
  const rub = (upright: boolean, at: number, length: number) => {
    // The crease itself, a dark hair beside a light one, and more worn here than there.
    for (const [off, thick, color] of [
      [-3, 4, 'rgba(84,74,52,.2)'],
      [2, 6, 'rgba(252,248,234,.62)'],
    ] as const) {
      g.fillStyle = color;
      if (upright) g.fillRect(at + off - thick / 2, 0, thick, length);
      else g.fillRect(0, at + off - thick / 2, length, thick);
    }
    const worn = bumps(r);
    for (let d = 0; d < length; d += 5) {
      const much = smoothstep(0.34, 0.7, worn(d / 260, 3));
      if (r.next() > 0.25 + much * 0.7) continue;
      const off = (r.next() + r.next() - 1) * (4 + much * 11);
      const long = 4 + r.next() ** 2 * (12 + much * 26);
      const thin = 1.2 + r.next() * (1.6 + much * 2.6);
      g.fillStyle = clear('#fcf8ea', 0.35 + r.next() * 0.55);
      g.beginPath();
      g.ellipse(
        upright ? at + off : d,
        upright ? d : at + off,
        upright ? thin : long,
        upright ? long : thin,
        r.range(-0.12, 0.12),
        0,
        TAU,
      );
      g.fill();
    }
  };
  for (let i = 1; i < cols; i++) rub(true, i * w, TALL);
  for (let j = 1; j < rows; j++) rub(false, j * h, wide);
  for (let i = 1; i < cols; i++) {
    for (let j = 1; j < rows; j++) {
      for (let k = 0; k < 90; k++) {
        const d = r.next() ** 1.7 * 78;
        const a = r.next() * TAU;
        g.fillStyle = clear('#fdf9ec', 0.85 - d / 120);
        g.beginPath();
        g.ellipse(
          i * w + Math.cos(a) * d,
          j * h + Math.sin(a) * d,
          2 + r.next() ** 2 * 13,
          1.5 + r.next() ** 2 * 8,
          r.next() * 3,
          0,
          TAU,
        );
        g.fill();
      }
    }
  }
  // A summer of thumbs and sun.
  g.save();
  g.globalAlpha = 0.5;
  for (const [x, y, size, color, strength] of [
    [wide * 0.25, 700, 2400, '#fff4ce', 0.4],
    [wide * 0.9, 6200, 2600, '#967846', 0.24],
    [wide * 0.07, 6300, 1900, '#786846', 0.26],
  ] as const) {
    const s = g.createRadialGradient(x, y, 0, x, y, size);
    s.addColorStop(0, clear(color, strength));
    s.addColorStop(1, clear(color, 0));
    g.fillStyle = s;
    g.fillRect(x - size, y - size, size * 2, size * 2);
  }
  g.restore();
}
