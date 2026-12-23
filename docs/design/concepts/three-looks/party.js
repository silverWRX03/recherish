// ---- Party: three sheets of bright paper, and a foil balloon that blows itself up into the name ----
const BEAT = 0.5;
const PAPER = { a: [240, 78, 58], b: [36, 62, 190], c: [255, 184, 32] };
/** The same three papers once the lights are down. */
const NIGHT = { a: [72, 8, 52], b: [17, 15, 88], c: [108, 14, 64] };
/** What a sheet turns to behind a photo that is up close. */
const HUSH = { c1: '#4a0626', c2: '#0a0c4c', c3: '#6b1030' };
const rgb = (c, a = 1) => `rgba(${c.map(Math.round).join(',')},${a})`;
const tint = (c, k) => c.map((v) => (k > 0 ? mix(v, 255, k) : v * (1 + k)));
const CREAM = '#fff3e0';

// The name, and the way in and out of it.
const WORD = placed(NAME, 0, 0, 1900);
const LEAD = [
  [-7900, -180, -4900, -500, -3300, -600],
  [-2000, -720, -520, -900, -330, -2250],
  [-250, -2900, 110, -3350, WORD.start[0], WORD.start[1]],
];
const LINE = makeLine([-9400, -640], [...LEAD, ...WORD.curves, [6960, -620, 7500, -980, 8020, -700]], 150);
const R = 222;
/** Where the name itself begins. By the time the first photo of the next part is held, the balloon has let go of its way in. */
const BEGIN = LINE.at(LEAD.length);
const letGo = (t) => t >= stopAt('wish').at;
/** Where one sheet ends and the next begins, at a height. */
const seam = (n, y) => (n ? 4640 - (y + 2200) * 0.085 : 2700 - (y + 2200) * 0.055);

// ---- What is where ------------------------------------------------------------------------------
const PRINTS = [
  { id: 'firstcake', x: -1740, y: -2060, w: 900, r: -4, in: 'c1', px: 1700 },
  { id: 'sprinkler', x: -850, y: -1850, w: 820, r: 4, in: 'c1', px: 1700 },
  { id: 'beach', x: -2010, y: -1230, w: 430, r: 4, in: 'c1', px: 700 },
  { id: 'dog', x: -1420, y: -1270, w: 460, r: -5, in: 'c1', px: 700 },
  { id: 'wish', x: 4640, y: -3890, w: 1000, r: 3, in: 'c2', px: 1700, movie: wish },
  {
    id: 'cannonball', x: 3370, y: -2850, w: 860, r: -4, in: 'c2', px: 1700,
    note: 'You counted to three, and went on two. You have never once waited for three.', by: 'Mom',
  },
  { id: 'bike', x: 4170, y: -3130, w: 470, r: 5, in: 'c2', px: 700 },
  { id: 'team', x: 4600, y: -2740, w: 460, r: -4, in: 'c2', px: 700 },
  { id: 'lights', x: 7500, y: -3900, w: 940, r: -3, in: 'c3', px: 1700 },
  { id: 'grad', x: 8060, y: -3020, w: 900, r: 4, in: 'c3', px: 1700 },
  { id: 'car', x: 7270, y: -3080, w: 470, r: -5, in: 'c3', px: 700 },
  { id: 'stage', x: 6700, y: -2890, w: 460, r: 4, in: 'c3', px: 700 },
];
const TITLES = [
  { in: 'open', lines: ['Come', 'on in.'], x: -5960, y: -1900, size: 400, col: CREAM },
  { in: 'c1', lines: ['The', 'early', 'years'], sub: 'Ages 0 to 4', x: -3400, y: -2470, size: 460, col: CREAM, subCol: '#5f0f14' },
  { in: 'c2', lines: ['School', 'days'], sub: 'Ages 5 to 13', x: 2890, y: -4290, size: 400, col: '#ffc22f', subCol: '#fff3e0' },
  { in: 'c3', lines: ['These', 'last', 'years'], sub: 'Ages 14 to 18', x: 5680, y: -4240, size: 440, col: '#d9301f', subCol: '#5a1a00' },
];

const on = (id, k) => {
  const p = PRINTS.find((q) => q.id === id);
  return { id, print: id, x: p.x, y: p.y, w: p.w * k, rot: -p.r, tilt: 0 };
};
const STOPS = [
  { id: 'open', x: -6060, y: -1570, w: 3400, rot: 0, tilt: 0, hold: 4.5, push: 0.04, roll: 0, i: LINE.pts.findIndex((p) => p[0] > -8000) },
  { id: 'c1', x: -1960, y: -1720, w: 3300, rot: -1.5, tilt: 9, go: 2.5, hold: 2, by: 'line', i: LINE.at(1.3), follow: 4200 },
  { ...on('firstcake', 1.41), go: 1, hold: 3 },
  { ...on('sprinkler', 1.41), by: 'cut', punch: 0.16, hold: 3 },
  { id: 'c2', x: 3990, y: -3400, w: 3440, rot: 1.5, tilt: 9, go: 4, hold: 2, by: 'line', i: LINE.at(10.2), follow: 7000 },
  { ...on('wish', 1.41), go: 1, hold: 5.5 },
  { ...on('cannonball', 1.41), by: 'cut', punch: 0.16, hold: 7.5, flip: [3, 7] },
  { id: 'c3', x: 7080, y: -3460, w: 3240, rot: -1.5, tilt: 9, go: 3.5, hold: 2, by: 'line', i: LINE.at(16.4), follow: 6400 },
  { ...on('lights', 1.41), go: 1, hold: 3 },
  { ...on('grad', 1.41), by: 'cut', punch: 0.16, hold: 3 },
  { id: 'all', x: 2520, y: -2060, w: 12600, rot: 0, tilt: 7, go: 5, hold: 8.5, by: 'line', near: 0.75, i: LINE.N - 1, follow: 10500, push: 0.03 },
];
for (const s of STOPS) s.ease = (u) => u * u * (3 - 2 * u);
const LENGTH = timed(STOPS);
const FOLLOW = { w: 6000, tilt: 12, bank: 3, ahead: 60 };
const stopAt = (id) => STOPS.find((s) => s.id === id);

