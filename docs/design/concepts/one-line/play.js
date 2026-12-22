// One line, drawn by the thing they love. Everything on screen is a function of t: frame(t).
const NS = 'http://www.w3.org/2000/svg';
const $ = (id) => document.getElementById(id);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => {
  const k = clamp((v - a) / (b - a));
  return k * k * (3 - 2 * k);
};
const inOut = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
const outBack = (k) => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;

// ---- The line: "Emma", in one stroke ------------------------------------------------------------
const LETTERS = [
  [900, -2350, 1360, -2260, 1360, -1920],
  [1360, -1650, 1080, -1590, 950, -1720],
  [830, -1840, 700, -1900, 560, -1900],
  [300, -1900, 150, -1720, 150, -1520],
  [150, -1250, 380, -1070, 700, -1060],
  [890, -1050, 890, -870, 720, -870],
  [360, -870, 0, -700, 0, -400],
  [0, -130, 220, 30, 520, 30],
  [900, 30, 1180, -250, 1330, -560],
  ...m(0),
  [3480, 20, 3640, -260, 3760, -560],
  ...m(2430),
  [5930, 20, 6020, -980, 6460, -980],
  [6700, -980, 6840, -760, 6840, -480],
  [6840, -180, 6680, 20, 6460, 20],
  [6240, 20, 6080, -180, 6080, -480],
  [6080, -780, 6240, -980, 6460, -980],
  [6700, -980, 6840, -780, 6840, -480],
  [6840, -140, 6900, 20, 7060, 20],
];
function m(x) {
  return [
    [1450, -810, 1560, -980, 1720, -980],
    [1930, -980, 1900, -560, 1860, -160],
    [1845, 30, 2010, 30, 2010, -140],
    [2010, -560, 2130, -980, 2310, -980],
    [2510, -980, 2480, -560, 2440, -160],
    [2425, 30, 2590, 30, 2590, -140],
    [2590, -560, 2710, -980, 2890, -980],
    [3090, -980, 3040, -560, 3040, -280],
    [3040, -60, 3130, 20, 3240, 20],
  ].map((c) => c.map((v, i) => (i % 2 ? v : v + x)));
}

const STEP = 12;
function buildPath(start, lead, tail) {
  const segs = [lead, ...LETTERS, tail];
  const raw = [];
  let p = start;
  segs.forEach((c, si) => {
    const n = 160;
    for (let i = si ? 1 : 0; i <= n; i++) {
      const u = i / n;
      const q = 1 - u;
      raw.push([
        q ** 3 * p[0] + 3 * q * q * u * c[0] + 3 * q * u * u * c[2] + u ** 3 * c[4],
        q ** 3 * p[1] + 3 * q * q * u * c[1] + 3 * q * u * u * c[3] + u ** 3 * c[5],
        si + u,
      ]);
    }
    p = [c[4], c[5]];
  });
  // Evenly spaced points, so a place on the line is an index.
  const pts = [raw[0]];
  let carry = 0;
  for (let i = 1; i < raw.length; i++) {
    const a = raw[i - 1];
    const b = raw[i];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let at = STEP - carry;
    while (at <= d) {
      const k = at / d;
      pts.push([mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)]);
      at += STEP;
    }
    carry = d - (at - STEP);
  }
  const N = pts.length;
  const dir = pts.map((_, i) => {
    const a = pts[Math.max(0, i - 2)];
    const b = pts[Math.min(N - 1, i + 2)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  });
  // A calmer path for the camera to follow.
  const W = 105;
  const sx = [0];
  const sy = [0];
  for (const q of pts) {
    sx.push(sx.at(-1) + q[0]);
    sy.push(sy.at(-1) + q[1]);
  }
  const calm = pts.map((_, i) => {
    const w = Math.min(W, i, N - 1 - i);
    return [(sx[i + w + 1] - sx[i - w]) / (2 * w + 1), (sy[i + w + 1] - sy[i - w]) / (2 * w + 1)];
  });
  const indexOf = (seg) => {
    let i = pts.findIndex((q) => q[2] >= seg);
    if (i < 0) i = N - 1;
    return i;
  };
  return { pts, dir, calm, N, indexOf };
}
const along = (arr, i) => {
  const a = Math.floor(clamp(i, 0, arr.length - 1));
  const b = Math.min(a + 1, arr.length - 1);
  const k = clamp(i, 0, arr.length - 1) - a;
  return [mix(arr[a][0], arr[b][0], k), mix(arr[a][1], arr[b][1], k)];
};

// ---- The same box in every style ----------------------------------------------------------------
const PRINTS = [
  { id: 'steps', in: 'c1', x: -1170, y: -1000, w: 560, r: -4, age: 'Age 1' },
  { id: 'cake', in: 'c1', x: -470, y: -1130, w: 420, r: 5, age: 'Age 4' },
  { id: 'firstball', in: 'c1', x: -530, y: -690, w: 460, r: -3, age: 'Age 4' },
  { id: 'beach', x: 660, y: -1475, w: 370, r: 5, age: 'Age 2' },
  { id: 'dog', x: 590, y: -420, w: 440, r: -6, age: 'Age 3' },
  {
    id: 'school', in: 'c2', x: 1930, y: -1400, w: 540, r: -4, age: 'Age 5',
    note: 'First day of school. You didn’t look back once. I sat in the car for ten minutes.', by: 'Dad',
  },
  { id: 'team', in: 'c2', x: 2590, y: -1390, w: 560, r: 3, age: 'Age 8' },
  { id: 'bike', x: 2350, y: 440, w: 480, r: 5, age: 'Age 6' },
  { id: 'snow', x: 4080, y: -1500, w: 470, r: -5, age: 'Age 10' },
  { id: 'kick', in: 'c3', x: 3920, y: 800, w: 600, r: -4, age: 'Age 11' },
  { id: 'sunset', in: 'c3', x: 4630, y: 860, w: 500, r: 4, age: 'Age 14' },
  { id: 'friends', in: 'c3', x: 5220, y: 790, w: 460, r: -3, age: 'Age 13' },
  { id: 'stage', in: 'c4', x: 5150, y: -1430, w: 540, r: -4, age: 'Age 15' },
  {
    id: 'car', in: 'c4', x: 5780, y: -1470, w: 530, r: 3, age: 'Age 16',
    note: 'Your first drive alone. I watched the corner long after you turned.', by: 'Mom',
  },
  { id: 'night', in: 'c4', x: 6370, y: -1410, w: 510, r: -4, age: 'Age 17' },
  { id: 'prom', x: 6465, y: -480, w: 470, r: 4, age: 'Age 17' },
  { id: 'camp', x: 6420, y: 520, w: 480, r: -5, age: 'Age 17' },
  { id: 'grad', in: 'grad', x: 7720, y: 740, w: 740, r: 2, age: 'Age 18' },
];
const TITLES = [
  { x: -740, y: -1590, text: 'The early years', sub: 'Ages 0 to 4', in: 'c1' },
  { x: 2270, y: -1830, text: 'School days', sub: 'Ages 5 to 9', in: 'c2' },
  { x: 4590, y: 360, text: 'Growing up', sub: 'Ages 10 to 14', in: 'c3' },
  { x: 5760, y: -1900, text: 'These last years', sub: 'Ages 15 to 18', in: 'c4' },
];
// Each part of the life sits at its own angle, so the camera rolls as it arrives.
const TURN = { c1: [-800, -1090, -7], c2: [2280, -1500, 7], c3: [4590, 700, -6], c4: [5760, -1560, 8], grad: [7720, 740, -9] };
function turned(o, group = o.in) {
  const c = TURN[group];
  if (!c) return o;
  const a = (c[2] * Math.PI) / 180;
  const dx = o.x - c[0];
  const dy = o.y - c[1];
  return { ...o, x: c[0] + dx * Math.cos(a) - dy * Math.sin(a), y: c[1] + dx * Math.sin(a) + dy * Math.cos(a), r: (o.r || 0) + c[2] };
}
const PLACED = PRINTS.map((p) => turned(p));

