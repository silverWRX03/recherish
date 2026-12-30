/**
 * What is seen past the edge once the camera has pulled all the way back: the table that all of it was made on. A
 * watercolor is a sheet of paper, taped to it, with the paints beside it; clay is a slab that somebody rolled out, with
 * the tools they had in their hands. Each side of it is one picture, so the last view has four things more to draw and
 * not forty. Before the end none of it is in the picture.
 */
import { fromPicture, lensFor, rng, STAGE, seekTo, smoothstep } from '@recherish/engine';
import type { ActPlan, Favorite, FavoritePicture } from '@recherish/themes';
import { box, OWN_SIZE, show } from './draw.ts';
import { hexOf, rgbOf } from './made/coats.ts';
import { inLight } from './made/paint.ts';
import { painting } from './made/picture.ts';
import { weave } from './made/pixels.ts';
import { teamOf } from './made/real.ts';
import { type Area, type Drawn, paintedOf, type Stage } from './stage.ts';

type Hands = 'clay' | 'watercolor';
type Shape = FavoritePicture['shapes'][number];
type Point = readonly [x: number, y: number];

/** Dots to one of the world's units, and no more dots than this for one side. */
const DOTS = 0.2;
const MOST = 2e6;
/** The sheet is as large as one a person can sit in front of: so many of the world's units are a millimeter. */
const MM = 20;
/** The longest thing there: all of them are made by the same hands. */
const LONGEST = 330;

const picture = (box: FavoritePicture['box'], shapes: Shape[]): FavoritePicture => ({
  box,
  blends: {},
  shapes,
});
const disc = (x: number, y: number, r: number, k = 1) =>
  `M${x - r},${y}a${r},${r * k} 0 1 0 ${r * 2},0a${r},${r * k} 0 1 0 ${-r * 2},0Z`;