// ---- Foil ---------------------------------------------------------------------------------------
/** The foil of each part: from what it shows of the dark, through its own color, to where the light hits it. */
const FOIL = {
  a: [[0, [52, 0, 24]], [0.24, [136, 0, 32]], [0.55, [224, 14, 44]], [0.8, [255, 92, 88]], [1, [255, 250, 246]]],
  b: [[0, [4, 4, 58]], [0.24, [8, 22, 142]], [0.55, [20, 72, 236]], [0.8, [92, 156, 255]], [1, [250, 252, 255]]],
  c: [[0, [84, 30, 0]], [0.24, [166, 82, 0]], [0.55, [246, 164, 6]], [0.8, [255, 216, 84]], [1, [255, 254, 244]]],
};
/** What a bit of foil facing this way mirrors: its own color, a row of windows, and the dark right beside them. */
const MN = 512;
function mirror(ramp) {
  const n = MN;
  const out = new Uint8ClampedArray(n * n * 3);
  const band = (v, a, b, soft = 0.014) => smooth(a - soft, a + soft, v) * (1 - smooth(b - soft, b + soft, v));
  const color = (l) => {
    let k = 1;
    while (k < ramp.length - 1 && l > ramp[k][0]) k++;
    const [[a, A], [b, B]] = [ramp[k - 1], ramp[k]];
    const u = clamp((l - a) / (b - a));
    return A.map((v, q) => mix(v, B[q], u));
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    const y = (j / (n - 1)) * 2 - 1;
    const l = Math.min(1, Math.hypot(x, y));
    // Which way it leans: 1 toward the light, up and to the left, -1 away from it.
    const up = l ? -(x * 0.5 + y * 0.866) / l : 0;
    const lit = smooth(-0.1, 0.12, up);
    const low = smooth(0.1, -0.12, up);
    const round = Math.atan2(y, x) / TAU + 1;
    // Panes side by side all round, so many to a turn, so much of each one open.
    const panes = (many, open, off, s = 0.03) => {
      const k = (round * many + off) % 1;
      return smooth(0, s, k) * (1 - smooth(open, open + s, k));
    };
    let v = 0.55 + 0.2 * up * smooth(0, 0.6, l);
    v = mix(v, 0.24, lit * band(l, 0.37, 0.45, 0.03) * 0.5);
    v = mix(v, 0.06, lit * band(l, 0.6, 0.72, 0.02) * (0.45 + 0.55 * panes(7, 0.6, 0.2, 0.12)));
    v = mix(v, 0.12, low * band(l, 0.42, 0.64, 0.06) * 0.8);
    v = mix(v, 0.84, low * band(l, 0.66, 0.75) * panes(9, 0.64, 0.4));
    // Out by the seam it turns so fast that every fold catches a window or the dark.
    const out1 = smooth(0.73, 0.79, l);
    v = mix(v, 0.13, out1 * 0.7);
    v = mix(v, 0.6, out1 * panes(21, 0.46, 0));
    v = mix(v, 0.93, out1 * panes(21, 0.17, 0.72) * (0.35 + 0.65 * lit));
    v = mix(v, 0.04, smooth(0.93, 1, l) * 0.6);
    v = mix(v, 1, lit * band(l, 0.455, 0.59) * panes(8, 0.8, 0));
    const c = color(v);
    const at = (j * n + i) * 3;
    for (let q = 0; q < 3; q++) out[at + q] = c[q];
  }
  return out;
}
const MIRROR = {};
/** Up to here along the line, a place met twice is one corner; beyond it, the balloon passes over itself. */
const FOLD = 70;
/** How the foil lies at a place along it: gathered at the seams, and never quite even, so that the windows sway, swell and break. */
const folds = (g) => [
  Math.sin(g * 1.15 + Math.sin(g * 0.31) * 2.2) * 0.62 + Math.sin(g * 2.3 + 1.7) * 0.3,
  Math.sin(g * 0.071 + 2) * 0.17 + Math.sin(g * 0.19 + Math.sin(g * 0.043) * 2) * 0.09,
  Math.sin(g * 0.097 + 1) * 0.13 + Math.sin(g * 0.26 + Math.sin(g * 0.05) * 3) * 0.07,
];
/** Paints a stretch of the balloon. at(s): { x, y, dx, dy, r } for a place on it; papers(x, y): which mirror, and how far into the next. */
function foil(from, to, step, at, q, pad, papers, seed = 0, loop = 0) {
  const b = [1e9, 1e9, -1e9, -1e9];
  for (let s = from; s <= to; s += step * 6) {
    const p = at(s);
    b[0] = Math.min(b[0], p.x - p.r);
    b[1] = Math.min(b[1], p.y - p.r);
    b[2] = Math.max(b[2], p.x + p.r);
    b[3] = Math.max(b[3], p.y + p.r);
  }
  const x0 = b[0] - pad;
  const y0 = b[1] - pad;
  const W = Math.ceil((b[2] - b[0] + pad * 2) * q);
  const H = Math.ceil((b[3] - b[1] + pad * 2) * q);
  const sum = new Float32Array(W * H * 4);
  const when = new Float32Array(W * H).fill(-1e6);
  const edge = new Float32Array(W * H);
  let last = at(from);
  let ds = step;
  for (let s = from; s <= to; s += ds) {
    const p = at(s);
    // Round a bend the outside has further to go: take shorter steps there, so that no gap shows.
    const next = at(s + 0.5);
    const bend = (p.r * (p.dx * next.dy - p.dy * next.dx)) / (0.5 * STEP);
    ds = step / (1 + Math.abs(bend));
    if (p.r < 3) { last = p; continue; }
    const d = Math.hypot(p.x - last.x, p.y - last.y) || 1;
    const slope = clamp((last.r - p.r) / d, -0.9, 0.9);
    last = p;
    const g = s + seed;
    let [pucker, soft, swell] = folds(g);
    if (loop && s > to - 44) {
      // A balloon that closes on itself: by the end its folds are those it began with.
      const k = smooth(to - 44, to - loop, s);
      [pucker, soft, swell] = folds(g - to + loop).map((v, q) => mix([pucker, soft, swell][q], v, k));
    }
    const nx = -p.dy;
    const ny = p.dx;
    const m = Math.ceil(p.r * q * 1.5);
    const [A, B, k] = papers(p.x, p.y);
    for (let j = -m; j <= m; j++) {
      const v = j / m;
      const e = Math.abs(v);
      // Foil gathers at its seams, and deeper on the inside of a bend.
      const inner = clamp(bend * Math.sign(v));
      const t = pucker * mix(0.46, 0.62, inner) * smooth(mix(0.42, 0.12, inner), 1, e) + soft * (1 - e * 0.6) + slope * (1 - e * 0.5);
      const a = v * (0.985 + swell * (1 - e * e));
      const X = a * nx + t * p.dx;
      const Y = a * ny + t * p.dy;
      const c = (Math.round(clamp(Y * 0.5 + 0.5) * (MN - 1)) * MN + Math.round(clamp(X * 0.5 + 0.5) * (MN - 1))) * 3;
      const px = ((p.x + nx * p.r * v - x0) * q) | 0;
      const py = ((p.y + ny * p.r * v - y0) * q) | 0;
      if (px < 0 || py < 0 || px >= W || py >= H) continue;
      const o = (py * W + px) * 4;
      const cover = (1 - e) * p.r * q + 0.5;
      if (s - when[o / 4] <= FOLD) {
        // Two sides of one corner: the higher of the two shows, and they meet in a clean fold.
        when[o / 4] = s;
        if (cover < edge[o / 4] - 1.5) continue;
        if (cover > edge[o / 4] + 1.5) sum[o] = sum[o + 1] = sum[o + 2] = sum[o + 3] = 0;
      } else {
        // A later stretch lies over an earlier one; only its very edge lets the one below through.
        if (when[o / 4] >= 0 && cover < 0.7) continue;
        sum[o] = sum[o + 1] = sum[o + 2] = sum[o + 3] = 0;
      }
      when[o / 4] = s;
      if (cover > edge[o / 4]) edge[o / 4] = cover;
      sum[o] += k ? mix(A[c], B[c], k) : A[c];
      sum[o + 1] += k ? mix(A[c + 1], B[c + 1], k) : A[c + 1];
      sum[o + 2] += k ? mix(A[c + 2], B[c + 2], k) : A[c + 2];
      sum[o + 3] += 1;
    }
  }
  return { W, H, x0, y0, sum, edge };
}
function toCanvas(f, c = document.createElement('canvas')) {
  c.width = f.W;
  c.height = f.H;
  const g = c.getContext('2d');
  const d = g.createImageData(f.W, f.H);
  for (let i = 0; i < f.sum.length; i += 4) {
    const w = f.sum[i + 3];
    if (!w) continue;
    d.data[i] = f.sum[i] / w;
    d.data[i + 1] = f.sum[i + 1] / w;
    d.data[i + 2] = f.sum[i + 2] / w;
    d.data[i + 3] = Math.min(1, f.edge[i / 4]) * 255;
  }
  g.putImageData(d, 0, 0);
  return c;
}
const papers = (x, y) => {
  const s = [x - seam(0, y), x - seam(1, y)];
  if (s[1] > 260) return [MIRROR.c, MIRROR.c, 0];
  if (s[1] > -260) return [MIRROR.b, MIRROR.c, (s[1] + 260) / 520];
  if (s[0] > 260) return [MIRROR.b, MIRROR.b, 0];
  if (s[0] > -260) return [MIRROR.a, MIRROR.b, (s[0] + 260) / 520];
  return [MIRROR.a, MIRROR.a, 0];
};
/** The balloon just behind its tip: flat foil first, filling, a little too full, then settled. */
const SWELL = 64;
/** A round end, k of the way out of it. */
const cap = (k) => Math.sqrt(1 - (1 - clamp(k)) ** 2);
const girth = (back) => {
  if (back <= 0) return 0;
  const tip = cap(back / 14);
  return tip * mix(0.36, 1, smooth(4, 40, back)) + 0.07 * Math.sin(Math.PI * clamp((back - 28) / (SWELL - 28)));
};
const lineAt = (s, head, tail = 0) => {
  const [x, y] = along(LINE.pts, s);
  const [dx, dy] = along(LINE.dir, s);
  const l = Math.hypot(dx, dy) || 1;
  const start = cap((s + 1 - tail) / 16);
  const end = cap((LINE.N - 1 - s) / 18);
  return { x, y, dx: dx / l, dy: dy / l, r: R * start * (head === undefined ? end : girth(head - s)) };
};