// Where the camera stops: how the shot is framed (w is how much of the world is across the screen),
// how long it holds, how long it takes to get there, and how far along the line the runner is.
function stopsFor(style) {
  // close: how much of the picture's width fills the screen. Under 1, we are inside the picture.
  const on = (id, close, extra = {}) => {
    const p = PLACED.find((q) => q.id === id);
    const a = (p.r * Math.PI) / 180;
    const up = close < 1.3 ? p.w * 0.055 : 0;
    return { print: id, x: p.x + Math.sin(a) * up, y: p.y - Math.cos(a) * up, w: p.w * close, rot: -p.r, tilt: 0, ...extra };
  };
  const part = (id, dy, w, extra) => {
    const c = TURN[id];
    const a = (c[2] * Math.PI) / 180;
    return { id, x: c[0] - Math.sin(a) * dy, y: c[1] + Math.cos(a) * dy, w, rot: -c[2] + 1.5, tilt: 20, ...extra };
  };
  return [
    { id: 'open', ...style.open, seg: 0, hold: 3.4, go: 0 },
    part('c1', 30, 2380, { seg: 7.4, hold: 1.6, go: style.first }),
    on('steps', 1.62, { seg: 7.4, hold: 2.6, go: 1.3 }),
    on('cake', 0.93, { seg: 7.4, hold: 2.3, go: 1.3 }),
    part('c2', 0, 2260, { seg: 14, hold: 1.5, go: 4.6 }),
    on('school', 1.75, { seg: 14, hold: 6.4, go: 1.3, flip: true }),
    on('team', 1.64, { seg: 14, hold: 2.2, go: 1.2 }),
    part('c3', 0, 2300, { seg: 23.6, hold: 1.5, go: 4.3 }),
    on('kick', 0.95, { seg: 23.6, hold: 2.6, go: 1.3 }),
    on('sunset', 0.95, { seg: 23.6, hold: 2.5, go: 1.5 }),
    part('c4', 0, 2360, { seg: 30.2, hold: 1.5, go: 3.8 }),
    on('stage', 0.95, { seg: 30.2, hold: 2.5, go: 1.3 }),
    on('car', 1.75, { seg: 30.2, hold: 6.2, go: 1.4, flip: true }),
    on('grad', 1.62, { seg: 35.13, hold: 3.6, go: 4.2 }),
    { id: 'end', ...style.end, seg: 99, hold: 1.6, go: 2.4 },
    { id: 'all', ...style.all, seg: 99, hold: 8, go: 5, reveal: true },
  ];
}

// ---- Styles -------------------------------------------------------------------------------------
const STYLES = {
  soccer: {
    name: 'Soccer',
    start: [-2330, -760],
    lead: [-2330, -1700, -1250, -2350, 100, -2350],
    tail: [7500, 20, 8200, -700, 9270, -700],
    open: { x: -1960, y: -520, w: 1720, rot: 6, tilt: 32 },
    end: { x: 8900, y: -700, w: 1750, rot: -5, tilt: 26 },
    all: { x: 3330, y: -330, w: 11900, rot: 0, tilt: 27 },
    first: 4.8,
    follow: 3000,
    last: 'Class of 2026',
  },
  guitar: {
    name: 'Guitar',
    start: [-1500, -1550],
    lead: [-1180, -2100, -600, -2350, 100, -2350],
    tail: [7500, 20, 7900, -480, 8900, -480],
    // Close on the strings, the neck running off to the right.
    open: { x: -2154, y: -206, w: 2050, rot: 47, tilt: 24 },
    end: { x: 8450, y: -420, w: 1800, rot: 3, tilt: 20 },
    all: { x: 3060, y: -330, w: 12100, rot: 0, tilt: 24 },
    first: 6,
    follow: 3000,
    last: 'Class of 2026',
  },
};

// ---- Drawings: strokes in a 400 by 400 box ------------------------------------------------------
const DRAW = {
  jersey: ['M112,62 L38,112 L78,186 L112,166 L112,344 L288,344 L288,166 L322,186 L362,112 L288,62 C264,100 136,100 112,62 Z', 'M166,196 L238,196 L190,304'],
  trophy: ['M128,58 L272,58 C272,172 246,216 200,224 C154,216 128,172 128,58 Z', 'M128,86 C66,80 66,170 144,176', 'M272,86 C334,80 334,170 256,176', 'M200,224 L200,278', 'M156,322 C158,292 180,278 200,278 C220,278 242,292 244,322 Z', 'M136,322 L264,322 L264,350 L136,350 Z', 'M200,92 L211,122 L243,122 L217,141 L227,172 L200,153 L173,172 L183,141 L157,122 L189,122 Z'],
  whistle: ['M62,150 L250,150 A82,82 0 1 1 160,226 L62,214 Z', 'M242,196 a34,34 0 1 1 -1,0', 'M120,150 L120,118 L160,118 L160,150', 'M306,100 L334,62', 'M344,140 L388,120', 'M262,86 L266,42'],
  boot: ['M66,112 L150,100 C166,152 206,180 296,196 C346,206 358,246 346,270 L78,270 C56,226 56,160 66,112 Z', 'M100,270 L100,300 M150,270 L150,300 M252,270 L252,300 M308,270 L308,300', 'M164,146 L198,130 M186,170 L218,152 M214,186 L242,166', 'M70,206 C120,216 160,232 186,268'],
  ex: ['M40,40 L160,160 M160,40 L40,160'],
  oh: ['M100,34 a66,66 0 1 1 -1,0'],
  run: ['M20,240 C60,60 200,40 330,110', 'M284,64 L336,113 L272,142'],
  star: ['M200,40 L243,152 L362,158 L269,233 L301,348 L200,282 L99,348 L131,233 L38,158 L157,152 Z'],
  notes: ['M150,300 L150,92 L310,58 L310,262', 'M150,136 L310,102'],
  clef: ['M206,236 C172,238 164,196 198,186 C246,174 274,224 244,258 C206,300 136,276 132,210 C128,140 236,112 236,46 C236,6 202,2 192,52 C180,112 224,296 222,344 C220,388 166,384 164,350'],
  mic: ['M148,120 a52,56 0 1 1 104,0 a52,56 0 1 1 -104,0', 'M150,104 L250,104 M150,136 L250,136 M176,68 L176,172 M224,68 L224,172', 'M152,176 L248,176 L228,350 L172,350 Z', 'M282,70 C306,100 306,140 282,170', 'M312,46 C350,90 350,150 312,194', 'M118,70 C94,100 94,140 118,170', 'M88,46 C50,90 50,150 88,194'],
  phones: ['M82,250 C70,70 330,70 318,250', 'M62,236 L112,226 L126,326 L78,336 C48,320 42,262 62,236 Z', 'M338,236 L288,226 L274,326 L322,336 C352,320 358,262 338,236 Z'],
  tape: ['M40,100 L360,100 L360,310 L40,310 Z', 'M70,128 L330,128 L330,236 L70,236 Z', 'M138,182 a28,28 0 1 1 -1,0', 'M262,182 a28,28 0 1 1 -1,0', 'M166,210 L234,210', 'M96,310 L122,266 L278,266 L304,310'],
};
const DOODLES = {
  soccer: [
    ['ex', -1590, -1330, 170, -8, 'c1'], ['oh', 40, -1120, 190, 0, 'c1'], ['run', -1640, -760, 330, 20, 'c1'], ['ex', -100, -1370, 150, 10, 'c1'],
    ['jersey', 3220, -1500, 480, 9, 'c2'], ['ex', 1430, -1700, 160, 10, 'c2'], ['oh', 1470, -1330, 150, 0, 'c2'],
    ['whistle', 3330, 560, 420, -10, 'c3'], ['boot', 5800, 700, 460, 8, 'c3'], ['run', 3400, 1080, 300, -10, 'c3'],
    ['trophy', 7010, -1480, 540, 7, 'c4'], ['ex', 4690, -1840, 170, 12, 'c4'], ['star', 4650, -1300, 190, -12, 'c4'],
    ['star', 7160, 480, 230, -14, 'grad'], ['star', 8290, 560, 280, 12, 'grad'], ['star', 8240, 1000, 160, 30, 'grad'],
  ],
  guitar: [
    ['clef', 10, -1290, 430, 6, 'c1'], ['notes', -1620, -760, 270, -8, 'c1'],
    ['tape', 3240, -1440, 500, 8, 'c2'], ['notes', 1440, -1560, 280, 8, 'c2'],
    ['phones', 3300, 700, 540, -8, 'c3'], ['notes', 5760, 680, 340, 10, 'c3'],
    ['mic', 7030, -1490, 560, 14, 'c4'], ['notes', 4680, -1780, 280, -8, 'c4'], ['star', 4650, -1300, 170, -12, 'c4'],
    ['star', 7160, 480, 220, -14, 'grad'], ['star', 8290, 540, 260, 12, 'grad'], ['notes', 8260, 980, 240, 8, 'grad'],
  ],
};

// ---- Building a style's world -------------------------------------------------------------------
const PIECE = 72;
const HUM = 78;
const B = { x: -6200, y: -6200, w: 18800, h: 12400 };
let S = null;

function el(name, attrs, parent) {
  const e = document.createElementNS(NS, name);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  parent?.appendChild(e);
  return e;
}
function div(cls, parent, css = {}) {
  const e = document.createElement('div');
  e.className = cls;
  Object.assign(e.style, css);
  parent.appendChild(e);
  return e;
}
function tile(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'));
  return c.toDataURL('image/png');
}
/** Draws something wrapped at the edges, so the tile repeats without a seam. */
function wrap(w, h, x, y, fn) {
  for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) fn(x + dx, y + dy);
}
const poly = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');

