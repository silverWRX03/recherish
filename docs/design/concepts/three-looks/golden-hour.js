// ---- Golden Hour: a sunlit wall, the last hour of the day, and two gold threads that become one line ----
const WINE = '#5c1f26';
const WORD = placed(NAME, 0, 0, 1000);
const LEAD = [
  [-8300, -4640, -6100, -4560, -4600, -3560],
  [-3500, -2830, -1500, -2310, WORD.start[0], WORD.start[1]],
];
const TAIL = [[11200, -500, 12600, -900, 14600, -1500]];
const LINE = makeLine([-10600, -4300], [...LEAD, ...WORD.curves, ...TAIL], 170);
const seg = (n) => LINE.at(LEAD.length + n);
const BAR = WORD.marks.map((m) => ({ line: makeLine(m.start, m.curves), at: seg(m.after) }))[0];
/** Where they meet, and how far apart they were before. */
const MEET = LINE.pts.findIndex((p) => p[0] > -1250);
const PLY = 58;
const apart = (s) => 960 * smooth(0, 0.72, (MEET - s) / MEET);
const TURN = 0.128;
/** One of the two threads at a place along the line: where, which way, and whether it is the upper one just there. */
function thread(line, k, s, lone = 0) {
  const [x, y] = along(line.pts, s);
  const [dx, dy] = along(line.dir, s);
  const d = Math.hypot(dx, dy) || 1;
  const a = s * TURN;
  const near = smooth(620, 0, lone);
  const off = (k ? 1 : -1) * (lone + near * PLY * 0.62 * Math.sin(a));
  return [x - (dy / d) * off, y + (dx / d) * off, (k ? 1 : -1) * Math.cos(a) * near];
}

// ---- What is where ------------------------------------------------------------------------------
const PRINTS = [
  { id: 'shore', x: 1720, y: -3930, w: 1240, r: -3, in: 'c1', film: 'old' },
  { id: 'drive', x: 2900, y: -3420, w: 1060, r: 4, in: 'c1', film: 'old' },
  { id: 'porch', x: 1560, y: -3010, w: 600, r: 3, in: 'c1', film: 'old' },
  { id: 'aisle', x: 4330, y: 1080, w: 1260, r: 2.5, in: 'c2', film: 'mid' },
  {
    id: 'window', x: 5540, y: 1290, w: 900, r: -3, in: 'c2', film: 'mid',
    note: 'Four in the morning, and you sang her the only song you knew. I stood in the hall and did not come in.', by: 'Eve',
  },
  { id: 'dance', x: 9230, y: -4020, w: 1280, r: -2.5, in: 'c3', film: 'new', movie: dance },
  { id: 'dock', x: 8960, y: -3010, w: 620, r: 4, in: 'c3', film: 'new' },
  { id: 'bench', x: 10380, y: -3400, w: 1080, r: 3, in: 'c3', film: 'new' },
];
const TITLES = [
  { in: 'open', lines: ['Forty summers'], x: -9150, y: -5050, size: 620, mid: 1 },
  { in: 'c1', lines: ['When', 'we met'], sub: '1984 – 1986', x: -560, y: -4300, size: 560 },
  { in: 'c2', lines: ['Making', 'a home'], sub: '1986 – 2004', x: 1880, y: 640, size: 560 },
  { in: 'c3', lines: ['All these', 'years'], sub: '2005 – 2026', x: 6560, y: -4310, size: 560 },
];
const on = (id, k) => {
  const p = PRINTS.find((q) => q.id === id);
  return { id, print: id, x: p.x, y: p.y, w: p.w * k, rot: -p.r * 0.75, tilt: 0 };
};
const soft = (u) => u * u * u * (u * (6 * u - 15) + 10);
const STOPS = [
  { id: 'open', x: -7300, y: -4350, w: 4600, rot: 0, tilt: 0, hold: 4.6, push: 0.05, roll: 0.4, i: LINE.pts.findIndex((p) => p[0] > -5900) },
  { id: 'c1', x: 1450, y: -3480, w: 4540, rot: -1, tilt: 7, go: 4.2, hold: 1.8, by: 'line', i: LINE.pts.findIndex((p) => p[0] > -420), follow: 6600 },
  { ...on('shore', 1.36), go: 1.6, hold: 3.9, ease: soft },
  { ...on('drive', 1.36), go: 1.6, hold: 3.9, lift: 0.18, ease: soft },
  { id: 'c2', x: 3790, y: 1160, w: 4760, rot: 1, tilt: 7, go: 4.2, hold: 1.8, by: 'line', i: seg(38), follow: 7400 },
  { ...on('aisle', 1.36), go: 1.6, hold: 3.9, ease: soft },
  { ...on('window', 2.55), go: 1.6, hold: 8.2, lift: 0.12, ease: soft, flip: [2.8, 7.4] },
  { id: 'c3', x: 8700, y: -3480, w: 4760, rot: -1, tilt: 7, go: 4.2, hold: 1.8, by: 'line', i: seg(48), follow: 7000 },
  { ...on('dance', 1.36), go: 1.6, hold: 6, ease: soft },
  { ...on('bench', 1.36), go: 1.6, hold: 3.9, lift: 0.18, ease: soft },
  { id: 'all', x: 5060, y: -1120, w: 13500, rot: 0, tilt: 6, go: 5.2, hold: 7.7, by: 'line', near: 0.5, i: LINE.N - 1, follow: 13000, push: 0.035, roll: 0 },
];
for (const s of STOPS) s.ease ??= (u) => u * u * (3 - 2 * u);
const LENGTH = timed(STOPS);
const FOLLOW = { w: 6600, tilt: 11, bank: 2, ahead: 40 };
const stopAt = (id) => STOPS.find((s) => s.id === id);