// ---- Setting it out -----------------------------------------------------------------------------
const PIECE = 40;
const V = {};
const WORLD = { x: -10400, y: -8200, w: 24000, h: 13000 };
function build() {
  const world = $('world');
  for (const k in FOIL) MIRROR[k] = mirror(FOIL[k]);
  sheets(world);
  V.titles = TITLES.map((t) => title(world, t));
  V.last = lay(world, words(['Class of 2026'], 900, CREAM), 2160, 210, 6200, '', 6);
  V.shade = lay(world, canvas(WORLD.w / 8, WORLD.h / 8), WORLD.x, WORLD.y, WORLD.w, '', 4);
  V.shade.style.opacity = 0.44;
  balloon(world);
  numbers(world);
  V.latex = LATEX.map((b) => {
    const e = lay(world, sprite(b.c, b.blur || 0), b.x, b.y, b.s, '', b.near ? 30 : 9);
    const sh = b.near ? null : lay(world, softBox(b.s * 0.8, b.s * 0.9, b.s * 0.12, 'rgba(40,0,30,.5)', b.s * 0.45), b.x, b.y, b.s * 1.28, '', 3);
    return { ...b, e, sh, until: (STOPS[stopAt(b.in).k + 1] || {}).at };
  });
  V.prints = PRINTS.map((p, n) => {
    const s = STOPS.find((q) => q.print === p.id);
    const group = PRINTS.filter((q) => q.in === p.in).indexOf(p);
    const print = makePrint(world, {
      ...p,
      pic: p.movie ? still(p.movie) : makePhoto(PHOTOS[p.id], p.id, p.px * 0.92, 'mid'),
      box: [3.4, 3.4, 3.4, 3.4],
      moviePx: 1200,
      shadow: { col: 'rgba(30,0,36,.55)', blur: 16 },
      face(g, W, H) {
        g.fillStyle = '#fffdf8';
        g.beginPath();
        g.roundRect(0, 0, W, H, 1.1);
        g.fill();
      },
      over: p.movie ? (g, W, H) => tag(g, W, H) : undefined,
      back: p.note
        ? (g, W, H) => {
            g.fillStyle = '#ffc22f';
            g.beginPath();
            g.roundRect(0, 0, W, H, 1.1);
            g.fill();
            g.fillStyle = '#fffaf0';
            g.fillRect(3.4, 3.4, W - 6.8, H - 6.8);
            g.fillStyle = '#23318f';
            g.font = "600 9.4px Caveat";
            g.textBaseline = 'alphabetic';
            const lines = wrapText(g, p.note, W - 26);
            const top = H / 2 - ((lines.length + 1) * 9.6) / 2 + 7;
            lines.forEach((l, i) => g.fillText(l, 13, top + i * 9.6));
            g.fillStyle = '#e8432f';
            g.textAlign = 'right';
            g.fillText(p.by, W - 14, top + lines.length * 9.6 + 3);
          }
        : undefined,
    });
    print.e.style.zIndex = 10 + n;
    return { ...print, stop: s, z: 10 + n, land: stopAt(p.in).at - 0.5 + group * BEAT };
  });
  V.dim = div('', world, { left: `${WORLD.x}px`, top: `${WORLD.y}px`, width: `${WORLD.w}px`, height: `${WORLD.h}px`, zIndex: 40 });
  V.drop = DROP.map((d) => sprite(d.c, d.blur));
  V.film = LATEXED;
}
const still = (movie) => canvas(1500, 1125, (g, w, h) => movie(g, w, h, 1.1));
function tag(g, W, H) {
  g.fillStyle = 'rgba(20,6,26,.62)';
  g.beginPath();
  g.roundRect(6, H - 13.4, 15, 7, 3.5);
  g.fill();
  g.fillStyle = '#fff';
  g.font = '700 3.5px Jakarta';
  g.textAlign = 'center';
  g.fillText('Movie', 13.5, H - 8.6);
  g.textAlign = 'left';
}
/** Three great sheets of paper, each lying over the edge of the one before. */
function sheets(world) {
  const ground = (P, light, z) => lay(world, canvas(720, (720 * WORLD.h) / WORLD.w, (g, w, h) => {
    const k = w / WORLD.w;
    g.scale(k, k);
    g.translate(-WORLD.x, -WORLD.y);
    const side = (n, c) => {
      g.fillStyle = rgb(c);
      g.beginPath();
      g.moveTo(n < 0 ? WORLD.x : seam(n, WORLD.y), WORLD.y);
      g.lineTo(WORLD.x + WORLD.w, WORLD.y);
      g.lineTo(WORLD.x + WORLD.w, WORLD.y + WORLD.h);
      g.lineTo(n < 0 ? WORLD.x : seam(n, WORLD.y + WORLD.h), WORLD.y + WORLD.h);
      g.fill();
    };
    side(-1, P.a);
    side(0, P.b);
    side(1, P.c);
    // Light falls from the upper left of each.
    for (const [x, y, r, a] of light) {
      const s = g.createRadialGradient(x, y, 0, x, y, r);
      s.addColorStop(0, `rgba(255,244,226,${a})`);
      s.addColorStop(1, 'rgba(255,244,226,0)');
      g.fillStyle = s;
      g.fillRect(WORLD.x, WORLD.y, WORLD.w, WORLD.h);
    }
  }), WORLD.x, WORLD.y, WORLD.w, '', z);
  ground(PAPER, [[-6500, -2600, 3200, 0.2], [-1600, -3600, 3600, 0.17], [3700, -4300, 2600, 0.24], [7000, -4200, 3200, 0.2]], 0);
  V.dusk = ground(NIGHT, [[-400, -2300, 4200, 0.16], [3700, -1800, 3000, 0.16], [6400, -1600, 3600, 0.14]], 0);
  // The edges, sharp, with the shadow each one throws on the sheet below.
  V.night = [V.dusk];
  for (const [n, over, dark] of [[0, PAPER.b, 0], [1, PAPER.c, 0], [0, NIGHT.b, 1], [1, NIGHT.c, 1]]) {
    const len = 11600;
    const y0 = -6900;
    const slope = Math.atan2(seam(n, 1) - seam(n, 0), 1);
    const strip = canvas(420, len * 0.3, (g, w, h) => {
      const s = g.createLinearGradient(0, 0, w * 0.5, 0);
      s.addColorStop(0, 'rgba(24,0,36,0)');
      s.addColorStop(0.62, 'rgba(24,0,36,.16)');
      s.addColorStop(1, 'rgba(24,0,36,.62)');
      g.fillStyle = s;
      g.fillRect(0, 0, w * 0.5, h);
      const c = g.createLinearGradient(w * 0.5, 0, w, 0);
      c.addColorStop(0, rgb(tint(over, 0.42)));
      c.addColorStop(0.02, rgb(tint(over, 0.2)));
      c.addColorStop(0.3, rgb(tint(over, 0.1), 0.75));
      c.addColorStop(1, rgb(over, 0));
      g.fillStyle = c;
      g.fillRect(w * 0.5, 0, w * 0.5, h);
    });
    const e = lay(world, strip, seam(n, y0) - 700, y0, 1400, '', 1);
    e.style.height = `${len}px`;
    e.style.transformOrigin = '50% 0';
    e.style.transform = `rotate(${-slope / RAD}deg)`;
    if (dark) V.night.push(e);
    else (V.day ??= []).push(e);
  }
}
function words(lines, size, col) {
  const q = 0.62;
  const m = canvas(4, 4).getContext('2d');
  m.font = `900 ${size}px Soft`;
  const w = Math.max(...lines.map((l) => m.measureText(l).width)) + size * 0.16;
  return canvas(w * q, size * (0.86 * lines.length + 0.44) * q, (g) => {
    g.scale(q, q);
    g.font = `900 ${size}px Soft`;
    g.fillStyle = col;
    lines.forEach((l, i) => g.fillText(l, size * 0.04, size * (0.86 * (i + 0.94))));
  });
}
function title(world, t) {
  const lines = t.lines.map((l, i) => {
    const c = words([l], t.size, t.col);
    return lay(world, c, t.x, t.y + i * t.size * 0.84, c.width / 0.62, '', 3);
  });
  let sub = null;
  if (t.sub) {
    const c = canvas(900, 110, (g) => {
      g.font = '800 84px Jakarta';
      g.letterSpacing = '1px';
      g.fillStyle = t.subCol;
      g.fillText(t.sub, 4, 84);
    });
    sub = lay(world, c, t.x + 26, t.y + t.lines.length * t.size * 0.84 + 150, 900 * 1.32, '', 3);
  }
  return { ...t, lines, sub };
}
/** The whole balloon, in pieces laid end to end, each painted once. */
function balloon(world) {
  V.pieces = [];
  // Where it passes over itself, the lower part lies in its shadow.
  const over = [];
  for (let j = 0; j < LINE.N; j += 3) for (let i = 0; i < j - 50; i += 3) {
    if (Math.hypot(LINE.pts[i][0] - LINE.pts[j][0], LINE.pts[i][1] - LINE.pts[j][1]) < R * 1.7) {
      over.push([i, j]);
      break;
    }
  }
  const cuts = [];
  // Each piece ends where the line runs straightest, never in a corner.
  const bent = (i) => {
    let sum = 0;
    for (let k = i - 32; k < i + 32; k += 4) {
      const [A, B] = [LINE.dir[clamp(k, 0, LINE.N - 1)], LINE.dir[clamp(k + 4, 0, LINE.N - 1)]];
      sum += Math.abs(A[0] * B[1] - A[1] * B[0]);
    }
    return sum;
  };
  const split = (from, to, only) => {
    for (let a = from; a < to; ) {
      let b = to;
      if (to - a > PIECE * 1.5) {
        b = a + PIECE;
        for (let i = a + PIECE - 15; i <= a + PIECE + 15; i += 3) if (bent(i) < bent(b)) b = i;
      }
      cuts.push({ a, b, only });
      a = b;
    }
  };
  split(0, BEGIN, 'before');
  split(BEGIN, LINE.N - 1);
  // The first of the name is painted twice: joined to its way in, and with an end of its own.
  const joined = cuts.findIndex((c) => c.a === BEGIN);
  cuts.splice(joined, 1, { ...cuts[joined], only: 'before' }, { ...cuts[joined], only: 'after' });
  for (const { a, b, only } of cuts) {
    const q = 0.56;
    const own = only === 'after';
    const f = foil(own ? a : Math.max(0, a - 1), b, 1 / (STEP * q * 1.5), (s) => lineAt(s, undefined, own ? BEGIN : 0), q, 150, papers);
    const c = canvas(f.W, f.H);
    const g = c.getContext('2d');
    const mine = over.filter(([, j]) => j >= a && j <= b);
    if (mine.length) {
      const lo = Math.min(...mine.map(([i]) => i)) - 24;
      const hi = Math.max(...mine.map(([i]) => i)) + 24;
      const run = (g2, i0, i1, dx, dy) => {
        g2.beginPath();
        for (let i = Math.max(0, i0); i <= Math.min(LINE.N - 1, i1); i++) g2.lineTo((LINE.pts[i][0] - f.x0 + dx) * q, (LINE.pts[i][1] - f.y0 + dy) * q);
        g2.stroke();
      };
      const mask = canvas(f.W, f.H, (m) => {
        m.lineWidth = R * 2 * q - 2;
        m.lineJoin = 'round';
        run(m, lo, hi, 0, 0);
        m.globalCompositeOperation = 'source-in';
        m.filter = `blur(${26 * q}px)`;
        m.strokeStyle = 'rgba(26,0,34,.62)';
        run(m, a, b, 34, 46);
        // Not on the stretch just before it: that lies as high as it does itself.
        m.globalCompositeOperation = 'destination-out';
        m.filter = 'none';
        m.strokeStyle = '#000';
        m.lineWidth = R * 2 * q + 4;
        run(m, a - 100, a, 0, 0);
      });
      g.drawImage(mask, 0, 0);
    }
    g.drawImage(toCanvas(f), 0, 0);
    const box = div('piece', world, { left: `${f.x0}px`, top: `${f.y0}px`, zIndex: 6 });
    const all = sizes(box, c, [c.width * 0.36], 'part', { width: `${f.W / q}px`, height: `${f.H / q}px` });
    V.pieces.push({ a, b, only, e: box, all, w: f.W / q });
  }
  V.head = lay(world, canvas(4, 4), 0, 0, 10, '', 7);
  V.headed = '';
}
/** The foil numbers it opens on, in eight breaths each. */
function numbers(world) {
  const one = makeLine([10, -770], [[110, -800, 196, -868, 252, -948], [296, -1016, 316, -980, 316, -900], [314, -600, 306, -300, 300, 30]]);
  const eight = makeLine([530, -1009], [[228, -1020, 206, -667, 500, -530], [800, -391, 860, 30, 500, 30], [140, 30, 200, -391, 500, -530], [788, -664, 778, -1010, 500, -1010], [480, -1010, 470, -1009, 460, -1007]]);
  V.numbers = [[one, -7420, 0.5], [eight, -6960, 1]].map(([l, x, at], n) => {
    const e = [];
    for (let k = 0; k <= 7; k++) {
      const r = 138 * mix(0.2, 1.05, k / 7);
      const f = foil(0, l.N - 1, 1 / (STEP * 0.62 * 1.5), (s) => {
        const [X, Y] = along(l.pts, s);
        const [dx, dy] = along(l.dir, s);
        const d = Math.hypot(dx, dy) || 1;
        const ends = n ? 1 : cap(Math.min(s + 0.6, l.N - 1 - s) / 13);
        return { x: X, y: Y, dx: dx / d, dy: dy / d, r: r * ends };
      }, 0.62, 30, () => [MIRROR.c, MIRROR.c, 0], 40 * n, n ? 6 : 0);
      e.push(lay(world, toCanvas(f), x + f.x0, -1090 + f.y0, f.W / 0.62, '', 7));
    }
    const sh = lay(world, canvas(390, 450, (g) => {
      g.scale(0.3, 0.3);
      g.translate(210, 1230);
      g.lineWidth = 270;
      g.lineJoin = g.lineCap = 'round';
      g.strokeStyle = 'rgba(60,0,24,.5)';
      g.filter = 'blur(5px)';
      g.beginPath();
      for (const p of l.pts) g.lineTo(p[0], p[1]);
      g.stroke();
    }), x - 210 + 62, -1090 - 1230 + 84, 1300, '', 4);
    return { e, sh, at };
  });
}
/** A rubber balloon: soft light through it, one window in its shine. */
const COLS = { coral: [240, 74, 60], blue: [44, 78, 214], gold: [255, 186, 36], mint: [22, 170, 148], pink: [255, 132, 178], white: [255, 246, 236] };
const LATEXED = {};
function sprite(name, blur = 0) {
  const key = `${name}${blur}`;
  if (LATEXED[key]) return canvas(420, 540, (g) => g.drawImage(LATEXED[key], 0, 0));
  const c = COLS[name];
  const paint = canvas(420, 540, (g) => {
    if (blur) g.filter = `blur(${blur}px)`;
    const body = () => {
      g.beginPath();
      g.moveTo(210, 478);
      g.bezierCurveTo(90, 420, 34, 310, 34, 212);
      g.bezierCurveTo(34, 104, 112, 34, 210, 34);
      g.bezierCurveTo(308, 34, 386, 104, 386, 212);
      g.bezierCurveTo(386, 310, 330, 420, 210, 478);
    };
    g.fillStyle = rgb(tint(c, -0.3));
    g.beginPath();
    g.moveTo(210, 466);
    g.lineTo(236, 504);
    g.quadraticCurveTo(210, 514, 184, 504);
    g.fill();
    const s = g.createRadialGradient(165, 165, 10, 205, 235, 265);
    s.addColorStop(0, rgb(tint(c, 0.3)));
    s.addColorStop(0.4, rgb(c));
    s.addColorStop(0.78, rgb(tint(c, -0.2)));
    s.addColorStop(1, rgb(tint(c, -0.42)));
    g.fillStyle = s;
    body();
    g.fill();
    g.save();
    body();
    g.clip();
    const b = g.createRadialGradient(330, 400, 0, 330, 400, 210);
    b.addColorStop(0, rgb(tint(c, 0.4), 0.62));
    b.addColorStop(1, rgb(tint(c, 0.4), 0));
    g.fillStyle = b;
    g.fillRect(0, 0, 420, 540);
    g.filter = `blur(${5 + blur}px)`;
    g.fillStyle = 'rgba(255,255,255,.82)';
    g.save();
    g.translate(128, 140);
    g.rotate(-0.62);
    g.scale(1, 0.62);
    g.beginPath();
    g.ellipse(0, 0, 54, 40, 0, 0, 7);
    g.fill();
    g.restore();
    g.fillStyle = 'rgba(255,255,255,.5)';
    g.beginPath();
    g.ellipse(84, 226, 9, 26, 0.12, 0, 7);
    g.fill();
    g.restore();
  });
  LATEXED[key] = paint;
  return sprite(name, blur);
}
const LATEX = [
  { c: 'gold', x: -4660, y: -2270, s: 520, in: 'open', d: 0.5, r: 12 },
  { c: 'pink', x: -4960, y: -2330, s: 440, in: 'open', d: 1, r: -14 },
  { c: 'blue', x: -4560, y: -860, s: 760, in: 'open', d: 0, r: -10, near: 0.22, blur: 7 },
  { c: 'pink', x: -330, y: -2880, s: 520, in: 'c1', d: 0, r: 10 },
  { c: 'gold', x: -2280, y: -2560, s: 430, in: 'c1', d: 0.5, r: -8 },
  { c: 'mint', x: -260, y: -1060, s: 700, in: 'c1', d: 1, r: 8, near: 0.24, blur: 7 },
  { c: 'coral', x: 5330, y: -3560, s: 500, in: 'c2', d: 0, r: 9 },
  { c: 'white', x: 5290, y: -3180, s: 420, in: 'c2', d: 0.5, r: -10 },
  { c: 'pink', x: 2480, y: -3560, s: 760, in: 'c2', d: 1, r: -8, near: 0.24, blur: 7 },
  { c: 'blue', x: 8560, y: -4180, s: 520, in: 'c3', d: 0, r: 10 },
  { c: 'coral', x: 6830, y: -4500, s: 430, in: 'c3', d: 0.5, r: -7 },
  { c: 'mint', x: 5680, y: -2560, s: 720, in: 'c3', d: 1, r: -10, near: 0.24, blur: 7 },
];
/**
 * The balloon drop. Where the ground is open they fall in front of everything; elsewhere they fall behind the
 * photos, so that none ever hides a face. The last one is coral, and fills the picture.
 */