const TEX = {};
function textures() {
  const r = rng(4);
  TEX.grass = tile(512, 512, (g) => {
    g.lineCap = 'round';
    for (let i = 0; i < 9000; i++) {
      const x = r() * 512;
      const y = r() * 512;
      const a = -Math.PI / 2 + (r() - 0.5) * 1.5;
      const l = 6 + r() * 13;
      g.strokeStyle = r() > 0.5 ? `rgba(190,235,120,${0.05 + r() * 0.13})` : `rgba(5,45,18,${0.08 + r() * 0.2})`;
      g.lineWidth = 1 + r() * 1.5;
      wrap(512, 512, x, y, (px, py) => {
        if (px < -20 || py < -20 || px > 532 || py > 532) return;
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l);
        g.stroke();
      });
    }
  });
  const soft = (light, dark, n, size) =>
    tile(1024, 1024, (g) => {
      for (let i = 0; i < n; i++) {
        const x = r() * 1024;
        const y = r() * 1024;
        const s = size * (0.4 + r());
        const col = r() > 0.5 ? light : dark;
        wrap(1024, 1024, x, y, (px, py) => {
          const f = g.createRadialGradient(px, py, 0, px, py, s);
          f.addColorStop(0, col);
          f.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = f;
          g.fillRect(px - s, py - s, s * 2, s * 2);
        });
      }
    });
  TEX.mottle = soft('rgba(170,220,90,.13)', 'rgba(0,40,20,.16)', 60, 190);
  TEX.chalk = tile(256, 256, (g) => {
    g.fillStyle = 'rgba(255,255,248,.95)';
    g.fillRect(0, 0, 256, 256);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = `rgba(0,0,0,${0.1 + r() * 0.42})`;
      const x = r() * 256;
      const y = r() * 256;
      wrap(256, 256, x, y, (px, py) => g.fillRect(px, py, 1 + r() * 2.4, 2 + r() * 7));
    }
  });
  TEX.crowd = tile(480, 480, (g) => {
    g.fillStyle = '#1d2430';
    g.fillRect(0, 0, 480, 480);
    const cols = ['#e8e2d4', '#f1b833', '#c4483e', '#3a5a94', '#8a93a0', '#d8a27a', '#2b3a63', '#f1b833'];
    for (let y = 0; y < 8; y++) {
      g.fillStyle = 'rgba(255,255,255,.045)';
      g.fillRect(0, y * 60 + 50, 480, 6);
      for (let x = 0; x < 10; x++) {
        if (r() < 0.1) continue;
        const cx = x * 48 + 24 + (r() - 0.5) * 12;
        const cy = y * 60 + 26 + (r() - 0.5) * 8;
        g.fillStyle = cols[Math.floor(r() * cols.length)];
        g.beginPath();
        g.ellipse(cx, cy + 9, 18, 13, 0, 0, 7);
        g.fill();
        g.fillStyle = ['#7a5038', '#e2ad86', '#3a261c', '#c78a5e'][Math.floor(r() * 4)];
        g.beginPath();
        g.arc(cx, cy - 4, 10, 0, 7);
        g.fill();
      }
    }
  });
  TEX.boards = tile(1600, 1200, (g) => {
    g.fillStyle = '#20151f';
    g.fillRect(0, 0, 1600, 1200);
    for (let k = 0; k < 6; k++) {
      const y = k * 200;
      g.fillStyle = `rgba(${90 + r() * 50},${45 + r() * 25},${50 + r() * 20},${0.1 + r() * 0.16})`;
      g.fillRect(0, y, 1600, 200);
      for (let i = 0; i < 60; i++) {
        const yy = y + 6 + r() * 188;
        g.strokeStyle = r() > 0.5 ? `rgba(255,190,150,${r() * 0.05})` : `rgba(0,0,0,${r() * 0.2})`;
        g.lineWidth = 1 + r() * 2;
        g.beginPath();
        const a = r() * 7;
        for (let x = 0; x <= 1600; x += 80) g.lineTo(x, yy + Math.sin((x / 1600) * Math.PI * 2 + a) * 5);
        g.stroke();
      }
      g.fillStyle = 'rgba(0,0,0,.6)';
      g.fillRect(0, y - 3, 1600, 6);
      g.fillStyle = 'rgba(255,200,160,.07)';
      g.fillRect(0, y + 3, 1600, 2);
      g.fillStyle = 'rgba(0,0,0,.55)';
      g.fillRect((k * 613) % 1600, y, 5, 200);
    }
  });
}