// ---- Setting it out -----------------------------------------------------------------------------
const WORLD = { x: -13400, y: -9200, w: 32000, h: 15000 };
const V = {};
const PIECE = 72;
function build() {
  const world = $('world');
  const wall = plaster();
  V.day = lay(world, wall([[0, '#eebf80'], [0.42, '#e5a265'], [1, '#cf7e50']], '#fff0cc', '#a8542c'), WORLD.x, WORLD.y, WORLD.w, '', 0);
  V.dusk = lay(world, wall([[0, '#6a2f4c'], [0.5, '#4d2142'], [1, '#331530']], '#c8788a', '#160614'), WORLD.x, WORLD.y, WORLD.w, '', 0);
  V.sun = windows(world);
  V.titles = TITLES.map((t) => title(world, t));
  V.last = lay(world, words('1986 – 2026', 620, '#ffdf9e'), 8060, 640, 0, '', 6);
  V.last.style.width = `${V.last.width / 0.6}px`;
  V.last.style.height = 'auto';
  V.shade = lay(world, canvas(WORLD.w / 9, WORLD.h / 9), WORLD.x, WORLD.y, WORLD.w, '', 3);
  threads(world);
  V.prints = PRINTS.map((p, n) => {
    const old = p.film === 'old';
    const rag = rng(n + 40);
    const edge = Array.from({ length: 200 }, () => rag());
    const print = makePrint(world, {
      ...p,
      pic: p.movie ? canvas(1500, 1000, (g, w, h) => p.movie(g, w, h, 0.4)) : makePhoto(PHOTOS[p.id], p.id, 1500, p.film),
      px: 1650,
      moviePx: 1320,
      box: old ? [5, 5, 5, 5] : [3.4, 3.4, 3.4, 3.4],
      shadow: { col: 'rgba(84,24,30,.62)', blur: 22 },
      face(g, W, H) {
        g.fillStyle = old ? '#fbf0d8' : '#fffaf0';
        g.beginPath();
        if (old) {
          // The cut edge of an old print, a little wavy.
          let q = 0;
          const e = () => 0.15 + edge[q++ % 200] * 0.75;
          for (let x = 0.4; x < W - 0.4; x += 2.4) g.lineTo(x, e());
          for (let y = 0.4; y < H - 0.4; y += 2.4) g.lineTo(W - e(), y);
          for (let x = W - 0.4; x > 0.4; x -= 2.4) g.lineTo(x, H - e());
          for (let y = H - 0.4; y > 0.4; y -= 2.4) g.lineTo(e(), y);
        } else g.rect(0, 0, W, H);
        g.fill();
      },
      over: p.movie
        ? (g, W, H) => {
            g.fillStyle = 'rgba(40,14,22,.6)';
            g.beginPath();
            g.roundRect(5.6, H - 12.6, 14.6, 6.8, 3.4);
            g.fill();
            g.fillStyle = '#ffeccb';
            g.font = 'italic 500 4.4px Fine';
            g.textAlign = 'center';
            g.fillText('Movie', 12.8, H - 7.8);
            pinned(g, W);
          }
        : pinned,
      back: p.note
        ? (g, W, H) => {
            g.fillStyle = '#fbf0d8';
            g.fillRect(0, 0, W, H);
            const s = g.createRadialGradient(W * 0.4, H * 0.3, 10, W / 2, H / 2, H * 0.8);
            s.addColorStop(0, 'rgba(255,255,255,.5)');
            s.addColorStop(1, 'rgba(196,140,84,.28)');
            g.fillStyle = s;
            g.fillRect(0, 0, W, H);
            g.fillStyle = '#4b2a34';
            g.font = '500 9.8px Caveat';
            const lines = wrapText(g, p.note, W - 25);
            const top = H / 2 - ((lines.length + 1.4) * 12.2) / 2 + 8;
            lines.forEach((l, i) => g.fillText(l, 13, top + i * 12.2));
            g.textAlign = 'right';
            g.fillText(p.by, W - 14, top + lines.length * 12.2 + 6);
          }
        : undefined,
    });
    print.e.style.zIndex = 12 + n;
    const s = STOPS.find((q) => q.print === p.id);
    const g = PRINTS.filter((q) => q.in === p.in).indexOf(p);
    return { ...print, stop: s, z: 12 + n, land: stopAt(p.in).at - 1.5 + g * 0.55 };
  });
  V.veil = div('', world, { left: `${WORLD.x}px`, top: `${WORLD.y}px`, width: `${WORLD.w}px`, height: `${WORLD.h}px`, zIndex: 30, background: '#32122e' });
  V.dim = div('', world, { left: `${WORLD.x}px`, top: `${WORLD.y}px`, width: `${WORLD.w}px`, height: `${WORLD.h}px`, zIndex: 40, background: '#4a1c1c' });
  V.glow = glowing(world);
  V.mote = canvas(64, 64, (g) => {
    const s = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    s.addColorStop(0, 'rgba(255,248,220,1)');
    s.addColorStop(0.3, 'rgba(255,232,176,.7)');
    s.addColorStop(1, 'rgba(255,220,150,0)');
    g.fillStyle = s;
    g.fillRect(0, 0, 64, 64);
  });
}
/** Limewashed plaster: broad brush marks over one another, a few hairline hollows. The same wall, whatever the hour. */
function plaster() {
  const W = 3200;
  const H = (W * WORLD.h) / WORLD.w;
  return (tones, light, dark) => canvas(W, H, (g) => {
    const s = g.createLinearGradient(0, H * 0.12, W * 0.12, H * 0.92);
    for (const [k, c] of tones) s.addColorStop(k, c);
    g.fillStyle = s;
    g.fillRect(0, 0, W, H);
    const r = rng(1986);
    g.lineCap = 'round';
    for (const [n, blur, wide, long, a] of [[900, 14, 74, 260, 0.06], [1800, 7, 34, 150, 0.045], [1500, 2.6, 12, 70, 0.03]]) {
      g.filter = `blur(${blur}px)`;
      const up = new Path2D();
      const down = new Path2D();
      for (let i = 0; i < n; i++) {
        const x = r() * W;
        const y = r() * H;
        const d = (r() > 0.5 ? 0.5 : -0.7) + (r() - 0.5) * 0.9;
        const l = long * (0.5 + r());
        const p = r() > 0.5 ? up : down;
        p.moveTo(x, y);
        p.quadraticCurveTo(x + Math.cos(d) * l * 0.5 + (r() - 0.5) * l * 0.3, y + Math.sin(d) * l * 0.5, x + Math.cos(d) * l, y + Math.sin(d) * l);
      }
      g.lineWidth = wide;
      // A few passes, so that where strokes cross they build up as wash does.
      for (const [p, c] of [[up, light], [down, dark]]) {
        g.globalAlpha = a * 1.7;
        g.strokeStyle = c;
        g.stroke(p);
      }
    }
    g.filter = 'none';
    g.globalAlpha = 1;
    // Small pits, each with its lit lip.
    for (let i = 0; i < 900; i++) {
      const x = r() * W;
      const y = r() * H;
      const q = 0.5 + r() * 1.3;
      g.globalAlpha = 0.16;
      g.fillStyle = dark;
      g.fillRect(x, y, q * 1.6, q);
      g.fillStyle = light;
      g.fillRect(x + q, y + q, q * 1.6, q * 0.7);
    }
    g.globalAlpha = 1;
  });
}
/** Sun through windows onto the wall, and the tree outside moving in it. */
const SUNS = [
  { x: -9500, y: -5900, w: 4300, h: 3900, s: 0 },
  { x: -1500, y: -5300, w: 4700, h: 3900, s: 1 },
  { x: 2500, y: -700, w: 4700, h: 3900, s: 2 },
  { x: 7300, y: -5500, w: 4700, h: 3900, s: 3 },
];
function windows(world) {
  const lit = canvas(780, 650, (g) => {
    g.filter = 'blur(9px)';
    g.fillStyle = '#ffeeb8';
    g.transform(1, 0.1, -0.24, 1, 130, 0);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) g.fillRect(50 + i * 190, 40 + j * 172, 168, 150);
  });
  const leaf = (seed, far) => canvas(760, 640, (g, w, h) => {
    // A branch in the light: near leaves sharp, far ones soft.
    const r = rng(seed);
    const spray = (x, y, d, long, size) => {
      // One bough: it droops, forks now and then, and its leaves hang every way.
      for (let k = 0; k < long; k++) {
        const step = size * (0.5 + r() * 0.6);
        d += (r() - 0.5) * 0.36 + (Math.PI * 0.62 - d) * 0.03;
        const x1 = x + Math.cos(d) * step;
        const y1 = y + Math.sin(d) * step;
        g.lineWidth = Math.max(1.5, size * 0.13 * (1 - k / long));
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x1, y1);
        g.stroke();
        [x, y] = [x1, y1];
        for (let m = 0; m < 1 + r() * 2; m++) {
          const l = size * (0.7 + r() * 0.9);
          g.save();
          g.translate(x + (r() - 0.5) * size * 0.4, y + (r() - 0.5) * size * 0.4);
          g.rotate(d + (r() - 0.5) * 2.7);
          g.scale(1, 0.55 + r() * 0.5);
          g.beginPath();
          g.moveTo(0, 0);
          g.bezierCurveTo(l * 0.3, -l * 0.5, l * 0.85, -l * 0.36, l * 1.25, 0);
          g.bezierCurveTo(l * 0.85, l * 0.36, l * 0.3, l * 0.5, 0, 0);
          g.fill();
          g.restore();
        }
        if (long > 8 && r() > 0.72) spray(x, y, d + (r() > 0.5 ? 0.8 : -0.8), long * 0.45, size * 0.86);
      }
    };
    for (const [n, blur, size, a] of far ? [[1, 15, 46, 0.6], [1, 11, 38, 0.6]] : [[2, 5, 30, 0.78]]) {
      g.filter = `blur(${blur}px)`;
      g.strokeStyle = g.fillStyle = `rgba(200,112,66,${a})`;
      for (let b = 0; b < n; b++) spray(w * (0.93 - r() * 0.2), h * (0.02 + b * 0.3 + r() * 0.1), Math.PI * (0.78 + r() * 0.16), 11, size);
    }
    // Nothing may end in a straight edge.
    g.filter = 'none';
    g.globalCompositeOperation = 'destination-in';
    for (const [x1, y1] of [[w, 0], [0, h]]) {
      const s = g.createLinearGradient(0, 0, x1, y1);
      for (const [k, v] of [[0, 0], [0.13, 1], [0.87, 1], [1, 0]]) s.addColorStop(k, `rgba(0,0,0,${v})`);
      g.fillStyle = s;
      g.fillRect(0, 0, w, h);
    }
  });
  const far = leaf(3, true);
  const boughs = [leaf(11, false), leaf(21, false)];
  const copy = (c) => canvas(c.width, c.height, (g) => g.drawImage(c, 0, 0));
  return SUNS.map((s) => ({
    ...s,
    lit: lay(world, copy(lit), s.x, s.y, s.w, '', 1),
    leaves: [far, boughs[s.s % 2]].map((c, n) => lay(world, copy(c), s.x + (n ? 260 : -200), s.y + (n ? 40 : 300), s.w * 1.08, '', 1)),
    // The same leaves again, faintly, over the photos on the wall.
    over: lay(world, copy(boughs[s.s % 2]), s.x + 260, s.y + 40, s.w * 1.08, '', 26),
  }));
}
function words(text, size, col, weight = 300) {
  const q = 0.6;
  const m = canvas(4, 4).getContext('2d');
  m.font = `italic ${weight} ${size}px Fine`;
  return canvas((m.measureText(text).width + size * 0.3) * q, size * 1.36 * q, (g) => {
    g.scale(q, q);
    g.font = `italic ${weight} ${size}px Fine`;
    g.fillStyle = col;
    g.fillText(text, size * 0.1, size);
  });
}
function title(world, t) {
  const lines = t.lines.map((l, i) => {
    const c = words(l, t.size, WINE);
    return lay(world, c, t.x + (i ? t.size * 0.34 * i : 0), t.y + i * t.size * 0.92, c.width / 0.6, '', 4);
  });
  let sub = null;
  if (t.sub) {
    const c = words(t.sub, 210, WINE, 400);
    sub = lay(world, c, t.x + t.size * 0.42, t.y + t.lines.length * t.size * 0.92 + 190, c.width / 0.6, '', 4);
  }
  return { ...t, lines, sub };
}
/** A stretch of the two threads, laid over and under each other. */
function strands(g, line, from, to, gap, q) {
  const bits = [];
  for (let s = from; s < to; s += 2) {
    for (const k of [0, 1]) {
      const a = thread(line, k, s, gap(s));
      const c = thread(line, k, Math.min(to, s + 1), gap(s + 1));
      const b = thread(line, k, Math.min(to, s + 2.35), gap(s + 2.35));
      bits.push([a[2], a, c, b, s]);
    }
  }
  bits.sort((a, b) => a[0] - b[0]);
  const run = (a, c, b, dx, dy) => {
    g.beginPath();
    g.moveTo(a[0] + dx, a[1] + dy);
    g.quadraticCurveTo(c[0] * 2 - (a[0] + b[0]) / 2 + dx, c[1] * 2 - (a[1] + b[1]) / 2 + dy, b[0] + dx, b[1] + dy);
    g.stroke();
  };
  g.lineCap = 'butt';
  const fine = q > 0.3;
  for (const [z, a, c, b, s] of bits) {
    const lit = 0.5 + 0.5 * z;
    g.strokeStyle = `rgb(${Math.round(mix(104, 138, lit))},${Math.round(mix(48, 74, lit))},${Math.round(mix(16, 22, lit))})`;
    g.lineWidth = PLY;
    run(a, c, b, 0, 0);
    g.strokeStyle = `rgb(${Math.round(mix(176, 232, lit))},${Math.round(mix(108, 164, lit))},${Math.round(mix(34, 58, lit))})`;
    g.lineWidth = PLY * 0.74;
    run(a, c, b, -3, -4);
    g.strokeStyle = `rgba(255,${Math.round(mix(196, 226, lit))},${Math.round(mix(104, 142, lit))},${mix(0.35, 0.95, lit)})`;
    g.lineWidth = PLY * 0.3;
    run(a, c, b, -8, -10);
    if (fine) {
      // The twist of the thread itself.
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const tx = (b[0] - a[0]) / l;
      const ty = (b[1] - a[1]) / l;
      g.strokeStyle = 'rgba(110,54,14,.42)';
      g.lineWidth = 3.4;
      for (const e of [0.15, 0.65]) {
        const mx = mix(a[0], b[0], e);
        const my = mix(a[1], b[1], e);
        g.beginPath();
        g.moveTo(mx - ty * PLY * 0.42 - tx * 9, my + tx * PLY * 0.42 - ty * 9);
        g.lineTo(mx + ty * PLY * 0.42 + tx * 9, my - tx * PLY * 0.42 + ty * 9);
        g.stroke();
      }
    }
  }
}
function boxOf(line, from, to, gap) {
  const b = [1e9, 1e9, -1e9, -1e9];
  for (let s = from; s <= to; s += 4) for (const k of [0, 1]) {
    const p = thread(line, k, s, gap(s));
    b[0] = Math.min(b[0], p[0]);
    b[1] = Math.min(b[1], p[1]);
    b[2] = Math.max(b[2], p[0]);
    b[3] = Math.max(b[3], p[1]);
  }
  return [b[0] - 80, b[1] - 80, b[2] - b[0] + 160, b[3] - b[1] + 160];
}
function threads(world) {
  const cut = (line, a, b, gap) => {
    const [x, y, w, h] = boxOf(line, a, b, gap);
    const q = 0.5;
    const c = canvas(w * q, h * q, (g) => {
      g.scale(q, q);
      g.translate(-x, -y);
      strands(g, line, a, b, gap, q);
    });
    const e = div('piece', world, { left: `${x}px`, top: `${y}px`, zIndex: 7 });
    return { a, b, e, w, all: sizes(e, c, [w * 0.16], 'part', { width: `${w}px`, height: `${h}px` }) };
  };
  V.pieces = [];
  // Apart, they are two lines a long way from each other: a stop for each stretch keeps every canvas small.
  for (let a = 0; a < LINE.N - 1; a += PIECE) V.pieces.push(cut(LINE, a, Math.min(LINE.N - 1, a + PIECE), apart));
  V.bar = cut(BAR.line, 0, BAR.line.N - 1, () => 0);
  V.head = lay(world, canvas(4, 4), 0, 0, 10, '', 8);
}
/** A brass pin through the top of a print, with the long shadow of a low sun. */
function pinned(g, W) {
  const x = W / 2;
  g.save();
  g.filter = 'blur(4px)';
  g.strokeStyle = 'rgba(84,30,24,.5)';
  g.lineCap = 'round';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(x + 0.6, 3);
  g.lineTo(x + 5.4, 6.4);
  g.stroke();
  g.restore();
  const s = g.createRadialGradient(x - 0.5, 2.1, 0.1, x, 2.6, 1.5);
  s.addColorStop(0, '#fffbe0');
  s.addColorStop(0.35, '#f0c25e');
  s.addColorStop(1, '#8a5518');
  g.fillStyle = s;
  g.beginPath();
  g.arc(x, 2.6, 1.4, 0, 7);
  g.fill();
}
/** The name in its own light, once the sun has gone. */
function glowing(world) {
  const q = 0.1;
  // Room all round for the widest blur, or the light would stop at a straight edge.
  const start = LINE.pts.findIndex((p) => p[0] > -1800);
  const lit = [...LINE.pts.slice(start, LINE.N), ...BAR.line.pts.slice(0, BAR.line.N)];
  const room = 1300;
  const x = Math.min(...lit.map((p) => p[0])) - room;
  const y = Math.min(...lit.map((p) => p[1])) - room;
  const w = Math.max(...lit.map((p) => p[0])) + room - x;
  const h = Math.max(...lit.map((p) => p[1])) + room - y;
  const c = canvas(w * q, h * q, (g) => {
    g.lineJoin = g.lineCap = 'round';
    for (const [blur, wide, col] of [[34, 420, 'rgba(255,150,60,.5)'], [13, 190, 'rgba(255,190,96,.55)'], [3.4, 84, 'rgba(255,228,160,.55)']]) {
      g.save();
      g.filter = `blur(${blur}px)`;
      g.scale(q, q);
      g.translate(-x, -y);
      g.strokeStyle = col;
      g.lineWidth = wide;
      for (const [l, from] of [[LINE, start], [BAR.line, 0]]) {
        g.beginPath();
        for (let i = from; i < l.N; i += 2) g.lineTo(l.pts[i][0], l.pts[i][1]);
        g.stroke();
      }
      g.restore();
    }
  });
  const e = lay(world, c, x, y, w, '', 9);
  e.style.mixBlendMode = 'screen';
  return e;
}
const MOTES = (() => {
  const r = rng(40);
  return Array.from({ length: 70 }, () => ({ x: r(), y: r(), s: 2.4 + r() ** 3 * 15, v: 0.004 + r() * 0.012, p: r() * TAU, w: 0.3 + r() * 0.8 }));
})();