const slab = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r},${y}h${w - r * 2}q${r},0 ${r},${r}v${h - r * 2}q0,${r} ${-r},${r}h${-(w - r * 2)}q${-r},0 ${-r},${-r}v${-(h - r * 2)}q0,${-r} ${r},${-r}Z`;

// ---- What lies beside a watercolor: everything in millimeters ------------------------------------------

function brush(handle: string, wet: string, thick = 1): FavoritePicture {
  const t = (v: number) => v * thick;
  return picture(
    [-4, -14, 236, 28],
    [
      {
        d: `M0,${t(-2.5)}C50,${t(-8)} 100,${t(-7)} 150,${t(-5)}L150,${t(5)}C100,${t(7)} 50,${t(8)} 0,${t(2.5)}Z`,
        fill: handle,
      },
      {
        d: `M148,${t(-5.4)}L178,${t(-6)}L178,${t(6)}L148,${t(5.4)}Z`,
        fill: '#b6bcc6',
        apart: true,
      },
      { d: `M156,${t(-5.4)}V${t(5.4)}M161,${t(-5.4)}V${t(5.4)}`, stroke: '#8a919c', width: 1.6 },
      {
        d: `M177,${t(-6)}C190,${t(-9)} 208,${t(-5)} 226,0C208,${t(5)} 190,${t(9)} 177,${t(6)}Z`,
        fill: '#5e4330',
        apart: true,
      },
      {
        d: `M198,${t(-6.6)}C208,${t(-4.6)} 218,${t(-2)} 226,0C218,${t(2)} 208,${t(4.6)} 198,${t(6.6)}Z`,
        fill: wet,
      },
    ],
  );
}

/** Two rows of little pans in a white tin, some of them used more than others. */
function paints(colors: readonly string[]): FavoritePicture {
  const shapes: Shape[] = [
    { d: slab(0, 0, 214, 96, 9), fill: '#3a3f4b' },
    { d: slab(5, 5, 204, 86, 6), fill: '#ecebe4', apart: true },
  ];
  for (const [i, color] of colors.slice(0, 12).entries()) {
    const [x, y] = [12 + (i % 6) * 32.4, i < 6 ? 11 : 55];
    shapes.push({ d: slab(x, y, 28, 30, 4), fill: '#d6d5cd', apart: true });
    shapes.push({ d: slab(x + 2.5, y + 2.5, 23, 25, 3), fill: color, apart: true });
    if (i % 3 !== 1)
      shapes.push({
        d: disc(x + 14, y + 15, 6.5, 0.8),
        fill: hexOf(inLight(rgbOf(color), 1.3)),
      });
  }
  return picture([-6, -6, 226, 108], shapes);
}

const jar = (water: string): FavoritePicture =>
  picture(
    [-52, -52, 104, 104],
    [
      { d: disc(0, 0, 45), fill: '#cfdde2' },
      { d: disc(0, 0, 39), fill: water, apart: true },
      { d: disc(4, 5, 30), fill: hexOf(inLight(rgbOf(water), 1.14)) },
      { d: 'M-30,-16C-24,-29 -12,-35 2,-35', stroke: '#ffffff', width: 4 },
    ],
  );

const pencil = (): FavoritePicture =>
  picture(
    [-4, -8, 184, 16],
    [
      { d: 'M0,-4.5H146V4.5H0Z', fill: '#c9563f' },
      { d: 'M0,-1.4H146V1.4H0Z', fill: '#dd7a5f' },
      { d: 'M146,-4.5L172,0L146,4.5Z', fill: '#e3c49a', apart: true },
      { d: 'M163,-1.6L172,0L163,1.6Z', fill: '#3a3a40' },
    ],
  );

const tapeRoll = (): FavoritePicture =>
  picture(
    [-52, -52, 104, 104],
    [
      {
        d: `${disc(0, 0, 46)}M-30,0a30,30 0 1 1 60,0a30,30 0 1 1 -60,0Z`,
        fill: '#d9c08e',
      },
      { d: disc(0, 0, 39), stroke: '#c5a870', width: 1.8 },
      { d: disc(0, 0, 31), stroke: '#a98c5d', width: 3 },
    ],
  );

/** What the brush was wiped on. */
function rag(colors: readonly string[]): FavoritePicture {
  const dabs = colors.slice(0, 5).map(
    (color, i): Shape => ({
      d: disc(24 + ((i * 37) % 96), 22 + ((i * 29) % 58), 9 + ((i * 5) % 7), 0.7),
      fill: hexOf(inLight(rgbOf(color), 1.36)),
    }),
  );
  return picture(
    [-6, -6, 146, 112],
    [
      {
        d: 'M4,8C40,-2 90,4 132,2C138,34 130,62 136,96C96,102 48,94 6,100C-2,68 6,38 4,8Z',
        fill: '#f1eee6',
      },
      { d: 'M10,40C50,34 90,46 130,36M40,6C44,40 36,70 44,96', stroke: '#d9d4c8', width: 2.4 },
      ...dabs,
    ],
  );
}

// ---- And beside clay --------------------------------------------------------------------------------------

const rollingPin = (): FavoritePicture =>
  picture(
    [-6, -30, 332, 60],
    [
      { d: 'M6,0H314', stroke: '#8c5729', width: 17 },
      { d: slab(50, -24, 220, 48, 12), fill: '#b67a42', apart: true },
      { d: 'M64,-8H256M70,7H250', stroke: '#a0682f', width: 2 },
    ],
  );

/** A wire on a handle: it takes away what is too much. */
const loop = (): FavoritePicture =>
  picture(
    [-6, -20, 190, 40],
    [
      { d: 'M0,0C30,-3 70,-3 112,0', stroke: '#b9824a', width: 13 },
      { d: 'M112,0H130', stroke: '#9aa1ab', width: 10, apart: true },
      {
        d: 'M130,-3C146,-16 172,-15 172,0C172,15 146,16 130,3',
        stroke: '#8d949f',
        width: 4,
        apart: true,
      },
    ],
  );

/** One end is flat and the other a point. */
const stick = (): FavoritePicture =>
  picture(
    [-6, -14, 192, 28],
    [
      {
        d: 'M0,0C10,-10 26,-11 40,-7C80,-5 120,-6 150,-4C164,-3 174,-1 180,0C174,1 164,3 150,4C120,6 80,5 40,7C26,11 10,10 0,0Z',
        fill: '#c08a52',
      },
    ],
  );

const ball = (color: string, r: number): FavoritePicture =>
  picture([-r - 3, -r - 3, r * 2 + 6, r * 2 + 6], [{ d: disc(0, 0, r), fill: color }]);
const roll = (color: string, long: number): FavoritePicture =>
  picture(
    [-10, -20, long + 20, 40],
    [
      {
        d: `M0,3C${long * 0.3},-9 ${long * 0.6},10 ${long},-3`,
        stroke: color,
        width: 13,
      },
    ],
  );
const block = (color: string): FavoritePicture =>
  picture(
    [-4, -4, 82, 62],
    [
      { d: 'M4,3C28,-1 50,2 71,1C75,18 72,36 74,52C48,56 26,51 2,54C-1,36 3,18 4,3Z', fill: color },
      { d: 'M6,18C30,15 50,19 71,17', stroke: hexOf(inLight(rgbOf(color), 0.72)), width: 2 },
    ],
  );

// ---- Where it lies ------------------------------------------------------------------------------------------

/** Something on the table: its middle and its turn, in the world. */
interface Thing {
  what: FavoritePicture;
  x: number;
  y: number;
  deg: number;
}

/** What is seen of the world at the very end, corner by corner, and how much of it there was before that. */
function seenOf(stage: Stage) {
  const { plan, timeline, views, revealFrom, revealAt, sight } = stage;
  const { camera } = seekTo(timeline, Math.min(timeline.duration, revealAt + 0.5));
  const lens = lensFor(camera.zoom, STAGE.height, plan.lean);
  const corner = (x: number, y: number) => fromPicture(camera, camera.zoom, lens, x, y);
  const [w, h] = [Math.min(sight.across, 960), Math.min(sight.down, 540)];
  const reach = (all: typeof views): Area | null => {
    if (!all.length) return null;
    const [x, y] = [Math.min(...all.map((v) => v.minX)), Math.min(...all.map((v) => v.minY))];
    return {
      x,
      y,
      w: Math.max(...all.map((v) => v.maxX)) - x,
      h: Math.max(...all.map((v) => v.maxY)) - y,
    };
  };
  return {
    corners: [corner(-w, -h), corner(w, -h), corner(-w, h), corner(w, h)] as const,
    before: reach(views.filter((v) => v.t < revealFrom)),
    after: reach(views.filter((v) => v.t >= revealFrom)),
  };
}

/** The colors that were in somebody's hands as they made it. */
const colorsOf = (fav: Favorite): string[] => [
  ...new Set(
    [
      ...teamOf(fav),
      ...fav.line.strokes.map((s) => s.color),
      fav.titles.accent,
      ...fav.ground.colors,
    ].map((c) => c.slice(0, 7)),
  ),
];
const RAINBOW = [
  '#e4c33a',
  '#e0822c',
  '#cf3f33',
  '#a8325e',
  '#6a4a9c',
  '#2f56a6',
  '#3c93c4',
  '#2f8f78',
  '#5a9a3c',
  '#a87a3a',
  '#6b4530',
  '#33363f',
];

/** What lies on each side, as far as there is room for it: nothing reaches onto the sheet. */
function thingsFor(
  stage: Stage,
  fav: Favorite,
  made: Hands,
  sheet: { L: number; R: number; T: number; D: number },
  seen: ReturnType<typeof seenOf>,
): Thing[] {
  const r = rng(stage.seed, 'your-name:table');
  const all: Thing[] = [];
  const own = colorsOf(fav);
  const [a, b, c, d] = seen.corners;
  const clays = [...own, ...RAINBOW.slice(0, 6)];
  const pick = () => clays[r.int(0, clays.length - 1)] as string;
  /** So far from the edge its middle lies, in millimeters, and how high it is as it lies there. */
  const lay = (
    side: 'top' | 'bottom',
    across: number,
    out: number,
    deg: number,
    what: FavoritePicture,
  ) => {
    const [from, to] = side === 'top' ? [a.x, b.x] : [c.x, d.x];
    const y = side === 'top' ? sheet.T - out * MM : sheet.D + out * MM;
    all.push({ what, x: from + (to - from) * across, y, deg });
  };
  const beside = (
    side: 'left' | 'right',
    down: number,
    out: number,
    deg: number,
    what: FavoritePicture,
  ) => {
    const y = a.y + (c.y - a.y) * down;
    all.push({ what, x: side === 'left' ? sheet.L - out * MM : sheet.R + out * MM, y, deg });
  };
  const rooms = { top: (sheet.T - a.y) / MM, bottom: (c.y - sheet.D) / MM };
  const wet = own[0] as string;
  if (made === 'watercolor') {
    if (rooms.top > 34) {
      lay('top', 0.13, 34, r.range(-4, 1), brush('#7a2f2a', wet));
      lay('top', 0.3, 58, r.range(3, 7), brush('#24405f', own[1] ?? wet, 0.7));
      lay('top', 0.66, 78, r.range(-3, 2), paints([...own.slice(0, 3), ...RAINBOW]));
      lay('top', 0.88, 40, r.range(2, 9), pencil());
    }
    if (rooms.top > 80) lay('top', 0.47, 84, 0, jar('#9db7bd'));
    if (rooms.bottom > 22) {
      lay('bottom', 0.78, 38, r.range(-5, -1), brush('#c98f3d', own[2] ?? wet, 1.2));
      lay('bottom', 0.24, 56, r.range(-8, 8), rag([...own, ...RAINBOW]));
    }
    beside('left', 0.36, 74, 0, tapeRoll());
    beside('right', 0.42, 88, 0, jar(hexOf(inLight(rgbOf(own.at(-1) as string), 1.2))));
  } else {
    if (rooms.top > 30) {
      lay('top', 0.2, 52, r.range(-3, 3), rollingPin());
      lay('top', 0.47, 40, r.range(-9, -3), loop());
      lay('top', 0.72, 46, r.range(2, 8), block(pick()));
      lay('top', 0.79, 70, 0, block(pick()));
    }
    if (rooms.bottom > 18) {
      lay('bottom', 0.7, 30, r.range(-5, 5), stick());
      lay('bottom', 0.2, 42, r.range(-9, 9), roll(pick(), 120));
    }
    // Leftovers, wherever there is room for them.
    for (const [side, across, out] of [
      ['top', 0.36, 74],
      ['top', 0.6, 30],
      ['top', 0.9, 34],
      ['top', 0.93, 66],
      ['bottom', 0.45, 26],
      ['bottom', 0.5, 48],
      ['bottom', 0.9, 34],
    ] as const)
      if (rooms[side] > out - 10) lay(side, across, out, 0, ball(pick(), r.range(8, 17)));
    beside('left', 0.4, 62, 78, roll(pick(), 90));
    beside('right', 0.46, 70, 82, stick());
  }
  return all;
}

// ---- The pictures ------------------------------------------------------------------------------------------

let wooden: HTMLCanvasElement | undefined;
/** A table that has been worked on for years: long grain, a joint now and then, and no gloss. It repeats without a seam. */
function wood(): HTMLCanvasElement {
  if (wooden) return wooden;
  const [w, h] = [1000, 640];
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const r = rng(0x11e, 'your-name:wood');
  g.fillStyle = '#a57b54';
  g.fillRect(0, 0, w, h);
  const plank = h / 4;
  for (let p = 0; p < 4; p++) {
    g.save();
    g.beginPath();
    g.rect(0, p * plank, w, plank);
    g.clip();
    g.fillStyle =
      r.next() < 0.5
        ? `rgba(70,38,16,${r.range(0.04, 0.2)})`
        : `rgba(255,226,180,${r.range(0.04, 0.14)})`;
    g.fillRect(0, p * plank, w, plank);
    const [a, b] = [r.range(0, 7), r.range(0, 7)];
    for (let i = 0; i < 46; i++) {
      const y = (p + (i + r.next()) / 46) * plank;
      g.strokeStyle =
        r.next() < 0.62
          ? `rgba(62,32,12,${r.range(0.05, 0.26)})`
          : `rgba(255,224,176,${r.range(0.04, 0.16)})`;
      g.lineWidth = r.range(0.6, 2.6);
      g.beginPath();
      for (let x = 0; x <= w; x += 25) {
        const u = (x / w) * Math.PI * 2;
        g.lineTo(x, y + Math.sin(u + a) * 5 + Math.sin(u * 3 + b) * 1.6);
      }
      g.stroke();
    }
    g.restore();
    g.fillStyle = 'rgba(34,16,6,.55)';
    g.fillRect(0, p * plank - 1, w, 2);
    const joint = r.range(0, w - 4);
    g.fillRect(joint, p * plank, 2, plank);
  }
  wooden = c;
  return c;
}

/** The outline of what lies on the table: paper is cut straight, and clay ends where the rolling pin let it. */
function outlineOf(
  made: Hands,
  { L, R, T, D }: Record<'L' | 'R' | 'T' | 'D', number>,
  open: Record<'left' | 'right', boolean>,
  seed: number,
): Point[] {
  const strays = weave('strays', 9, 2);
  const slow = weave('sheet', 2, 4);
  const own = (seed % 97) + 0.5;
  const out: Point[] = [];
  const corner = made === 'clay' ? 620 : 14;
  const ways: Point[] = [];
  const push = (x: number, y: number, nx: number, ny: number) => {
    out.push([x, y]);
    ways.push([nx, ny]);
  };
  const [left, right] = [open.left ? corner : 0, open.right ? corner : 0];
  const step = 110;
  const line = (x0: number, y0: number, x1: number, y1: number, nx: number, ny: number) => {
    const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / step));
    for (let i = 0; i <= n; i++) push(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, nx, ny);
  };
  const bend = (cx: number, cy: number, from: number, r: number) => {
    if (!r) return;
    for (let i = 1; i < 7; i++) {
      const a = from + (i / 7) * (Math.PI / 2);
      push(cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.cos(a), Math.sin(a));
    }
  };
  line(L + left, T, R - right, T, 0, -1);
  bend(R - right, T + right, -Math.PI / 2, right);
  line(R, T + right, R, D - right, 1, 0);
  bend(R - right, D - right, 0, right);
  line(R - right, D, L + left, D, 0, 1);
  bend(L + left, D - left, Math.PI / 2, left);
  line(L, D - left, L, T + left, -1, 0);
  bend(L + left, T + left, Math.PI, left);
  return out.map(([x, y], i) => {
    const [nx, ny] = ways[i] as Point;
    const off =
      made === 'clay'
        ? slow.at(i / 7 + own, own) * 210 + strays.at(i / 1.6 + own, own * 2) * 60
        : slow.at(i / 9 + own, own) * 18;
    // Where it comes round to its beginning, the two ends have to meet.
    const meets = smoothstep(0, 12, Math.min(i, out.length - i));
    return [x + nx * off * meets, y + ny * off * meets];
  });
}

const pathOf = (all: readonly Point[]): Path2D => {
  const p = new Path2D();
  for (const [i, [x, y]] of all.entries()) i ? p.lineTo(x, y) : p.moveTo(x, y);
  p.closePath();
  return p;
};

/** Paper tape along the edges, half of it on the sheet and half on the table, with paint that ran onto it. */
function taped(
  g: CanvasRenderingContext2D,
  { L, R, T, D }: Record<'L' | 'R' | 'T' | 'D', number>,
  open: Record<'left' | 'right', boolean>,
  colors: readonly string[],
  seed: number,
): void {
  const wide = 330;
  const strays = weave('strays', 9, 2);
  const one = (x0: number, y0: number, x1: number, y1: number, n: number) => {
    const long = Math.hypot(x1 - x0, y1 - y0);
    const r = rng(seed, `your-name:tape:${n}`);
    g.save();
    g.translate(x0, y0);
    g.rotate(Math.atan2(y1 - y0, x1 - x0) + r.range(-0.0016, 0.0016));
    const edge: Point[] = [];
    const steps = Math.ceil(long / 90);
    const rough = (i: number, k: number) => strays.at(i / 3 + n * 31, k) * 14;
    // Torn off by hand at both ends.
    for (let i = 0; i <= steps; i++) edge.push([(long * i) / steps, -wide / 2 + rough(i, 3)]);
    for (let i = 1; i < 6; i++)
      edge.push([long + strays.at(i * 1.7 + n, 9) * 90, -wide / 2 + (wide * i) / 6]);
    for (let i = steps; i >= 0; i--) edge.push([(long * i) / steps, wide / 2 + rough(i, 40)]);
    for (let i = 5; i > 0; i--)
      edge.push([strays.at(i * 1.7 + n, 60) * 90, -wide / 2 + (wide * i) / 6]);
    const path = pathOf(edge);
    g.save();
    g.shadowColor = 'rgba(48,28,12,.4)';
    g.shadowBlur = 10;
    g.shadowOffsetX = 2;
    g.shadowOffsetY = 3;
    g.fillStyle = 'rgba(222,203,160,.95)';
    g.fill(path);
    g.restore();
    g.clip(path);
    // A little creased across, and where a stroke of the brush went too far there is paint on it.
    for (let x = 0; x < long; x += r.range(500, 2100)) {
      const lean = r.range(-30, 30);
      g.strokeStyle = r.next() < 0.5 ? 'rgba(255,250,230,.5)' : 'rgba(110,80,40,.22)';
      g.lineWidth = r.range(5, 14);
      g.beginPath();
      g.moveTo(x, -wide / 2 - 20);
      g.lineTo(x + lean, wide / 2 + 20);
      g.stroke();
    }
    g.lineCap = 'round';
    for (let i = 0; i < long / 1100; i++) {
      const [x, reach, lean] = [r.range(0, long), wide * r.range(0.1, 0.72), r.range(-90, 90)];
      g.strokeStyle = colors[r.int(0, Math.max(0, colors.length - 1))] ?? '#888888';
      // From the sheet outward, and dry before it got far: a few hairs of the brush, no two as long as each other.
      for (let h = 0; h < 7; h++) {
        g.globalAlpha = r.range(0.28, 0.62);
        g.lineWidth = r.range(9, 24);
        g.beginPath();
        g.moveTo(x + h * 15, wide / 2 + 30);
        g.lineTo(x + h * 15 + lean, wide / 2 - reach * r.range(0.6, 1));
        g.stroke();
      }
    }
    g.restore();
  };
  const past = 280;
  const [l, r] = [open.left ? L - past : L, open.right ? R + past : R];
  // Each runs so that the sheet is on its right hand.
  one(l, T, r, T, 0);
  one(r, D, l, D, 1);
  if (open.left) one(L, D + past, L, T - past, 2);
  if (open.right) one(R, T - past, R, D + past, 3);
}

/** The edge of a slab: thick, round on top, light where it turns to the lamp and dark where it turns away. */
function rounded(g: CanvasRenderingContext2D, path: Path2D): void {
  g.save();
  g.clip(path);
  g.lineJoin = 'round';
  for (let i = 0; i < 10; i++) {
    const wide = 40 + i * 25;
    for (const [way, color, much] of [
      [1, '255,246,226', 0.034],
      [-1, '30,14,8', 0.05],
    ] as const) {
      g.save();
      g.translate(way * wide * 0.16, way * wide * 0.2);
      g.strokeStyle = `rgba(${color},${much})`;
      g.lineWidth = wide;
      g.stroke(path);
      g.restore();
    }
  }
  g.restore();
}

/** Builds it, or nothing where all that is seen at the end is the sheet itself. `room` is how much of that is bare. */
export function buildBeyond(stage: Stage, act: ActPlan, made: Hands, room: number): Drawn | null {
  const { field } = stage.plan;
  const fav = stage.fav(act);
  const seen = seenOf(stage);
  const { before, after } = seen;
  if (!after) return null;
  // Whatever was in the picture before the end was never the table.
  const far = (mine: number, theirs: number | null) => Math.max(mine, (theirs ?? 0) + 160);
  const open = { left: act.left === null, right: act.right === null };
  const sheet = {
    L: act.left ?? field.minX - far(room, before && field.minX - before.x),
    R: act.right ?? field.maxX + far(room + 200, before && before.x + before.w - field.maxX),
    T: field.minY - far(room, before && field.minY - before.y),
    D: field.maxY + far(room, before && before.y + before.h - field.maxY),
  };
  if (made === 'watercolor') {
    // Some of it is left bare all round.
    const { L, R, T, D } = paintedOf(stage, act);
    if (open.left) sheet.L = Math.min(sheet.L, L - 300);
    if (open.right) sheet.R = Math.max(sheet.R, R + 300);
    sheet.T = Math.min(sheet.T, T - 300);
    sheet.D = Math.max(sheet.D, D + 300);
  }
  const spare = 80;
  /** How far in the tape reaches, or the light on the edge of a slab. */
  const inner = 420;
  const [x0, x1] = [
    open.left ? after.x - spare : (act.left as number),
    open.right ? after.x + after.w + spare : (act.right as number),
  ];
  const [y0, y1] = [after.y - spare, after.y + after.h + spare];
  const sides: Area[] = [];
  const add = (x: number, y: number, w: number, h: number) => {
    if (w > 40 && h > 40) sides.push({ x, y, w, h });
  };
  const [top, low] = [sheet.T + inner, sheet.D - inner];
  if (sheet.T - y0 > 60) add(x0, y0, x1 - x0, top - y0);
  if (y1 - sheet.D > 60) add(x0, low, x1 - x0, y1 - low);
  const [from, to] = [sheet.T - y0 > 60 ? top : y0, y1 - sheet.D > 60 ? low : y1];
  if (open.left && sheet.L - x0 > 60) add(x0, from, sheet.L + inner - x0, to - from);
  if (open.right && x1 - sheet.R > 60) add(sheet.R - inner, from, x1 - sheet.R + inner, to - from);
  if (!sides.length) return null;
  const canvases = sides.map((at) => {
    const q = Math.min(DOTS, Math.sqrt(MOST / (at.w * at.h)));
    const e = document.createElement('canvas');
    e.className = 'show-table';
    e.style.transform = `translate(${at.x.toFixed(1)}px,${at.y.toFixed(1)}px) scale(${1 / q}) ${OWN_SIZE}`;
    return { e, at, q };
  });
  const home = box('show-beyond', stage.under);
  home.append(...canvases.map((c) => c.e));
  const things = thingsFor(stage, fav, made, sheet, seen).filter(
    (q) =>
      // Nothing of another's ground lies on this one's table.
      q.x > x0 + 400 && q.x < x1 - 400,
  );
  const work = function* (): Generator<void, () => void> {
    const pieces: { canvas: HTMLCanvasElement; thing: Thing; at: Area }[] = [];
    for (const thing of things) {
      const { canvas, x, y, w, h } = yield* painting(thing.what, made, DOTS * MM, MM, LONGEST);
      pieces.push({ canvas, thing, at: { x, y, w, h } });
    }
    const outline = pathOf(outlineOf(made, sheet, open, stage.seed));
    const side = hexOf(inLight(rgbOf(fav.ground.colors[1] as string), 0.5));
    for (const { e, at, q } of canvases) {
      [e.width, e.height] = [Math.ceil(at.w * q), Math.ceil(at.h * q)];
      const g = e.getContext('2d') as CanvasRenderingContext2D;
      const pattern = g.createPattern(wood(), 'repeat') as CanvasPattern;
      pattern.setTransform(new DOMMatrix([4, 0, 0, 4, 0, 0]));
      g.setTransform(q, 0, 0, q, -at.x * q, -at.y * q);
      g.fillStyle = pattern;
      g.fillRect(at.x, at.y, at.w, at.h);
      yield;
      // It lies on the table, and hides from the lamp whatever is right beside it.
      const thick = made === 'clay' ? 150 : 16;
      g.save();
      g.shadowColor = 'rgba(28,14,6,.62)';
      g.shadowBlur = (thick * 1.5 + 30) * q;
      g.shadowOffsetX = thick * 0.8 * q;
      g.shadowOffsetY = thick * q;
      g.fillStyle = side;
      g.fill(outline);
      g.restore();
      if (made === 'clay') {
        g.save();
        g.translate(0, thick * 0.7);
        g.fillStyle = side;
        g.fill(outline);
        g.restore();
      }
      g.save();
      g.globalCompositeOperation = 'destination-out';
      g.fillStyle = '#000';
      g.fill(outline);
      g.restore();
      yield;
      if (made === 'clay') rounded(g, outline);
      else taped(g, sheet, open, colorsOf(fav), stage.seed);
      yield;
      for (const { canvas, thing, at: own } of pieces) {
        g.save();
        g.translate(thing.x, thing.y);
        g.rotate((thing.deg * Math.PI) / 180);
        g.scale(MM, MM);
        const [bx, by, bw, bh] = thing.what.box;
        g.translate(-bx - bw / 2, -by - bh / 2);
        g.shadowColor = 'rgba(30,15,6,.5)';
        g.shadowBlur = 130 * q;
        g.shadowOffsetX = 60 * q;
        g.shadowOffsetY = 78 * q;
        g.drawImage(canvas, own.x, own.y, own.w, own.h);
        g.restore();
      }
      yield;
    }
    return () => undefined;
  };
  const at = stage.revealFrom;
  const ready = stage.ahead.add(at, work());
  return {
    draw({ t }) {
      const on = t >= at;
      show(home, on);
      if (on) ready();
    },
  };
}