function build(name) {
  const style = STYLES[name];
  const world = $('world');
  world.textContent = '';
  document.body.dataset.style = name;
  const path = buildPath(style.start, style.lead, style.tail);
  const stops = stopsFor(style);
  let t = 0;
  for (const s of stops) {
    s.i = Math.min(path.indexOf(s.seg), path.N - 1);
    s.leave = t;
    s.at = t + s.go;
    t = s.at + s.hold;
    s.until = t;
  }
  const when = (id) => stops.find((s) => s.id === id || s.print === id)?.at;
  S = { name, style, path, stops, duration: t, when, prints: [], doodles: [], titles: [] };

  if (name === 'soccer') pitch(world);
  else floor(world);

  // Many small layers instead of one huge one, so only the piece being drawn is redrawn.
  const layer = (cls = '', k = 1) => {
    const e = el('svg', { class: `ink ${cls}`, width: 1, height: 1 }, world);
    if (k === 1) return e;
    e.style.transform = `scale(${k}) translateZ(0)`;
    return el('g', { transform: `scale(${1 / k})` }, e);
  };
  const defs = el('defs', {}, layer());
  const chalk = el('pattern', { id: 'chalk', width: 256, height: 256, patternUnits: 'userSpaceOnUse' }, defs);
  el('image', { href: TEX.chalk, width: 256, height: 256 }, chalk);
  S.pieces = [];
  if (name === 'soccer') {
    markings(layer);
    for (let a = 0; a < path.N - 1; a += PIECE) {
      const b = Math.min(path.N - 1, a + PIECE);
      const g = layer('piece', 2);
      const d = poly(path.pts.slice(a, b + 1));
      S.pieces.push({ a, b, g, paths: [el('path', { d, class: 'line-under' }, g), el('path', { d, class: 'line' }, g)].map((e) => ({ e, len: (b - a) * STEP, at: (i) => (i - a) * STEP })) });
    }
    const goal = layer();
    S.net = el('path', { class: 'net' }, goal);
    el('path', { d: 'M9010,-1130 L9010,-270', class: 'post' }, goal);
  } else {
    guitar(layer('guitar'), layer('neck'), style);
    S.strings = [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map((k) => ({ k, w: 13.6 - (k + 2.5) * 1.6, pts: path.pts.map((p, i) => [p[0] - path.dir[i][1] * k * 21, p[1] + path.dir[i][0] * k * 21]) }));
    const notes = beads(path);
    for (let a = 0; a < path.N - 1; a += PIECE) {
      const b = Math.min(path.N - 1, a + PIECE);
      const g = layer('piece', 2);
      const paths = [];
      for (const cls of ['string-glow', 'string']) {
        for (const s of S.strings) {
          const pts = s.pts.slice(a, b + 1);
          const len = [0];
          for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
          const glow = cls === 'string-glow';
          const at = (i) => len[Math.round(clamp(i - a, 0, b - a))];
          paths.push({ e: el('path', { d: poly(pts), class: cls, 'stroke-width': s.w * (glow ? 2.5 : 1) }, g), len: len.at(-1), at, back: glow ? 0 : HUM });
        }
      }
      const own = notes.filter((n) => n.i >= a && n.i < b);
      const g2 = own.length ? layer('', 2) : null;
      for (const n of own) {
        n.g = el('g', { class: 'bead' }, g2);
        el('path', { d: n.d }, n.g);
      }
      S.pieces.push({ a, b, g, paths, notes: own });
    }
    const hum = layer();
    for (const s of S.strings) s.hum = el('path', { class: 'string', 'stroke-width': s.w }, hum);
    S.bars = el('path', { d: 'M8830,-560 L8830,-400 M8885,-560 L8885,-400', class: 'bars' }, layer());
    S.vinyl = vinyl(layer());
  }

  for (const [kind, x0, y0, size, r0, stop] of DOODLES[name]) {
    const { x, y, r: rot } = turned({ x: x0, y: y0, r: r0 }, stop);
    const g = layer(`doodle doodle--${kind}`);
    const paths = DRAW[kind].map((d) => el('path', { d, pathLength: 1 }, g));
    if (kind === 'notes') {
      for (const [cx, cy] of [[122, 304], [282, 266]]) paths.push(el('ellipse', { cx, cy, rx: 36, ry: 25, transform: `rotate(-20 ${cx} ${cy})`, class: 'head' }, g));
    }
    S.doodles.push({ kind, g, paths, at: when(stop) - 0.7 + ((x0 * 7) % 10) / 14, base: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${rot}deg) scale(${size / 400}) translate(-200px,-200px)` });
  }

  // Words on the ground.
  for (const w of TITLES) {
    const at = turned(w);
    const e = div('title', world, { left: `${at.x}px`, top: `${at.y}px`, rotate: `${at.r}deg` });
    e.innerHTML = `<b>${[...w.text].map((ch) => `<i>${ch === ' ' ? '&nbsp;' : ch}</i>`).join('')}</b><span>${name === 'guitar' ? `Track ${TITLES.indexOf(w) + 1} · ` : ''}${w.sub}</span>`;
    S.titles.push({ e, chars: [...e.querySelectorAll('i')], sub: e.querySelector('span'), at: when(w.in) - 0.8 });
  }
  const open = div('title title--open', world);
  open.innerHTML = name === 'soccer' ? '<b>Eighteen</b><b>seasons</b>' : '<b>Eighteen years,</b><b>one song</b>';
  const o = name === 'soccer' ? [-1900, -290, -6] : [-1630, -276, -47];
  open.style.left = `${o[0]}px`;
  open.style.top = `${o[1]}px`;
  open.style.rotate = `${o[2]}deg`;
  S.open = open;
  S.last = div('title title--last', world, { left: '3420px', top: '1690px' });
  S.last.innerHTML = `<b>${style.last}</b>`;

  // The photos.
  for (const p of PLACED) {
    const e = div('print', world, { left: `${p.x}px`, top: `${p.y}px`, width: `${p.w}px` });
    e.innerHTML = `<div class="card"><div class="face"><div class="pic"><img alt="" src="${PHOTOS[p.id]}"></div><div class="foot"><em>${name === 'soccer' ? 'EMMA' : 'Emma'}</em><span>${p.age}</span></div></div>${p.note ? `<div class="face back"><p>${p.note}</p><small>${p.by}</small></div>` : ''}</div><div class="tape"></div>`;
    e.style.setProperty('--u', `${p.w / 430}px`);
    const stop = stops.find((s) => s.print === p.id);
    // With its part of the life, or as the line goes by.
    const land = p.in ? when(p.in) - 1.15 + (PLACED.indexOf(p) % 3) * 0.24 : passes(p) - 0.15;
    S.prints.push({ ...p, e, card: e.firstChild, img: e.querySelector('img'), stop, land });
  }

  // The runner.
  const run = div('runner', world);
  if (name === 'soccer') {
    run.innerHTML = '<div class="ball-shadow"></div><svg class="ball" viewBox="-110 -110 220 220"><defs><radialGradient id="bl" cx="36%" cy="30%" r="78%"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#eeeceb"/><stop offset="1" stop-color="#8f8d96"/></radialGradient><radialGradient id="bs" cx="34%" cy="28%" r="82%"><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#0a0a1c" stop-opacity=".55"/></radialGradient></defs><circle r="100" fill="url(#bl)"/><path id="seams" fill="none" stroke="#55565f" stroke-width="3.4"/><path id="pents" fill="#22232b" stroke="#22232b" stroke-width="3" stroke-linejoin="round"/><circle r="100" fill="url(#bs)"/><ellipse cx="-36" cy="-46" rx="26" ry="17" fill="#fff" opacity=".6" transform="rotate(-38 -36 -46)"/></svg>';
    S.spin = spins(path);
  } else {
    run.innerHTML = '<div class="pick-glow"></div><svg class="pick" viewBox="-100 -110 200 220"><defs><linearGradient id="pk" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffb18c"/><stop offset=".45" stop-color="#ff6b4a"/><stop offset="1" stop-color="#b62d2a"/></linearGradient></defs><path d="M-74,-66 C-40,-96 40,-96 74,-66 C90,-50 46,56 12,92 C5,100 -5,100 -12,92 C-46,56 -90,-50 -74,-66 Z" fill="url(#pk)" stroke="#ffd9c4" stroke-width="4"/><path d="M-52,-58 C-24,-76 22,-76 44,-62" fill="none" stroke="#fff" stroke-opacity=".65" stroke-width="8" stroke-linecap="round"/></svg>';
  }
  S.runner = run;
}

/** When the runner is nearest to a place. */
function passes(p) {
  let best = 0;
  let near = 1e9;
  S.path.pts.forEach((q, i) => {
    const d = Math.hypot(q[0] - p.x, q[1] - p.y);
    if (d < near) [near, best] = [d, i];
  });
  for (let t = 0; t < S.duration; t += 0.04) if (cameraAt(t).i >= best) return t;
  return S.duration;
}

/** Something huge, built small and enlarged: the browser keeps it at its built size. */
function big(cls, world, x, y, w, h, k, css) {
  const e = div(`big ${cls}`, world, { left: `${x}px`, top: `${y}px`, width: `${w / k}px`, height: `${h / k}px`, ...css });
  e.style.setProperty('--k', k);
  return e;
}
/** The close-up surface: a patch that travels with the camera in whole tiles, so it never seems to move. */
function detail(world, image, tw, th, nx, ny, k) {
  S.near = { tw, th, w: tw * nx, h: th * ny, e: big('near', world, 0, 0, tw * nx, th * ny, k, { background: `url(${image}) 0 0/${tw / k}px ${th / k}px` }) };
}
function pitch(world) {
  big('ground', world, B.x, B.y, B.w, B.h, 5, { background: `url(${TEX.mottle}) 0 0/580px 580px, repeating-linear-gradient(90deg,#4f9a3f 0 122px,#428a37 122px 244px)` });
  detail(world, TEX.grass, 640, 640, 9, 8, 1.25);
  // The stands, all around, falling into evening.
  const L = -3350, R = 9750, T = -3750, D = 2750;
  const stand = (x, y, w, h, side) => big('stand', world, x, y, w, h, 3, { background: `linear-gradient(to ${side}, rgba(6,9,18,.86), rgba(6,9,18,0)), url(${TEX.crowd}) 0 0/160px 160px` });
  stand(B.x, B.y, B.w, T - B.y, 'bottom');
  stand(B.x, D, B.w, B.y + B.h - D, 'top');
  stand(B.x, T, L - B.x, D - T, 'right');
  stand(R, T, B.x + B.w - R, D - T, 'left');
  big('board', world, L, T, R - L, D - T, 5);
}
function markings(layer) {
  const add = (d) => el('path', { d }, layer('marks', 2));
  const box = (x0, y0, x1, y1) => {
    add(`M${x0},${y0} L${x1},${y0}`);
    add(`M${x1},${y0} L${x1},${y1}`);
    add(`M${x1},${y1} L${x0},${y1}`);
  };
  box(-2900, -3350, 9000, 2350);
  add('M-2900,2350 L-2900,-3350');
  add('M3050,-3350 L3050,2350');
  add('M3950,-500 A900,900 0 1 1 3949,-501');
  box(-2900, -1900, -1150, 900);
  box(9000, -2100, 7300, 700);
  box(-2900, -1150, -2330, 150);
  box(9000, -1350, 8430, -50);
  for (const [x, y, sx, sy] of [[-2900, -3350, 1, 1], [9000, -3350, -1, 1], [-2900, 2350, 1, -1], [9000, 2350, -1, -1]])
    add(`M${x + 150 * sx},${y} A150,150 0 0 ${sx * sy > 0 ? 1 : 0} ${x},${y + 150 * sy}`);
}
function netPath(push) {
  // The goal seen from above: a net behind the line, pushed out where the ball hits it.
  let d = '';
  const bulge = (x, y) => {
    const f = Math.exp(-(((y + 700) / 190) ** 2)) * clamp((x - 9010) / 330);
    return x + f * push;
  };
  for (let i = 0; i <= 17; i++) {
    const y = -1110 + (i * 820) / 17;
    d += `M9010,${y}`;
    for (let k = 1; k <= 7; k++) d += `L${bulge(9010 + k * 47, y).toFixed(1)},${y}`;
  }
  for (let k = 1; k <= 7; k++) {
    for (let i = 0; i <= 34; i++) {
      const y = -1110 + (i * 820) / 34;
      d += `${i ? 'L' : 'M'}${bulge(9010 + k * 47, y).toFixed(1)},${y.toFixed(1)}`;
    }
  }
  return d;
}

function floor(world) {
  big('ground', world, B.x, B.y, B.w, B.h, 5, { background: `url(${TEX.boards}) 0 0/480px 360px` });
  detail(world, TEX.boards, 2400, 1800, 3, 3, 1.5);
  S.pools = [[-830, -1100, 1700, 'c1'], [2290, -1480, 1650, 'c2'], [4590, 660, 1700, 'c3'], [5760, -1550, 1750, 'c4'], [7720, 640, 1350, 'grad'], [-2300, -100, 2100, 'open']].map(([x, y, r, id]) => ({
    at: S.when(id) - 1.1,
    e: big('pool', world, x - r, y - r * 0.8, r * 2, r * 1.6, 8),
  }));
}
function guitar(g, neck, style) {
  for (const e of [g, neck]) e.style.transform = `translate(${style.start[0]}px,${style.start[1]}px) rotate(30deg) translateZ(0)`;
  const defs = el('defs', {}, g);
  defs.innerHTML = `
    <radialGradient id="top" cx="50%" cy="52%" r="62%"><stop offset="0" stop-color="#ffc268"/><stop offset=".5" stop-color="#ec8f35"/><stop offset=".82" stop-color="#96391a"/><stop offset="1" stop-color="#34110d"/></radialGradient>
    <linearGradient id="neck" x1="0" x2="1"><stop offset="0" stop-color="#1c0f0d"/><stop offset=".5" stop-color="#4a2a20"/><stop offset="1" stop-color="#1c0f0d"/></linearGradient>
    <linearGradient id="gold" x1="0" x2="1"><stop offset="0" stop-color="#ffe9b0"/><stop offset="1" stop-color="#b87a2c"/></linearGradient>`;
  // Drawn upright, the head at the top where the strings leave it. y runs down the neck.
  const body = 'M0,1560 C-150,1540 -330,1590 -440,1740 C-520,1860 -470,2010 -430,2090 C-410,2150 -440,2200 -520,2290 C-660,2450 -640,2760 -450,2890 C-300,2985 -120,2990 0,2985 C120,2990 300,2985 450,2890 C640,2760 660,2450 520,2290 C440,2200 410,2150 430,2090 C470,2010 520,1860 440,1740 C330,1590 150,1540 0,1560 Z';
  el('path', { d: body, fill: 'rgba(0,0,0,.55)', transform: 'translate(50 70)', filter: 'blur(28px)' }, g);
  el('path', { d: body, fill: 'url(#top)', stroke: '#1d0907', 'stroke-width': 26 }, g);
  el('path', { d: body, fill: 'none', stroke: '#f6dfae', 'stroke-width': 9, transform: 'translate(0 70) scale(.955 .97)' }, g);
  const r = rng(9);
  for (let i = -20; i < 21; i++) el('path', { d: `M${i * 27 + r() * 8},1650 C${i * 27 - 9},2000 ${i * 27 + 14},2500 ${i * 27},2900`, stroke: '#5a2210', 'stroke-opacity': 0.09 + r() * 0.08, 'stroke-width': 3, fill: 'none' }, g);
  el('circle', { cx: 0, cy: 2100, r: 176, fill: 'none', stroke: '#2c0f0b', 'stroke-width': 44 }, g);
  el('circle', { cx: 0, cy: 2100, r: 176, fill: 'none', stroke: '#f6dfae', 'stroke-width': 30, 'stroke-dasharray': '10 17' }, g);
  el('circle', { cx: 0, cy: 2100, r: 146, fill: '#120707' }, g);
  el('path', { d: 'M150,2220 C330,2230 370,2400 290,2560 C230,2600 150,2500 130,2300 Z', fill: '#2a0f10', opacity: 0.88 }, g);
  el('rect', { x: -170, y: 2600, width: 340, height: 74, rx: 20, fill: '#2a120e' }, g);
  el('rect', { x: -100, y: 2616, width: 200, height: 13, rx: 6, fill: '#f8ecd2' }, g);
  el('path', { d: 'M-64,300 L64,300 L82,2060 L-82,2060 Z', fill: 'url(#neck)' }, g);
  for (let i = 1; i <= 19; i++) {
    const yy = 300 + 1950 * (1 - 2 ** (-i / 12)) * 1.02;
    const w = 64 + ((yy - 300) / 1760) * 18;
    el('path', { d: `M${-w},${yy} L${w},${yy}`, stroke: '#e6c88d', 'stroke-width': 7 }, g);
    if ([3, 5, 7, 9, 12, 15].includes(i)) {
      const y0 = 300 + 1950 * (1 - 2 ** (-(i - 0.5) / 12)) * 1.02;
      for (const x2 of i === 12 ? [-30, 30] : [0]) el('circle', { cx: x2, cy: y0, r: 11, fill: '#f8ecd2' }, g);
    }
  }
  el('path', { d: 'M-66,310 L-104,250 L-112,-40 C-60,-84 60,-84 112,-40 L104,250 L66,310 Z', fill: '#321610', stroke: '#160806', 'stroke-width': 10 }, g);
  el('rect', { x: -66, y: 292, width: 132, height: 18, rx: 5, fill: '#f8ecd2' }, g);
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
    el('rect', { x: s > 0 ? 104 : -164, y: 20 + i * 86, width: 60, height: 38, rx: 16, fill: 'url(#gold)' }, g);
    el('circle', { cx: s * 74, cy: 39 + i * 86, r: 15, fill: 'url(#gold)' }, g);
  }
  S.neck = [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map((k) => ({ k, e: el('path', { class: 'string', 'stroke-width': 9 - (k + 2.5) }, neck) }));
}
function vinyl(svg) {
  const o = svg;
  const g = el('g', {}, o);
  el('circle', { r: 235, fill: '#0b090d', stroke: '#322a34', 'stroke-width': 5 }, g);
  for (let i = 0; i < 9; i++) el('circle', { r: 104 + i * 14, fill: 'none', stroke: '#3a323e', 'stroke-width': 2 }, g);
  el('path', { d: 'M0,0 L70,-222 A233,233 0 0 1 150,-178 Z M0,0 L-70,222 A233,233 0 0 1 -150,178 Z', fill: '#fff', opacity: 0.09 }, o);
  el('circle', { r: 86, fill: '#ff6b4a' }, g);
  el('circle', { r: 10, fill: '#140c12' }, g);
  const tx = el('text', { y: -34, class: 'label' }, g);
  tx.textContent = 'SIDE ONE';
  const t2 = el('text', { y: 54, class: 'label' }, g);
  t2.textContent = 'FOR EMMA';
  return { o, g, at: S.when('c1') - 1.2 };
}
function beads(path) {
  // Notes that rise off the strings as the pick goes by.
  const r = rng(21);
  const out = [];
  for (let i = 90; i < path.N - 60; i += 47) {
    const side = r() > 0.5 ? 1 : -1;
    const p = path.pts[i];
    const d = path.dir[i];
    const off = side * (120 + r() * 70);
    const x = p[0] - d[1] * off;
    const y = p[1] + d[0] * off;
    if (PLACED.some((q) => Math.abs(q.x - x) < q.w * 0.66 && Math.abs(q.y - y) < q.w * 0.55)) continue;
    if (path.pts.some((q, k) => Math.abs(k - i) > 25 && Math.hypot(q[0] - x, q[1] - y) < 105)) continue;
    const flag = r() > 0.5 ? ' C34,-62 66,-60 58,-22' : '';
    out.push({ i, x, y, s: 0.8 + r() * 0.5, rot: (r() - 0.5) * 34, d: `M-20,26 a26,18 -20 1 0 48,-14 a26,18 -20 1 0 -48,14 Z M27,14 L27,-92${flag}` });
  }
  return out;
}

// ---- The ball -----------------------------------------------------------------------------------
const PHI = (1 + Math.sqrt(5)) / 2;
const ICO = [];
for (const a of [-1, 1]) for (const b of [-PHI, PHI]) ICO.push([0, a, b], [a, b, 0], [b, 0, a]);
const norm = (v) => {
  const l = Math.hypot(...v);
  return v.map((q) => q / l);
};
const V = ICO.map(norm);
const PENT = V.map((v, i) => {
  const near = V.map((u, j) => [j, Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2])]).filter(([j, d]) => j !== i && d < 1.2).map(([j]) => j);
  const ax = norm(Math.abs(v[2]) < 0.9 ? [v[1], -v[0], 0] : [0, v[2], -v[1]]);
  const ay = [v[1] * ax[2] - v[2] * ax[1], v[2] * ax[0] - v[0] * ax[2], v[0] * ax[1] - v[1] * ax[0]];
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  near.sort((a, b) => Math.atan2(dot(V[a], ay), dot(V[a], ax)) - Math.atan2(dot(V[b], ay), dot(V[b], ax)));
  return near.map((j) => norm([0, 1, 2].map((k) => (2 * v[k] + V[j][k]) / 3)));
});
const SEAM = [];
V.forEach((v, i) => {
  V.forEach((u, j) => {
    if (j > i && Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]) < 1.2) SEAM.push([norm([0, 1, 2].map((k) => (2 * v[k] + u[k]) / 3)), norm([0, 1, 2].map((k) => (v[k] + 2 * u[k]) / 3))]);
  });
});
const RADIUS = 78;
function spins(path) {
  let R = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const out = [];
  const th = STEP / RADIUS;
  const c = Math.cos(th);
  const s = Math.sin(th);
  for (let i = 0; i < path.N; i++) {
    out.push(R);
    const [dx, dy] = path.dir[i];
    const a = [-dy, dx, 0];
    R = R.map((v) => {
      const k = (a[0] * v[0] + a[1] * v[1]) * (1 - c);
      return [v[0] * c + a[1] * v[2] * s + a[0] * k, v[1] * c - a[0] * v[2] * s + a[1] * k, v[2] * c + (a[0] * v[1] - a[1] * v[0]) * s];
    });
  }
  return out;
}
function drawBall(R) {
  const at = (p) => [0, 1, 2].map((k) => p[0] * R[0][k] + p[1] * R[1][k] + p[2] * R[2][k]);
  let d = '';
  V.forEach((v, i) => {
    if (at(v)[2] < -0.36) return;
    let some = false;
    const q = PENT[i].map(at).map((p) => {
      if (p[2] > 0) some = true;
      const l = p[2] < 0 ? 1 / Math.hypot(p[0], p[1]) : 1;
      return `${(p[0] * l * 100).toFixed(1)},${(p[1] * l * 100).toFixed(1)}`;
    });
    if (some) d += `M${q.join('L')}Z`;
  });
  put($('pents'), 'd', d);
  let e = '';
  for (const [a, b] of SEAM) {
    const p = at(a);
    const q = at(b);
    if (p[2] > 0 && q[2] > 0) {
      const mm = norm([p[0] + q[0], p[1] + q[1], p[2] + q[2]]);
      e += `M${(p[0] * 100).toFixed(1)},${(p[1] * 100).toFixed(1)}Q${((2 * mm[0] - (p[0] + q[0]) / 2) * 100).toFixed(1)},${((2 * mm[1] - (p[1] + q[1]) / 2) * 100).toFixed(1)} ${(q[0] * 100).toFixed(1)},${(q[1] * 100).toFixed(1)}`;
    }
  }
  put($('seams'), 'd', e);
}