const DROP = (() => {
  const r = rng(2026);
  const names = ['pink', 'gold', 'mint', 'white', 'coral', 'blue'];
  return Array.from({ length: 30 }, (_, i) => {
    // In front: down the left edge, across the Z, or between the last two groups of photos.
    const lane = [[0, 0.03], null, [0.35, 0.45], null, [0.755, 0.765], null][i % 6];
    const near = i === 12;
    const front = near || (lane !== null && i < 18);
    const s = near ? 340 : front ? (i % 6 === 4 ? 110 + r() * 40 : 150 + r() * 70) : 90 + r() * 130;
    const x = near ? 0.012 : front ? mix(lane[0], lane[1], r()) : 0.02 + r() * 0.96;
    return { c: names[(i + Math.floor(i / 6)) % 6], x, s, front, v: near ? 0.32 : 0.14 + s / 1600, sway: r() * TAU, spin: r() - 0.5, blur: near ? 6 : 0 };
  }).map((d) => {
    // None falls across the last words until they have been read.
    d.at = d.blur ? 4.8 + r() * 0.8 : (d.x > 0.44 ? 4.2 : 2.6) + r() * (d.x > 0.44 ? 2.4 : 3.6);
    return d;
  }).sort((a, b) => a.s - b.s);
})();
const LAST = { from: 1.7 };