// ---- One moment ---------------------------------------------------------------------------------
function frame(t) {
  const shot = cameraAt(STOPS, t, LINE, FOLLOW);
  const all = stopAt('all');
  look(shot.pose);
  const { z, u, W, H } = view;
  // The hour: 0 when the sun first comes in, 1 when it has gone.
  const day = t / all.at;
  const dusk = smooth(all.leave + 1.6, all.at + 2.4, t);
  // They set out while the first words are still up, one above, one below.
  const i = shot.i * (shot.stop.id === 'open' ? inOut(clamp((t - 1.4) / 3.2)) : 1);

  css(V.dusk, 'opacity', dusk.toFixed(3));
  show(V.dusk, dusk > 0);
  css(V.veil, 'opacity', (dusk * 0.3).toFixed(3));
  show(V.veil, dusk > 0);
  css(V.day, 'visibility', dusk < 1 ? 'visible' : 'hidden');

  // Sun on the wall. It climbs and reddens as the sun goes down.
  for (const s of V.sun) {
    const at = s.s === 0 ? 0 : stopAt(`c${s.s}`).at;
    const k = clamp((t - at) / 22 + 0.5, -0.5, 1.6);
    const come = s.s === 0 ? smooth(0.2, 2.6, t) : 1;
    const x = (k - 0.5) * 460;
    const y = (k - 0.5) * -360 + (1 - come) * 700;
    const a = come * (1 - dusk) * mix(0.95, 0.74, day);
    const seen = Math.abs(shot.pose.x - s.x - s.w / 2) < shot.pose.w / 2 + s.w && a > 0.002;
    show(s.lit, seen);
    show(s.over, seen);
    s.leaves.forEach((e) => show(e, seen));
    if (!seen) continue;
    s.lit.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    css(s.lit, 'opacity', a.toFixed(3));
    s.leaves.forEach((e, n) => {
      const w = Math.sin(t * (0.62 + n * 0.17) + n * 2) + 0.5 * Math.sin(t * 1.37 + n);
      e.style.transform = `translate(${(x + w * 34).toFixed(1)}px,${(y + w * 16).toFixed(1)}px) rotate(${(w * 0.7).toFixed(3)}deg)`;
      css(e, 'opacity', (a * 0.95).toFixed(3));
    });
    const w = Math.sin(t * 0.62) + 0.5 * Math.sin(t * 1.37);
    s.over.style.transform = `translate(${(x + w * 34).toFixed(1)}px,${(y + w * 16).toFixed(1)}px) rotate(${(w * 0.7).toFixed(3)}deg)`;
    css(s.over, 'opacity', (a * 0.26).toFixed(3));
  }

  // The threads.
  let first = null;
  for (const p of V.pieces) {
    const done = i >= p.b;
    show(p.e, done);
    if (done) sharp(p.all, p.w * z);
    else first ??= p.a;
  }
  const head = first !== null && i > 1;
  show(V.head, head);
  if (head && V.headed !== i.toFixed(2)) {
    V.headed = i.toFixed(2);
    const [x, y, w, h] = boxOf(LINE, first, i, apart);
    const q = Math.min(0.5, z * 1.2, 1500 / w, 1500 / h);
    V.head.width = Math.ceil(w * q);
    V.head.height = Math.ceil(h * q);
    const g = V.head.getContext('2d');
    g.scale(q, q);
    g.translate(-x, -y);
    strands(g, LINE, first, i, apart, q);
    Object.assign(V.head.style, { left: `${x}px`, top: `${y}px`, width: `${V.head.width / q}px`, height: `${V.head.height / q}px` });
  }
  const bar = smooth(BAR.at + 4, BAR.at + 30, i);
  show(V.bar.e, bar > 0);
  css(V.bar.e, 'opacity', bar.toFixed(3));
  if (bar) sharp(V.bar.all, V.bar.w * z);
  // Low sun, long shadows.
  const long = mix(0.7, 1.5, clamp(day));
  V.shade.style.transform = `translate(${(64 * long).toFixed(1)}px,${(58 * long).toFixed(1)}px)`;
  css(V.shade, 'opacity', (0.5 * (1 - dusk * 0.7)).toFixed(3));
  shadeTo(i, bar);
  const lit = smooth(all.at - 0.8, all.at + 2.2, t);
  css(V.glow, 'opacity', (lit * (0.86 + 0.08 * Math.sin(t * 1.3))).toFixed(3));
  show(V.glow, lit > 0);

  // Words come up slowly, as if the light found them.
  for (const w of V.titles) {
    const s0 = w.in === 'open' ? 1.3 : stopAt(w.in).at - 1.7;
    const here = (n) => soft(clamp((t - s0 - n * 0.55) / 1.7));
    const off = 1 - dusk * 0.86;
    w.lines.forEach((e, n) => {
      const k = here(n);
      show(e, k > 0);
      css(e, 'opacity', (k * off).toFixed(3));
      e.style.transform = `translate(${((1 - k) * -70).toFixed(1)}px,0)`;
    });
    if (w.sub) {
      const k = here(2);
      show(w.sub, k > 0);
      css(w.sub, 'opacity', (k * off * 0.9).toFixed(3));
    }
  }
  const c = soft(clamp((t - all.at - 1.1) / 1.8));
  show(V.last, c > 0);
  css(V.last, 'opacity', c.toFixed(3));

  let near01 = 0;
  for (const p of V.prints) {
    const s = t - p.land;
    show(p.e, s > 0);
    if (s <= 0) continue;
    const st = p.stop;
    const next = st && STOPS[st.k + 1];
    const close = st ? smooth(st.leave + st.go * 0.3, st.at, t) * (1 - smooth(st.until + (next?.print ? 0.1 : 0), st.until + 1.1, t)) : 0;
    near01 = Math.max(near01, close);
    // Set down softly, from a little above the wall.
    const k = 1 - (1 - clamp(s / 1.5)) ** 4;
    const up = 1 - k + close * 0.35;
    p.e.style.transform = `translate(-50%,-50%) rotate(${(p.r * (1 + (1 - k) * 0.9)).toFixed(3)}deg) scale(${(1 + (1 - k) * 0.16 + close * 0.015).toFixed(4)})`;
    css(p.card, 'opacity', clamp(s * 2.4).toFixed(3));
    css(p.e, 'zIndex', close > 0.001 ? 41 : p.z);
    const far = (30 + up * 190) * long;
    p.sh.style.transform = `translate(${far.toFixed(1)}px,${(far * 0.86).toFixed(1)}px)`;
    css(p.sh, 'opacity', (clamp(s * 1.6) * (1 - up * 0.45) * (1 - dusk * 0.5)).toFixed(3));
    sharp(p.faces, p.w * z);
    if (st?.flip) {
      const over = soft(clamp((t - st.at - st.flip[0]) / 1.1)) - soft(clamp((t - st.at - st.flip[1]) / 1.1));
      css(p.card, 'transform', `rotateY(${(over * 180).toFixed(2)}deg) scale(${(1 + 0.05 * Math.sin(Math.PI * over)).toFixed(4)})`);
    }
    if (p.movie) film(p, t);
  }
  css(V.dim, 'opacity', (near01 * 0.6).toFixed(3));
  show(V.dim, near01 > 0.002);

  // Between parts the sun comes straight into the lens for a moment.
  let flare = 0;
  for (const s of STOPS) if (s.by === 'line' && s.id !== 'all') flare = Math.max(flare, Math.sin(Math.PI * clamp((t - s.leave - 0.2) / (s.go - 0.1))) ** 2.2);
  flare = Math.max(flare, 0.95 * Math.sin(Math.PI * clamp((t - all.leave - 0.2) / 3.6)) ** 2);
  css($('flare'), 'opacity', flare.toFixed(3));
  css($('night'), 'opacity', Math.max(1 - smooth(0, 1.5, t), smooth(LENGTH - 1.5, LENGTH - 0.05, t)).toFixed(3));

  // Dust in the light.
  const g = air();
  g.globalCompositeOperation = 'lighter';
  for (const m of MOTES) {
    const x = ((((m.x + t * m.v * 0.6 - shot.pose.x / 26000) % 1) + 1) % 1) * 1.1 - 0.05;
    const y = ((((m.y - t * m.v - shot.pose.y / 26000) % 1) + 1) % 1) * 1.1 - 0.05;
    const a = (0.2 + 0.5 * Math.sin(t * m.w + m.p) ** 2) * mix(0.5, 0.62, dusk) * (1 - near01 * 0.55);
    const s = m.s * u * 2.2;
    g.globalAlpha = a;
    g.drawImage(V.mote, x * W - s, y * H - s, s * 2, s * 2);
  }
  g.globalAlpha = 1;
}
function film(p, t) {
  const st = p.stop;
  const s = t - st.at + 0.8;
  const here = s > 0 && t < st.until + 1.3;
  show(p.movie, here);
  if (!here) return;
  const f = Math.round(Math.min(s, st.hold + 1.6) * 30) / 30;
  if (p.filmed === f) return;
  p.filmed = f;
  p.movieAt(p.movie.getContext('2d'), p.movie.width, p.movie.height, f);
}
function shadeTo(i, bar) {
  const c = V.shade;
  const key = `${i.toFixed(1)},${bar.toFixed(2)}`;
  if (c.key === key) return;
  c.key = key;
  const g = c.getContext('2d');
  const k = 1 / 9;
  g.setTransform(k, 0, 0, k, -WORLD.x * k, -WORLD.y * k);
  g.clearRect(WORLD.x, WORLD.y, WORLD.w, WORLD.h);
  g.strokeStyle = '#6e2420';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = PLY * 1.1;
  const run = (line, to, gap) => {
    for (const n of [0, 1]) {
      g.beginPath();
      for (let q = 0; q <= to; q += 3) {
        const p = thread(line, n, q, gap(q));
        g.lineTo(p[0], p[1]);
      }
      g.stroke();
    }
  };
  run(LINE, i, apart);
  if (bar) run(BAR.line, (BAR.line.N - 1) * bar, () => 0);
}
begin({
  fonts: ['italic 300 100px Fine', 'italic 400 40px Fine', '500 40px Caveat'],
  build,
  frame,
  length: () => LENGTH,
  still: 3,
});