/** Sets an attribute only when it changes, so still things cost nothing. */
function put(e, name, v) {
  if (e[`$${name}`] === v) return;
  e[`$${name}`] = v;
  e.setAttribute(name, v);
}
/** Shows the line as far as the runner has got. */
function drawTo(i) {
  for (const q of S.pieces) {
    const show = i > q.a ? 'visible' : 'hidden';
    if (q.g.style.visibility !== show) q.g.style.visibility = show;
    for (const p of q.paths) {
      const end = clamp(i - (p.back || 0), q.a, q.b);
      put(p.e, 'stroke-dasharray', end >= q.b ? 'none' : `${p.at(end).toFixed(1)} ${(p.len + 50).toFixed(0)}`);
      put(p.e, 'visibility', end > q.a ? 'inherit' : 'hidden');
    }
  }
}

// ---- One moment ---------------------------------------------------------------------------------
const NECK = 0.2;
function cameraAt(t) {
  const { stops, path, style } = S;
  let k = stops.findIndex((s) => t < s.until);
  if (k < 0) k = stops.length - 1;
  const b = stops[k];
  const a = stops[Math.max(0, k - 1)];
  // Never quite still while it holds.
  const drift = (s, tt) => {
    const h = clamp((tt - s.at) / s.hold, 0, 1);
    return { x: s.x, y: s.y, w: s.w * (1 - 0.045 * h), rot: s.rot + (s.print ? 0.9 : 0.5) * h, tilt: s.tilt };
  };
  if (t >= b.at || k === 0) return { pose: drift(b, t), i: b.i, stop: b, neck: k ? 1 : 0 };
  const u = clamp((t - b.leave) / b.go);
  const from = drift(a, a.until);
  const e = inOut(u);
  const far = b.i - a.i;
  const neck = S.name === 'guitar' && k === 1 ? clamp(u / NECK) : 1;
  const v = S.name === 'guitar' && k === 1 ? clamp((u - NECK) / (1 - NECK)) : u;
  const s = far ? mix(a.i, b.i, b.id === 'end' ? u * u * (1.7 - 0.7 * u) : smooth(neck < 1 ? 0 : 0.12, 0.97, v) * 0.6 + inOut(clamp((v - 0.08) / 0.92)) * 0.4) : a.i;
  const pose = { x: mix(from.x, b.x, e), y: mix(from.y, b.y, e), w: Math.exp(mix(Math.log(from.w), Math.log(b.w), e)), rot: mix(from.rot, b.rot, e), tilt: mix(from.tilt, b.tilt, e) };
  if (far) {
    const w = smooth(0, neck < 1 || S.name === 'guitar' && k === 1 ? 0.24 : 0.3, u) * (1 - smooth(0.62, 1, u));
    const c = along(path.calm, s + 8);
    const c2 = along(path.calm, s + 60);
    pose.x = mix(pose.x, c[0], w);
    pose.y = mix(pose.y, c[1], w);
    pose.w = Math.exp(mix(Math.log(pose.w), Math.log(b.id === 'end' ? 2500 : style.follow), w));
    pose.tilt = mix(pose.tilt, 34, w);
    pose.rot += w * clamp((-(c2[1] - c[1]) / 700) * -9, -9, 9);
  } else if (!b.reveal) {
    // A short hop between two photos lifts a little on the way.
    pose.w *= 1 + 0.32 * Math.sin(Math.PI * e);
    pose.tilt += 7 * Math.sin(Math.PI * e);
  }
  return { pose, i: s, stop: b, u, neck, moving: Boolean(far), kicked: far ? t - b.leave : -1 };
}