// ---- One moment ---------------------------------------------------------------------------------
function frame(t) {
  const shot = cameraAt(STOPS, t, LINE, FOLLOW);
  const all = stopAt('all');
  const beat = (t % BEAT) / BEAT;
  const kick = Math.exp(-beat * 5);
  const wide = shot.stop.print || shot.from.print ? 0 : 1;
  look({ ...shot.pose, w: shot.pose.w * (1 - 0.006 * kick * wide * (t > all.leave ? 1 : 0.5)) });
  const { z } = view;
  const u = view.u;

  // The balloon.
  const i = shot.i;
  const down = smooth(all.at - 0.6, all.at + 0.9, t);
  const told = smooth(all.at - 1.1, all.at + 0.1, t);
  const settled = i >= LINE.N - 1 ? smooth(all.at, all.at + 0.5, t) : 0;
  let first = null;
  const free = letGo(t);
  for (const p of V.pieces) {
    if (p.only === (free ? 'before' : 'after')) {
      show(p.e, false);
      continue;
    }
    const done = settled >= 1 || i >= p.b + SWELL;
    show(p.e, done);
    if (done) sharp(p.all, p.w * z);
    else first ??= p.a;
  }
  const head = first !== null && i > 1;
  show(V.head, head);
  if (head) {
    const key = `${i.toFixed(2)},${settled.toFixed(2)}`;
    if (V.headed !== key) {
      V.headed = key;
      const q = Math.min(0.42, z * 1.25);
      const f = foil(first, i, 1 / (STEP * q * 1.45), (s) => {
        const p = lineAt(s, i);
        if (settled) p.r = mix(p.r, lineAt(s).r, settled);
        return p;
      }, q, 10, papers);
      toCanvas(f, V.head);
      Object.assign(V.head.style, { left: `${f.x0}px`, top: `${f.y0}px`, width: `${f.W / q}px`, height: `${f.H / q}px` });
    }
  }
  shadeTo(i, free ? BEGIN : 0);

  // Numbers blown up on the first beats.
  for (const n of V.numbers) {
    const s = t - n.at;
    const full = spring(s, 1.5, 5.5);
    const k = Math.round(clamp(full / 1.05) * 7);
    const here = s > 0 && t < stopAt('c1').at;
    n.e.forEach((e, q) => show(e, here && q === k));
    show(n.sh, here);
    css(n.sh, 'opacity', clamp(full).toFixed(3));
  }

  // Words land on the beat, line by line.
  for (const w of V.titles) {
    const s0 = w.in === 'open' ? 2 : stopAt(w.in).at - 1;
    const off = w.in === 'open' && t > stopAt('c1').at;
    w.lines.forEach((e, n) => {
      const s = t - s0 - n * BEAT;
      show(e, s > 0 && !off && told < 1);
      if (s > 0) {
        const k = 1 - Math.exp(-s * 16);
        e.style.transform = `translate(0,${((1 - k) * 60).toFixed(1)}px) scale(${mix(1.3, 1, k).toFixed(4)})`;
        css(e, 'opacity', (clamp(s * 14) * (1 - told)).toFixed(3));
      }
    });
    if (w.sub) {
      const s = t - s0 - w.lines.length * BEAT;
      show(w.sub, s > 0 && told < 1);
      css(w.sub, 'opacity', (clamp(s * 5) * (1 - told)).toFixed(3));
    }
  }

  // The prints pop in, one to a beat.
  let near01 = 0;
  for (const p of V.prints) {
    const s = t - p.land;
    show(p.e, s > 0);
    if (s <= 0) continue;
    const st = p.stop;
    const came = !st ? 0 : st.by === 'cut' ? +(t >= st.at) : smooth(st.leave + st.go * 0.35, st.at, t);
    const left = !st ? 0 : nextIsCut(st) ? +(t >= st.until) : smooth(st.until, st.until + 0.7, t);
    const close = came * (1 - left);
    if (close > near01) {
      near01 = close;
      css(V.dim, 'background', HUSH[p.in]);
    }
    const k = spring(s, 1.7, 6.5);
    p.e.style.transform = `translate(-50%,-50%) rotate(${(p.r + (1 - k) * -16).toFixed(3)}deg) scale(${(mix(0.3, 1, k) * (1 + 0.02 * close)).toFixed(4)})`;
    css(p.e, 'zIndex', close > 0 ? 41 : p.z);
    const lift = 34 + close * 26;
    p.sh.style.transform = `translate(${lift}px,${lift * 1.35}px)`;
    sharp(p.faces, p.w * z);
    if (st?.flip) {
      const over = smooth(st.at + st.flip[0], st.at + st.flip[0] + 0.5, t) - smooth(st.at + st.flip[1], st.at + st.flip[1] + 0.5, t);
      css(p.card, 'transform', `rotateY(${(over * 180).toFixed(2)}deg) scale(${(1 + 0.05 * Math.sin(Math.PI * over)).toFixed(4)})`);
    }
    if (p.movie) film(p, t);
  }
  css(V.dim, 'opacity', (near01 * 0.7).toFixed(3));
  show(V.dim, near01 > 0.002);

  for (const b of V.latex) {
    const s = t - stopAt(b.in).at + (b.in === 'open' ? -1 : 1) - b.d * 0.8;
    const gone = b.in === 'open' && t > stopAt('c1').at;
    show(b.e, s > 0 && !gone);
    if (b.sh) show(b.sh, s > 0 && !gone);
    if (s <= 0 || gone) continue;
    const k = spring(s, 0.9, 3.4);
    const bob = Math.sin(t * 1.5 + b.x) * 16 - 14 * kick;
    const y = b.y + (1 - k) * -1500 + bob;
    const rot = `rotate(${(b.r + Math.sin(t * 1.1 + b.x) * 3).toFixed(2)}deg)`;
    if (b.near) near(b.e, b.x, y, b.near, rot);
    else {
      b.e.style.transform = `translate(-50%,-50%) translate(0,${(y - b.y).toFixed(1)}px) ${rot}`;
      b.sh.style.transform = `translate(-50%,-50%) translate(${(120 - (y - b.y) * 0.35).toFixed(1)}px,${(170 + (y - b.y) * 0.4).toFixed(1)}px)`;
      css(b.sh, 'opacity', (0.75 * clamp(k)).toFixed(3));
    }
    // One close to the lens is there for the title, and gone before any photo is looked at.
    css(b.e, 'opacity', (b.near ? (t < b.until ? 1 - near01 : 0) : 1).toFixed(3));
  }

  // The lights go down on the name.
  for (const e of V.night) {
    css(e, 'opacity', down.toFixed(3));
    show(e, down > 0);
  }
  for (const e of V.day) css(e, 'opacity', (1 - down).toFixed(3));
  const c = t - all.at - 0.5;
  show(V.last, c > 0);
  if (c > 0) V.last.style.transform = `scale(${mix(1.16, 1, 1 - Math.exp(-c * 13)).toFixed(4)})`;
  css(V.last, 'opacity', clamp(c * 10).toFixed(2));
  css($('light'), 'opacity', (1 - down * 0.5).toFixed(3));
  sky3(t, down, u, kick);
}
const nextIsCut = (s) => STOPS[s.k + 1]?.by === 'cut';
function film(p, t) {
  const st = p.stop;
  const s = t - st.at + 0.4;
  const on2 = s > 0 && t < st.until + 0.9;
  show(p.movie, on2);
  if (!on2) return;
  const f = Math.round(Math.min(s, st.hold + 0.8) * 30) / 30;
  if (p.filmed === f) return;
  p.filmed = f;
  p.movieAt(p.movie.getContext('2d'), p.movie.width, p.movie.height, f);
}
function shadeTo(i, tail) {
  const c = V.shade;
  const key = `${i.toFixed(1)},${tail}`;
  if (c.key === key) return;
  c.key = key;
  const g = c.getContext('2d');
  const k = 1 / 8;
  g.setTransform(k, 0, 0, k, -WORLD.x * k, -WORLD.y * k);
  g.clearRect(WORLD.x, WORLD.y, WORLD.w, WORLD.h);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.strokeStyle = '#000';
  // Three widths laid over one another: a hard shadow with a little softness at its edge.
  for (const [w, a] of [[2.02, 0.34], [1.9, 0.5], [1.78, 1]]) {
    g.globalAlpha = a;
    const run = (from, to, width) => {
      if (to <= from) return;
      g.lineWidth = width;
      g.beginPath();
      for (let q = Math.floor(from); q <= to; q += 2) g.lineTo(LINE.pts[q][0] + 92, LINE.pts[q][1] + 124);
      g.stroke();
    };
    run(tail ? tail + 8 : 0, Math.min(i - 40, LINE.N - 8), R * w);
    for (let q = Math.max(0, Math.floor(i - 42)); q < i - 4; q += 4) run(q, q + 4, R * w * girth(i - q));
  }
  g.globalAlpha = 1;
}
/** In the air: a mirror ball's flecks going round, a few small and sharp, fewer large and soft and close by. */
const DEEP = [
  { n: 40, s: [11, 19], long: 1.25, blur: 1.5, a: 0.5, v: 0.85 },
  { n: 15, s: [34, 52], long: 1.35, blur: 7, a: 0.26, v: 1 },
  { n: 6, s: [150, 230], long: 1.3, blur: 15, a: 0.13, v: 1.4 },
];
const FLECKS = (() => {
  const r = rng(77);
  return DEEP.flatMap((k, deep) => {
    const mine = [];
    while (mine.length < k.n) {
      // Of a few places, the one with the most room round it.
      const tries = Array.from({ length: 9 }, () => ({ a: r() * TAU, d: Math.sqrt(0.03 + r() * 1.2) }));
      const room = (q) => Math.min(9, ...mine.map((m) => Math.hypot(m.d * Math.cos(m.a) - q.d * Math.cos(q.a), m.d * Math.sin(m.a) - q.d * Math.sin(q.a))));
      const at = tries.reduce((best, q) => (room(q) > room(best) ? q : best));
      mine.push({ ...at, deep, s: mix(k.s[0], k.s[1], r()), c: r() > 0.55 ? 1 + Math.floor(r() * 3) : 0, p: r() });
    }
    return mine;
  });
})();
const HUES = ['255,246,226', '255,140,196', '134,190,255', '255,208,110'];
const GLINTS = (() => {
  const r = rng(5);
  return Array.from({ length: 46 }, () => ({ i: r(), side: (r() - 0.5) * 1.1, p: r(), s: 0.6 + r() * 0.8 }));
})();
const SPOTS = [];
/** The four corners of a photo as it lies there now, on the screen. */
function corners(p) {
  const a = p.r * RAD;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
    const x = (i * p.w) / 2;
    const y = (j * p.h) / 2;
    return project(p.x + x * Math.cos(a) - y * Math.sin(a), p.y + x * Math.sin(a) + y * Math.cos(a));
  });
}
let BEAM = null;
let STAR = null;
function sky3(t, down, u, kick) {
  const g = air();
  const { W, H } = view;
  const all = stopAt('all');
  if (!BEAM) {
    DEEP.forEach((k) => SPOTS.push(HUES.map((c) => canvas(120, 120, (q) => {
      q.filter = `blur(${k.blur}px)`;
      q.fillStyle = `rgb(${c})`;
      q.beginPath();
      q.roundRect(30, 30, 60, 60, 7);
      q.fill();
    }))));
    BEAM = [1, 2].map((c) => canvas(500, 1100, (q) => {
      q.filter = 'blur(16px)';
      const s = q.createLinearGradient(0, 0, 0, 1060);
      s.addColorStop(0, `rgba(${HUES[c]},.95)`);
      s.addColorStop(0.5, `rgba(${HUES[c]},.4)`);
      s.addColorStop(1, `rgba(${HUES[c]},0)`);
      q.fillStyle = s;
      q.beginPath();
      q.moveTo(236, 0);
      q.lineTo(264, 0);
      q.lineTo(450, 1080);
      q.lineTo(50, 1080);
      q.fill();
    }));
    STAR = canvas(200, 200, (q) => {
      const s = q.createRadialGradient(100, 100, 0, 100, 100, 46);
      s.addColorStop(0, '#fff');
      s.addColorStop(0.25, 'rgba(255,250,240,.6)');
      s.addColorStop(1, 'rgba(255,240,220,0)');
      q.fillStyle = s;
      q.fillRect(0, 0, 200, 200);
      q.filter = 'blur(1.2px)';
      q.fillStyle = '#fff';
      q.beginPath();
      for (let k = 0; k < 8; k++) {
        const r = k % 2 ? 6 : k % 4 ? 52 : 96;
        q.lineTo(100 + Math.sin((k * TAU) / 8) * r, 100 - Math.cos((k * TAU) / 8) * r);
      }
      q.fill();
    });
  }
  const s = t - all.at;
  const falls = (front) => DROP.forEach((d, n) => {
    const e = s - d.at;
    if (e < 0 || d.front !== front) return;
    const size = d.s * u;
    const y = -size * 0.8 + e * d.v * H + 0.012 * H * Math.sin(e * 2.2 + d.sway);
    if (y > H + size) return;
    const x = d.x * W + Math.sin(e * 1.1 + d.sway) * (front ? 14 : 26) * u;
    g.save();
    g.translate(x, y);
    g.rotate(d.spin * 0.7 + Math.sin(e * 1.3 + d.sway) * 0.16);
    g.drawImage(V.drop[n], -size / 2, -size * 0.64, size, size * 1.286);
    g.restore();
  });
  const without = (name) => {
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'destination-out';
    for (const p of V.prints) {
      g.beginPath();
      for (const [x, y] of corners(p)) g.lineTo(x, y);
      g.fill();
    }
    if (name) {
      g.lineCap = g.lineJoin = 'round';
      for (let k = BEGIN + 14; k < LINE.N - 14; k += 40) {
        g.beginPath();
        let q = 1;
        for (let i = k; i <= Math.min(k + 40, LINE.N - 14); i += 5) {
          const at = project(LINE.pts[i][0], LINE.pts[i][1]);
          g.lineTo(at[0], at[1]);
          q = at[2];
        }
        g.lineWidth = R * 1.94 * q;
        g.stroke();
      }
    }
    g.globalCompositeOperation = 'source-over';
  };
  if (down > 0) {
    g.globalCompositeOperation = 'screen';
    // Two beams, swinging over on the bar.
    BEAM.forEach((im, n) => {
      g.save();
      g.globalAlpha = 0.5 * down;
      g.translate(W * (n ? 0.74 : 0.24), -30 * u);
      g.rotate(Math.sin(t * 0.785 + n * 2.4) * 0.34);
      g.drawImage(im, -340 * u, 0, 680 * u, 1300 * u);
      g.restore();
    });
    // The light falls on the wall behind them, never as a haze over the name or a face.
    without(true);
    if (s > 0) {
      falls(false);
      without(false);
    }
    g.globalCompositeOperation = 'screen';
    const turn = (t - all.at) * 0.13;
    // They keep off the name and the photos, so that those stay the picture.
    const keep = [];
    for (let k = BEGIN; k < LINE.N; k += 14) keep.push(project(LINE.pts[k][0], LINE.pts[k][1]));
    const quads = V.prints.map((p) => ({ at: project(p.x, p.y), r: p.w * 0.5 }));
    for (const f of FLECKS) {
      const k = DEEP[f.deep];
      const a = f.a + turn * k.v;
      const x = W * 0.5 + Math.cos(a) * f.d * W * 0.6;
      const y = -H * 0.06 + Math.sin(a) * f.d * W * 0.6;
      const s = f.s * u * 2;
      if (x < -s || x > W + s || y < -s || y > H + s) continue;
      let far = 1e9;
      for (const [X, Y, q] of keep) far = Math.min(far, Math.hypot(X - x, Y - y) - R * q);
      for (const q of quads) far = Math.min(far, Math.hypot(q.at[0] - x, q.at[1] - y) - q.r * q.at[2]);
      const alpha = down * k.a * (0.55 + 0.45 * Math.sin(t * 1.9 + f.p * 20) + 0.3 * kick) * smooth(-s * 0.1, s * 0.4, far);
      if (alpha < 0.01) continue;
      g.save();
      g.globalAlpha = Math.min(1, alpha);
      g.translate(x, y);
      g.rotate(a + 1.57);
      g.drawImage(SPOTS[f.deep][f.c], -s / 2, (-s * k.long) / 2, s, s * k.long);
      g.restore();
    }
    // Where a fleck crosses the foil, it flashes.
    for (const q of GLINTS) {
      const lit = Math.max(0, Math.sin(t * 2.6 + q.p * TAU * 3)) ** 14 * down;
      if (lit < 0.02) continue;
      const k = mix(BEGIN + 20, LINE.N - 20, q.i);
      const p = lineAt(k);
      const [x, y] = project(p.x - p.dy * p.r * q.side, p.y + p.dx * p.r * q.side);
      const s = 150 * q.s * lit ** 0.4 * u;
      g.globalAlpha = lit;
      g.drawImage(STAR, x - s / 2, y - s / 2, s, s);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }
  falls(true);
  // The last one comes right up to the lens, and the round begins again out of its color.
  const left = LENGTH - t;
  if (left < LAST.from) {
    const k = 1 - left / LAST.from;
    const size = mix(0.16, 5.2, k ** 3.2) * W;
    const x = mix(W * 0.7, W * 0.5, smooth(0, 0.8, k));
    const y = mix(-size * 0.7, H * 0.5 + size * 0.06, smooth(0, 0.72, k));
    g.save();
    g.translate(x, y);
    g.rotate(mix(0.3, 0, k));
    const im = V.film.coral0;
    g.drawImage(im, -size / 2, -size * 0.6, size, size * 1.286);
    g.restore();
    const flat = smooth(0.8, 0.97, k);
    if (flat) {
      g.globalAlpha = flat;
      g.fillStyle = rgb(PAPER.a);
      g.fillRect(0, 0, W, H);
      g.globalAlpha = 1;
    }
  } else if (t < 0.4) {
    g.globalAlpha = 1 - smooth(0, 0.4, t);
    g.fillStyle = rgb(PAPER.a);
    g.fillRect(0, 0, W, H);
    g.globalAlpha = 1;
  }
}
begin({
  fonts: ['900 100px Soft', '800 40px Jakarta', '600 40px Caveat'],
  build,
  frame,
  length: () => LENGTH,
});