/** Undoes the tilt, so the ball stays round. */
const upright = (c) => `rotate(${(-c.rot).toFixed(2)}deg) scaleY(${(1 / Math.cos((c.tilt * Math.PI) / 180)).toFixed(4)}) rotate(${c.rot.toFixed(2)}deg)`;
let view = null;
function project(x, y) {
  const { W, H, z, cam, P } = view;
  const r = (cam.rot * Math.PI) / 180;
  const dx = (x - cam.x) * z;
  const dy = (y - cam.y) * z;
  const px = dx * Math.cos(r) - dy * Math.sin(r);
  const py = dx * Math.sin(r) + dy * Math.cos(r);
  const a = (cam.tilt * Math.PI) / 180;
  const f = P / (P - py * Math.sin(a));
  return [W / 2 + px * f, H / 2 + py * Math.cos(a) * f, f * z];
}

function frame(t) {
  const W = innerWidth;
  const H = innerHeight;
  const { pose, i, stop, neck, moving, kicked } = cameraAt(t);
  const z = Math.min(W / pose.w, H / ((pose.w * 9) / 16));
  const P = Math.max(W, H) * 1.15;
  view = { W, H, z, cam: pose, P };
  $('stage').style.perspective = `${P}px`;
  $('world').style.transform = `translate(${W / 2}px,${H / 2}px) rotateX(${pose.tilt.toFixed(3)}deg) scale(${z.toFixed(5)}) rotate(${pose.rot.toFixed(3)}deg) translate(${(-pose.x).toFixed(2)}px,${(-pose.y).toFixed(2)}px)`;
  const { path } = S;
  const p = along(path.pts, i);
  const di = path.dir[Math.round(clamp(i, 0, path.N - 1))];
  const end = S.stops.at(-2);
  const all = S.stops.at(-1);
  const reveal = smooth(all.leave + 0.6, all.at + 0.4, t);
  document.body.style.setProperty('--reveal', reveal.toFixed(3));

  // The close-up surface sits on the same tiles as the ground under it.
  const n = S.near;
  const nx = B.x + Math.round((pose.x - B.x) / n.tw) * n.tw - n.w / 2;
  const ny = B.y + Math.round((pose.y - B.y - (H / z) * 0.12) / n.th) * n.th - n.h / 2;
  n.e.style.transform = `translate(${nx + (n.w / n.tw % 2 ? n.tw / 2 : 0)}px,${ny + (n.h / n.th % 2 ? n.th / 2 : 0)}px) scale(var(--k))`;
  n.e.style.opacity = smooth(0.2, 0.34, z).toFixed(3);
  n.e.style.visibility = z > 0.2 ? 'visible' : 'hidden';

  if (S.name === 'soccer') {
    drawTo(i);
    // Off the foot it skips along the grass, lower each time.
    const lift = moving ? Math.abs(Math.sin(kicked * 5.4)) * Math.exp(-kicked * 0.75) * 0.9 : 0;
    const goalAt = end.at - 0.12;
    put(S.net, 'd', netPath(t > goalAt ? 175 * Math.exp(-(t - goalAt) * 2.1) * Math.cos((t - goalAt) * 9) + 40 : 0));
    S.runner.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px) translateZ(0)`;
    const ball = S.runner.lastChild;
    ball.style.transform = `translate(-50%,-50%) ${upright(pose)} translate(${(-lift * 14).toFixed(1)}px,${(-lift * 95).toFixed(1)}px) scale(${(1 + lift * 0.24).toFixed(3)})`;
    S.runner.firstChild.style.transform = `translate(-50%,-50%) translate(${26 + lift * 80}px,${30 + lift * 60}px) scale(${1 + lift * 0.3})`;
    S.runner.firstChild.style.opacity = 0.62 - lift * 0.3;
    drawBall(S.spin[Math.round(clamp(i, 0, path.N - 1))]);
  } else {
    const a = Math.round(clamp(i, 0, path.N - 1));
    const loud = moving ? 1 : Math.exp(-Math.max(0, t - stop.at) * 1.5);
    const ring = t > end.at ? Math.exp(-(t - end.at) * 0.5) : 0;
    drawTo(i);
    const from = Math.max(0, a - HUM);
    for (const s of S.strings) {
      const pts = [];
      for (let q = from; q <= a; q++) {
        const k = (q - from) / Math.max(1, a - from);
        const w = Math.sin(q * 0.33 + s.k) * Math.sin(t * 46 + s.k * 1.7) * 11 * loud * Math.sin(Math.PI * k) + Math.sin(q * 0.05) * Math.sin(t * 38 + s.k) * 7 * ring * Math.sin(Math.PI * k);
        pts.push([s.pts[q][0] - path.dir[q][1] * w, s.pts[q][1] + path.dir[q][0] * w]);
      }
      put(s.hum, 'd', pts.length > 1 ? poly(pts) : '');
    }
    for (const s of S.neck) {
      const pluck = smooth(0.5, 0.9, t) * Math.exp(-Math.max(0, t - 3.4) * 1.1);
      let d = '';
      for (let q = 0; q <= 40; q++) {
        const y = 2620 - (2620 * q) / 40;
        const spread = mix(21, 15.5, clamp((2620 - y) / 2320)) * (y < 300 ? mix(1.36, 1, y / 300) : 1);
        const w = q > 2 ? Math.sin((Math.PI * q) / 36) * Math.sin(t * 52 + s.k * 2) * 15 * pluck * (y > 300 ? 1 : 0) : 0;
        d += `${q ? 'L' : 'M'}${(s.k * spread + w).toFixed(1)},${y.toFixed(1)}`;
      }
      put(s.e, 'd', d);
    }
    S.bars.style.opacity = smooth(end.at - 0.2, end.at + 0.3, t);
    for (const q of S.pieces) for (const b of q.notes) {
      const k = clamp((i - b.i) / 22);
      put(b.g, 'transform', `translate(${b.x.toFixed(1)} ${b.y.toFixed(1)}) rotate(${b.rot}) scale(${(b.s * (k <= 0 ? 0 : outBack(k))).toFixed(3)})`);
    }
    for (const q of S.pools) q.e.style.opacity = mix(smooth(q.at, q.at + 1.4, t), 0.75, reveal);
    const v = clamp((t - S.vinyl.at) / 0.8);
    S.vinyl.o.style.transform = `translate(-1770px,-1190px) scale(${(v ? outBack(v) : 0).toFixed(3)}) translateZ(0)`;
    if (v) S.vinyl.g.setAttribute('transform', `rotate(${(((t - S.vinyl.at) * 200) % 360).toFixed(1)})`);
    const ang = (Math.atan2(di[1], di[0]) * 180) / Math.PI;
    const wob = moving ? Math.sin(t * 24) * 7 : Math.sin(t * 2) * 3;
    // It strums over the soundhole first, then runs up the neck and out along the line.
    const down = 2130 * (1 - inOut(neck));
    const across = neck === 0 ? Math.sin(t * 5.2) * 92 * smooth(0.35, 0.9, t) : 0;
    const rx = across * 0.866 - down * 0.5;
    const ry = across * 0.5 + down * 0.866;
    S.runner.style.transform = `translate(${(p[0] + rx).toFixed(1)}px,${(p[1] + ry).toFixed(1)}px) translateZ(0)`;
    S.runner.lastChild.style.transform = `translate(-50%,-50%) ${upright(pose)} rotate(${(neck < 1 ? 30 * (1 - neck) - 20 * neck + wob * neck : ang * 0.35 + wob).toFixed(1)}deg)`;
    S.open.style.opacity = 1 - smooth(3.4, 4.7, t);
    S.runner.firstChild.style.opacity = moving ? 1 : 0.55;
  }

  for (const q of S.prints) {
    const k = clamp((t - q.land) / 0.62);
    if (!k) {
      q.e.style.visibility = 'hidden';
      continue;
    }
    q.e.style.visibility = 'visible';
    const fall = 1 - (1 - k) ** 3;
    const s = q.stop;
    const near = s ? smooth(s.leave + 0.35 * s.go, s.at, t) * (1 - smooth(s.until, s.until + 0.7, t)) : 0;
    const scale = mix(1.7, 1, fall) * (1 + 0.035 * near);
    q.e.style.opacity = clamp(k * 3);
    q.e.style.transform = `translate(-50%,-50%) translateY(${(-(1 - fall) * 160).toFixed(1)}px) rotate(${(q.r + (1 - fall) * 14).toFixed(2)}deg) scale(${scale.toFixed(4)}) translateZ(0)`;
    q.e.style.setProperty('--lift', (0.25 + (1 - fall) * 1.8 + near * 0.7).toFixed(3));
    q.img.style.transform = `scale(${(1.02 + (s ? 0.075 * clamp((t - s.at + 0.8) / (s.hold + 0.8)) : 0)).toFixed(4)})`;
    if (q.note) {
      const over = smooth(s.at + 1.35, s.at + 2.15, t) * (1 - smooth(s.until - 0.15, s.until + 0.65, t));
      q.card.style.transform = `rotateY(${(over * 180).toFixed(1)}deg)`;
    }
  }
  for (const q of S.doodles) {
    const span = 0.9;
    q.paths.forEach((e, n) => {
      const k = clamp((t - q.at - n * 0.16) / span);
      if (e.classList.contains('head')) e.style.opacity = k;
      else e.style.strokeDasharray = k >= 1 ? 'none' : `${k} 2`;
      e.style.visibility = k > 0 ? 'visible' : 'hidden';
    });
    const l = Math.max(0, t - q.at - 1);
    const turn = (deg, x, y) => `translate(${x}px,${y}px) rotate(${deg.toFixed(2)}deg) translate(${-x}px,${-y}px)`;
    const live = {
      whistle: () => turn(Math.sin(l * 26) * 5 * Math.max(0, Math.sin(l * 2.4)), 200, 200),
      trophy: () => turn(Math.sin(l * 2.2) * 4, 200, 350),
      jersey: () => turn(Math.sin(l * 1.8) * 3, 200, 60),
      boot: () => turn(-Math.max(0, Math.sin(l * 2.6)) * 16, 90, 250),
      star: () => turn(Math.sin(l * 1.4) * 10, 200, 200),
      mic: () => turn(Math.sin(l * 2.2) * 5, 200, 340),
      phones: () => `scale(${(1 + Math.max(0, Math.sin(l * 6)) * 0.035).toFixed(4)})`,
      notes: () => `translateY(${(Math.sin(l * 2.6) * 14).toFixed(1)}px)`,
      clef: () => turn(Math.sin(l * 1.7) * 4, 200, 380),
      tape: () => turn(Math.sin(l * 1.5) * 2.5, 200, 200),
    }[q.kind];
    q.g.style.visibility = t > q.at ? 'visible' : 'hidden';
    q.g.style.transform = `${q.base} ${l > 0 && live ? live() : ''} translateZ(0)`;
  }
  for (const q of S.titles) {
    q.chars.forEach((c, n) => {
      const k = clamp((t - q.at - n * 0.045) / 0.5);
      c.style.opacity = k;
      c.style.transform = `translateY(${((1 - outBack(k)) * 60).toFixed(1)}px)`;
    });
    q.sub.style.opacity = clamp((t - q.at - 0.9) / 0.6);
  }
  const lk = smooth(all.at - 1.2, all.at + 0.2, t);
  S.last.style.opacity = lk;
  S.last.style.transform = `translate(-50%,-50%) scale(${mix(0.86, 1, lk).toFixed(4)}) translateZ(0)`;
  effects(t, W, H, { end, all, kicked, moving, p, reveal });
}

// ---- In the air: turf, dust, confetti, camera flashes ---------------------------------------------
const FX = { r: rng(99) };
FX.confetti = Array.from({ length: 320 }, () => Array.from({ length: 9 }, FX.r));
FX.dust = Array.from({ length: 80 }, () => Array.from({ length: 5 }, FX.r));
FX.flash = Array.from({ length: 90 }, () => Array.from({ length: 4 }, FX.r));
function effects(t, W, H, q) {
  const c = $('fx');
  const dpr = Math.min(2, devicePixelRatio || 1);
  if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
    c.width = Math.round(W * dpr);
    c.height = Math.round(H * dpr);
  }
  const g = c.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  const u = Math.min(W, (H * 16) / 9) / 1280;
  if (S.name === 'soccer') {
    for (const s of S.stops) {
      const d = t - s.leave;
      const prev = S.stops[S.stops.indexOf(s) - 1];
      if (!prev || s.i === prev.i || d < 0 || d > 1.1) continue;
      const o = S.path.pts[prev.i];
      const h = S.path.dir[prev.i];
      const [x, y, z] = project(o[0], o[1]);
      for (let k = 0; k < 34; k++) {
        const f = FX.confetti[k];
        const a = Math.atan2(h[1], h[0]) + (f[0] - 0.5) * 2.2 + Math.PI * (f[7] > 0.7 ? 1 : 0);
        const v = (180 + f[1] * 560) * z;
        const px = x + Math.cos(a) * v * d * (1 - d * 0.3);
        const py = y + Math.sin(a) * v * d - 420 * z * d * f[2] + 900 * z * d * d * f[2];
        g.globalAlpha = clamp(1.4 - d * 1.4);
        g.fillStyle = k % 3 ? '#2d6a26' : '#9fd06a';
        g.save();
        g.translate(px, py);
        g.rotate(f[3] * 6 + d * 9 * (f[4] - 0.5));
        g.fillRect(-7 * z, -2.5 * z, (10 + f[5] * 12) * z, 5 * z);
        g.restore();
      }
    }
    if (q.reveal > 0.2) {
      g.globalCompositeOperation = 'screen';
      FX.flash.forEach((f) => {
        const ph = (t * 0.55 + f[3] * 3) % 3;
        if (ph > 0.16) return;
        const top = f[2] > 0.35;
        const [x, y] = project(-3000 + f[0] * 12400, top ? -3900 - f[1] * 1500 : 2900 + f[1] * 900);
        const a = (1 - ph / 0.16) * q.reveal;
        const s = 26 * u;
        const l = g.createRadialGradient(x, y, 0, x, y, s);
        l.addColorStop(0, `rgba(255,255,255,${a})`);
        l.addColorStop(0.25, `rgba(220,235,255,${a * 0.5})`);
        l.addColorStop(1, 'rgba(200,220,255,0)');
        g.fillStyle = l;
        g.fillRect(x - s, y - s, s * 2, s * 2);
      });
      g.globalCompositeOperation = 'source-over';
    }
  } else {
    g.globalCompositeOperation = 'screen';
    FX.dust.forEach((f, k) => {
      const depth = 0.3 + f[2] * 0.9;
      const x = (((f[0] * 1.4 * W - view.cam.x * view.z * depth * 0.25 + t * 7 * depth) % (W * 1.2)) + W * 1.2) % (W * 1.2) - W * 0.1;
      const y = (((f[1] * 1.4 * H - view.cam.y * view.z * depth * 0.25 - t * 12 * depth) % (H * 1.2)) + H * 1.2) % (H * 1.2) - H * 0.1;
      const s = (3 + f[3] * (k % 7 ? 9 : 38)) * u;
      const a = (k % 7 ? 0.42 : 0.13) * (0.55 + 0.45 * Math.sin(t * (0.6 + f[4]) + f[0] * 9));
      const l = g.createRadialGradient(x, y, 0, x, y, s);
      l.addColorStop(0, `rgba(255,214,150,${a})`);
      l.addColorStop(1, 'rgba(255,180,110,0)');
      g.fillStyle = l;
      g.fillRect(x - s, y - s, s * 2, s * 2);
    });
    // Stage lights sweep over the finished name.
    if (q.reveal > 0) {
      for (let k = 0; k < 5; k++) {
        const x0 = W * (0.1 + k * 0.2);
        const a = Math.sin(t * 0.55 + k * 1.3) * 0.32;
        const col = ['255,140,90', '255,205,130', '170,110,255', '255,205,130', '255,120,120'][k];
        for (let n = 1; n <= 6; n++) {
          const l = g.createLinearGradient(x0, -H * 0.1, x0 + Math.sin(a) * H, H);
          l.addColorStop(0, `rgba(${col},${0.075 * q.reveal})`);
          l.addColorStop(1, `rgba(${col},0)`);
          g.fillStyle = l;
          g.beginPath();
          g.moveTo(x0 - 3 * n, -20);
          g.lineTo(x0 + 3 * n, -20);
          g.lineTo(x0 + Math.tan(a) * H + H * 0.04 * n, H * 1.05);
          g.lineTo(x0 + Math.tan(a) * H - H * 0.04 * n, H * 1.05);
          g.fill();
        }
      }
    }
    g.globalCompositeOperation = 'source-over';
  }
  // The finish: a burst where the line ends, then falling over everything.
  const cols = S.name === 'soccer' ? ['#f1b833', '#ffffff', '#2f55a8', '#ffd866', '#e2574a'] : ['#f2b65a', '#ff7a59', '#fff2dc', '#c58bff'];
  const d = t - q.end.at + 0.1;
  if (d > 0) {
    FX.confetti.forEach((f, k) => {
      const first = k < 130;
      const e = first ? d : t - q.all.leave - 1.2 - f[6] * 3.4;
      if (e < 0) return;
      let x;
      let y;
      let a = 1;
      if (first) {
        const [ox, oy] = project(S.path.pts.at(-1)[0] - 120, S.path.pts.at(-1)[1]);
        const an = Math.PI + (f[0] - 0.5) * 3.3;
        const v = (260 + f[1] * 760) * u;
        const drag = (1 - Math.exp(-e * 2.1)) / 2.1;
        x = ox + Math.cos(an) * v * drag * 1.5;
        y = oy + Math.sin(an) * v * drag * 1.3 + 95 * u * e * e;
        a = clamp(3.4 - e * 0.9);
      } else {
        x = f[0] * W + Math.sin(e * 1.3 + f[1] * 7) * 34 * u;
        y = -30 + e * (90 + f[2] * 90) * u;
        a = clamp((H * 1.02 - y) / (H * 0.25));
      }
      if (a <= 0) return;
      const w = (first ? 11 + f[3] * 12 : 8 + f[3] * 9) * u;
      g.globalAlpha = a;
      g.fillStyle = cols[k % cols.length];
      g.save();
      g.translate(x, y);
      g.rotate(f[4] * 6 + e * (f[5] - 0.5) * 7);
      g.scale(1, Math.cos(e * (3 + f[7] * 5) + f[8] * 6));
      g.fillRect(-w / 2, -w / 3, w, w * 0.62);
      g.restore();
    });
    g.globalAlpha = 1;
  }
  g.globalAlpha = 1;
}

// ---- Playing ------------------------------------------------------------------------------------
const clock = { t: 0, playing: false, last: 0 };
function tick(now) {
  if (!clock.playing) return;
  clock.t = Math.min(S.duration, clock.t + Math.min(0.05, (now - clock.last) / 1000));
  clock.last = now;
  frame(clock.t);
  if (clock.t >= S.duration) {
    clock.playing = false;
    labels();
  } else requestAnimationFrame(tick);
}
function play() {
  if (clock.t >= S.duration) clock.t = 0;
  clock.playing = true;
  clock.last = performance.now();
  labels();
  requestAnimationFrame(tick);
}
function pause() {
  clock.playing = false;
  labels();
}
function labels() {
  $('play').textContent = clock.playing ? 'Pause' : clock.t >= S.duration ? 'Watch again' : 'Play';
  for (const b of document.querySelectorAll('[data-pick]')) b.setAttribute('aria-pressed', String(b.dataset.pick === S.name));
  document.body.classList.toggle('still', !clock.playing);
}
function choose(name) {
  clock.playing = false;
  build(name);
  clock.t = 0;
  frame(0);
  play();
}
let hide;
function wake() {
  document.body.classList.add('awake');
  clearTimeout(hide);
  hide = setTimeout(() => document.body.classList.remove('awake'), 2400);
}
const PHOTOS = {};
async function begin() {
  await document.fonts.ready;
  await Promise.all([document.fonts.load('800 40px "Plus Jakarta Sans Variable"'), document.fonts.load('italic 600 40px "Fraunces Variable"'), document.fonts.load('italic 400 40px "Newsreader Variable"')]).catch(() => {});
  textures();
  for (const p of PRINTS) PHOTOS[p.id] = makePhoto(p.id);
  addEventListener('pointermove', wake);
  addEventListener('resize', () => frame(clock.t));
  addEventListener('keydown', (e) => {
    if (e.key !== ' ') return;
    e.preventDefault();
    if (clock.playing) pause();
    else play();
    wake();
  });
  $('play').onclick = () => (clock.playing ? pause() : play());
  for (const b of document.querySelectorAll('[data-pick]')) b.onclick = () => choose(b.dataset.pick);
  document.body.classList.remove('loading');
  choose(location.hash.includes('guitar') ? 'guitar' : 'soccer');
  wake();
}
// For checking: hold any moment of either style.
window.sample = {
  hold(name, t) {
    if (S?.name !== name) build(name);
    clock.playing = false;
    clock.t = t;
    frame(t);
    labels();
  },
  stops: () => S.stops.map((s) => [s.id || s.print, +s.at.toFixed(2), +s.until.toFixed(2)]),
  get duration() {
    return S.duration;
  },
};
begin();
