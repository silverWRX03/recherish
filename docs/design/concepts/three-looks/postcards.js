// ---- Postcards: a road map that has been in the car all summer, and the route drawn across it ----
const INK = '#2f3a3d';
const RED = '#d6432f';
const MAP = { w: 12000, h: 6750, cols: 8, rows: 3 };
const CW = MAP.w / MAP.cols;
const RH = MAP.h / MAP.rows;

const WORD = placed(NAME, 2420, 5330, 1080);
const LEAD = [
  [1980, 520, 1560, 1500, 1640, 2500],
  [1700, 3300, 1120, 3900, 1300, 4700],
  [1390, 5120, 1800, 5230, WORD.start[0], WORD.start[1]],
];
const LINE = makeLine([2320, -500], [...LEAD, ...WORD.curves, [10480, 5230, 10900, 5420, 11330, 5260]], 150);
const seg = (n) => LINE.at(LEAD.length + n);

// ---- What is where ------------------------------------------------------------------------------
const PRINTS = [
  { id: 'stacks', x: 2720, y: 900, w: 1260, r: -3, in: 'c1' },
  { id: 'kite', x: 3790, y: 1640, w: 1180, r: 3, in: 'c1', movie: kite },
  { id: 'lighthouse', x: 2560, y: 1960, w: 700, r: 4, in: 'c1' },
  { id: 'forest', x: 6460, y: 880, w: 1240, r: 2.5, in: 'c2' },
  {
    id: 'bridge', x: 7420, y: 1660, w: 1200, r: -3, in: 'c2',
    note: 'Sam held the map the whole way over. We missed the turn twice and nobody minded.', by: 'Dad',
  },
  { id: 'crater', x: 10130, y: 900, w: 1220, r: -2.5, in: 'c3' },
  { id: 'mountain', x: 11050, y: 1680, w: 1160, r: 3, in: 'c3' },
  { id: 'tent', x: 9840, y: 1960, w: 700, r: 4, in: 'c3' },
];
const TITLES = [
  { in: 'c1', text: 'THE COAST', sub: 'Days 1 to 4', x: 1130, y: 1000, size: 250, col: '#24505c' },
  { in: 'c2', text: 'THE FOREST', sub: 'Days 5 to 7', x: 4960, y: 1000, size: 250, col: '#3c5232' },
  { in: 'c3', text: 'THE MOUNTAINS', sub: 'Days 8 to 11', x: 8520, y: 1000, size: 196, col: '#5a4030' },
];
const MARKS = [
  { in: 'c1', x: 1190, y: 1880, r: 400, a: -14, top: 'DAY ONE', day: '3', month: 'AUG' },
  { in: 'c2', x: 5010, y: 1880, r: 400, a: 9, top: 'DAY FIVE', day: '7', month: 'AUG' },
  { in: 'c3', x: 8640, y: 1880, r: 400, a: -8, top: 'DAY EIGHT', day: '10', month: 'AUG' },
  { in: 'all', x: 10960, y: 3560, r: 720, a: -12, top: 'ELEVEN DAYS', day: 'AUG', month: '2025', big: 1 },
];
const on = (id, k) => {
  const p = PRINTS.find((q) => q.id === id);
  return { id, print: id, x: p.x, y: p.y, w: p.w * k, rot: -p.r * 0.7, tilt: 0 };
};
const STOPS = [
  { id: 'open', x: 750, y: 3375, w: 4250, rot: 3, tilt: 0, hold: 3.6, push: 0.05, roll: -0.8, i: 0 },
  { id: 'spread', x: 6000, y: 3375, w: 13600, rot: 0, tilt: 9, go: 3, hold: 0.5, push: 0.02, roll: 0, i: 0 },
  { id: 'c1', x: 2380, y: 1360, w: 4640, rot: -1, tilt: 8, go: 2.9, hold: 1.9, by: 'line', near: 0.2, i: LINE.pts.findIndex((p) => p[1] > 2430), follow: 7000 },
  { ...on('stacks', 1.33), go: 1.3, hold: 3.6 },
  { ...on('kite', 1.33), go: 1.3, hold: 5.6, lift: 0.14 },
  { id: 'c2', x: 6170, y: 1360, w: 4500, rot: 1, tilt: 8, go: 4.4, hold: 1.8, by: 'line', i: seg(20), follow: 7600 },
  { ...on('forest', 1.33), go: 1.3, hold: 3.6 },
  { ...on('bridge', 1.33), go: 1.3, hold: 7.6, lift: 0.14, flip: [2.7, 6.9] },
  { id: 'c3', x: 9800, y: 1360, w: 4720, rot: -1, tilt: 8, go: 4.4, hold: 1.8, by: 'line', near: 0.82, i: seg(37), follow: 7600 },
  { ...on('crater', 1.33), go: 1.3, hold: 3.6 },
  { ...on('mountain', 1.33), go: 1.3, hold: 3.6, lift: 0.14 },
  { id: 'all', x: 6000, y: 3420, w: 13300, rot: 0, tilt: 7, go: 4.4, hold: 7.4, by: 'line', near: 0.5, i: LINE.N - 1, follow: 11000, push: 0.03, roll: 0 },
];
for (const s of STOPS) s.ease ??= (u) => u * u * (3 - 2 * u);
const LENGTH = timed(STOPS);
const FOLLOW = { w: 7600, tilt: 13, bank: 2, ahead: 30, join: 0.3, part: 0.66 };
const stopAt = (id) => STOPS.find((s) => s.id === id);
/** When the map opens: the cover lifts, the lower flap drops, then it is pulled out sideways. */
const OPEN = { up: [2.7, 3.7], down: [3.4, 4.3], out: [4.1, 6] };

// ---- The map ------------------------------------------------------------------------------------
const shore = (() => {
  const n = bumps(301);
  const m = bumps(302);
  return (y) => 1330 + (n(y / 900 + 4, 4) - 0.5) * 1100 + (m(y / 160, 3) - 0.5) * 190 - 260 * Math.exp(-(((y - 4700) / 900) ** 2)) + 120 * Math.sin(y / 1500);
})();
function field(seed) {
  // Smooth random ground, in two directions.
  const r = rng(seed);
  const t = Float32Array.from({ length: 4096 }, () => r());
  const at = (x, y) => t[((x & 63) + (y & 63) * 64) & 4095];
  const one = (x, y) => {
    const a = Math.floor(x);
    const b = Math.floor(y);
    const u = (x - a) * (x - a) * (3 - 2 * (x - a));
    const v = (y - b) * (y - b) * (3 - 2 * (y - b));
    return mix(mix(at(a, b), at(a + 1, b), u), mix(at(a, b + 1), at(a + 1, b + 1), u), v);
  };
  return one;
}
function drawMap() {
  const q = 0.5;
  const W = MAP.w * q;
  const H = MAP.h * q;
  const f = field(77);
  const f2 = field(78);
  // Height, then light from the upper left on it.
  const hw = 1500;
  const hh = Math.round((hw * MAP.h) / MAP.w);
  const u = MAP.w / hw;
  const high = new Float32Array(hw * hh);
  for (let j = 0; j < hh; j++) {
    const y = j * u;
    const c = shore(y);
    for (let i = 0; i < hw; i++) {
      const x = i * u;
      const inland = smooth(0, 1500, x - c);
      const range = 0.18 + 0.5 * Math.exp(-(((x - 3600 - 300 * Math.sin(y / 1300)) / 900) ** 2)) + 1.15 * smooth(6600, 9000, x + 500 * Math.sin(y / 1700));
      let h = 0;
      let a = 0.5;
      let s = 1 / 900;
      for (let o = 0; o < 6; o++) {
        const v = f(x * s + o * 17, y * s + o * 9);
        h += a * (1 - Math.abs(2 * v - 1)) ** 1.6;
        a *= 0.52;
        s *= 2.05;
      }
      high[j * hw + i] = inland * range * h;
    }
  }
  const relief = canvas(hw, hh, (g) => {
    const d = g.createImageData(hw, hh);
    const green = [204, 216, 176];
    const buff = [236, 228, 200];
    const tan = [222, 200, 164];
    const pale = [246, 241, 228];
    for (let j = 0; j < hh; j++) for (let i = 0; i < hw; i++) {
      const k = j * hw + i;
      const h = high[k];
      const dx = high[Math.min(k + 1, high.length - 1)] - high[Math.max(0, k - 1)];
      const dy = high[Math.min(k + hw, high.length - 1)] - high[Math.max(0, k - hw)];
      const light = clamp(1 - (dx + dy) * 7.5, 0.5, 1.28);
      const x = i * u;
      const wood = smooth(0.46, 0.6, f2(x / 1100, (j * u) / 1100) * 0.6 + f2(x / 370 + 9, (j * u) / 370) * 0.4) * (1 - smooth(0.62, 0.9, h));
      const t1 = smooth(0.2, 0.62, h);
      const t2 = smooth(0.78, 1.15, h);
      for (let c = 0; c < 3; c++) {
        let v = mix(mix(buff[c], tan[c], t1), pale[c], t2);
        v = mix(v, green[c], wood * 0.9);
        d.data[k * 4 + c] = light > 1 ? mix(v, 255, light - 1) : v * mix(1, light, 0.82) + (c === 2 ? (1 - light) * 26 : 0);
      }
      d.data[k * 4 + 3] = 255;
    }
    g.putImageData(d, 0, 0);
  });
  const coast = [];
  for (let y = -60; y <= MAP.h + 60; y += 16) coast.push([shore(y), y]);
  const sea = (g, dx) => {
    g.beginPath();
    g.moveTo(-200, -60);
    for (const [x, y] of coast) g.lineTo(x + dx, y);
    g.lineTo(-200, MAP.h + 60);
    g.closePath();
  };
  return canvas(W, H, (g) => {
    g.imageSmoothingQuality = 'high';
    g.drawImage(relief, 0, 0, W, H);
    g.scale(q, q);
    const r = rng(11);
    // Water: deeper in bands, the way old charts do it.
    g.fillStyle = '#a9cbca';
    sea(g, 0);
    g.fill();
    for (const [dx, a] of [[-90, 0.3], [-230, 0.3], [-430, 0.3], [-700, 0.3]]) {
      g.fillStyle = `rgba(110,166,172,${a})`;
      sea(g, dx);
      g.fill();
    }
    g.lineJoin = 'round';
    for (let k = 1; k < 5; k++) {
      g.strokeStyle = `rgba(255,255,250,${0.5 - k * 0.09})`;
      g.lineWidth = 6;
      g.beginPath();
      for (const [x, y] of coast) g.lineTo(x - k * 34 - k * k * 4, y);
      g.stroke();
    }
    g.strokeStyle = '#4f8088';
    g.lineWidth = 9;
    g.beginPath();
    for (const p of coast) g.lineTo(...p);
    g.stroke();
    // Little islands.
    for (let i = 0; i < 16; i++) {
      const y = 300 + r() * 6200;
      const x = shore(y) - 90 - r() * 170;
      g.fillStyle = '#e9e2c6';
      g.lineWidth = 5;
      g.beginPath();
      g.ellipse(x, y, 12 + r() * 22, 9 + r() * 14, r() * 3, 0, 7);
      g.fill();
      g.stroke();
    }
    // Rivers, from the high ground to the sea.
    const lakes = [[9500, 3260, 210, 130], [7050, 6020, 150, 90], [5450, 3050, 90, 150]];
    const wander = (x0, y0, x1, y1, seed, w0, w1, col) => {
      const n = bumps(seed);
      const pts = [];
      for (let k = 0; k <= 90; k++) {
        const t = k / 90;
        const off = Math.sin(Math.PI * t) ** 0.6;
        pts.push([mix(x0, x1, t) + (n(t * 14, 3) - 0.5) * 260 * off, mix(y0, y1, t) + (n(t * 11 + 40, 4) - 0.5) * 900 * off]);
      }
      g.strokeStyle = col;
      for (let k = 1; k < pts.length; k++) {
        g.lineWidth = mix(w0, w1, k / 90);
        g.beginPath();
        g.moveTo(...pts[k - 1]);
        g.lineTo(...pts[k]);
        g.stroke();
      }
      return pts;
    };
    g.lineCap = 'round';
    for (const [y0, x0, y1, s] of [[900, 9300, 1350, 401], [2900, 10300, 3050, 402], [4500, 9000, 4350, 403], [6100, 10900, 6000, 404], [3350, 9450, 3900, 405]]) wander(x0, y0, shore(y1), y1, s, 5, 19, '#7fb0b6');
    for (const [x, y, rx, ry] of lakes) {
      g.fillStyle = '#8fbdc2';
      g.strokeStyle = '#4f8088';
      g.lineWidth = 6;
      g.beginPath();
      const n = bumps(x);
      for (let k = 0; k <= 40; k++) {
        const a = (k / 40) * TAU;
        const e = 0.75 + 0.5 * n(3 + 2 * Math.cos(a) + 2, 2) * 0.9;
        g.lineTo(x + Math.cos(a) * rx * e, y + Math.sin(a) * ry * e);
      }
      g.fill();
      g.stroke();
    }
    // Roads: thin ones, then the ones with an edge to them.
    const towns = [];
    for (let i = 0; i < 46; i++) {
      const y = 260 + r() * (MAP.h - 520);
      towns.push([Math.max(shore(y) + 160, 0) + r() * (11700 - shore(y) - 160), y, r()]);
    }
    const road = (a, b, seed) => {
      const n = bumps(seed);
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const p = [];
      for (let k = 0; k <= 26; k++) {
        const t = k / 26;
        const o = (n(t * 5, 3) - 0.5) * Math.min(520, d * 0.45) * Math.sin(Math.PI * t) ** 0.7;
        p.push([mix(a[0], b[0], t) - ((b[1] - a[1]) / d) * o, mix(a[1], b[1], t) + ((b[0] - a[0]) / d) * o]);
      }
      return p;
    };
    const draw = (p, w, c) => {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      p.forEach((q2) => g.lineTo(...q2));
      g.stroke();
    };
    towns.forEach((a, i) => {
      const near = towns.map((b, j) => [Math.hypot(a[0] - b[0], a[1] - b[1]), j]).sort((x, y) => x[0] - y[0]).slice(1, 4);
      for (const [, j] of near) if (j > i || r() > 0.7) draw(road(a, towns[j], i * 50 + j), 7, 'rgba(126,112,96,.75)');
    });
    const main = [
      road([shore(200) + 130, 0], [shore(2900) + 170, 2900], 610),
      road([shore(2900) + 170, 2900], [shore(6750) + 200, 6800], 611),
      road([shore(1400) + 120, 1400], [6000, 2450], 612),
      road([6000, 2450], [12100, 2900], 613),
      road([5200, -50], [6000, 2450], 614),
      road([6000, 2450], [5600, 6800], 615),
      road([shore(5000) + 160, 5000], [5700, 4700], 616),
      road([5700, 4700], [12100, 5900], 617),
      road([9100, -50], [9900, 6800], 618),
    ];
    for (const p of main) draw(p, 30, '#8c6a44');
    for (const p of main) draw(p, 19, '#f6dc8e');
    for (const [x, y, k] of towns) {
      g.fillStyle = '#fbf7e8';
      g.strokeStyle = INK;
      g.lineWidth = 6;
      g.beginPath();
      g.arc(x, y, k > 0.8 ? 25 : 15, 0, 7);
      g.fill();
      g.stroke();
      if (k > 0.8) blob(g, x, y, 9, INK);
    }
    // High points, each with its small triangle.
    g.fillStyle = '#7c5a40';
    for (let i = 0; i < 26; i++) {
      const x = 7900 + r() * 3900;
      const y = 300 + r() * 6100;
      g.beginPath();
      g.moveTo(x, y - 24);
      g.lineTo(x + 21, y + 14);
      g.lineTo(x - 21, y + 14);
      g.fill();
    }
    // The grid, the edge, and its letters.
    g.strokeStyle = 'rgba(70,100,104,.24)';
    g.lineWidth = 4;
    for (let i = 1; i < 12; i++) draw([[i * 1000, 0], [i * 1000, MAP.h]], 4, 'rgba(70,100,104,.2)');
    for (let j = 1; j < 7; j++) draw([[0, j * 1000], [MAP.w, j * 1000]], 4, 'rgba(70,100,104,.2)');
    g.strokeStyle = '#f7f1de';
    g.lineWidth = 300;
    g.strokeRect(0, 0, MAP.w, MAP.h);
    g.strokeStyle = INK;
    g.lineWidth = 7;
    g.strokeRect(150, 150, MAP.w - 300, MAP.h - 300);
    g.lineWidth = 3;
    g.strokeRect(128, 128, MAP.w - 256, MAP.h - 256);
    g.fillStyle = INK;
    g.font = '700 76px Jakarta';
    g.textAlign = 'center';
    for (let i = 0; i < 12; i++) for (const y of [100, MAP.h - 46]) g.fillText('ABCDEFGHJKLM'[i], i * 1000 + 500, y);
    for (let j = 0; j < 6; j++) for (const x of [70, MAP.w - 70]) g.fillText(String(j + 1), x, j * 1000 + 526);
    // How far a finger's width is.
    g.lineWidth = 6;
    for (let k = 0; k < 4; k++) {
      g.fillStyle = k % 2 ? '#f7f1de' : INK;
      g.fillRect(10180 + k * 300, 6400, 300, 34);
      g.strokeStyle = INK;
      g.strokeRect(10180 + k * 300, 6400, 300, 34);
    }
    worn(g, r);
  });
}
/** Folded and unfolded all summer: pale along the folds, rubbed through where two of them cross. */
function worn(g, r) {
  g.save();
  for (let i = 0; i < MAP.cols; i++) {
    const x = i * CW;
    const s = g.createLinearGradient(x, 0, x + CW, 0);
    const [a, b] = i % 2 ? ['rgba(255,252,236,.2)', 'rgba(60,54,40,.13)'] : ['rgba(60,54,40,.13)', 'rgba(255,252,236,.2)'];
    s.addColorStop(0, a);
    s.addColorStop(0.5, 'rgba(128,120,100,0)');
    s.addColorStop(1, b);
    g.fillStyle = s;
    g.fillRect(x, 0, CW, MAP.h);
  }
  const rub = (x0, y0, x1, y1) => {
    const n = Math.hypot(x1 - x0, y1 - y0) / 9;
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const off = (r() - 0.5) * 9;
      const l = 5 + r() * 26;
      g.fillStyle = `rgba(252,248,234,${0.3 + r() * 0.6})`;
      if (x0 === x1) g.fillRect(x0 + off - 3, mix(y0, y1, t), 3 + r() * 6, l);
      else g.fillRect(mix(x0, x1, t), y0 + off - 3, l, 3 + r() * 6);
    }
  };
  for (let i = 1; i < MAP.cols; i++) rub(i * CW, 0, i * CW, MAP.h);
  for (let j = 1; j < MAP.rows; j++) rub(0, j * RH, MAP.w, j * RH);
  for (let i = 1; i < MAP.cols; i++) for (let j = 1; j < MAP.rows; j++) {
    for (let k = 0; k < 26; k++) {
      const d = r() ** 1.6 * 74;
      const a = r() * TAU;
      g.fillStyle = `rgba(253,249,236,${0.9 - d / 110})`;
      g.beginPath();
      g.ellipse(i * CW + Math.cos(a) * d, j * RH + Math.sin(a) * d, 5 + r() * 15, 4 + r() * 10, r() * 3, 0, 7);
      g.fill();
    }
  }
  // A summer of thumbs and sun.
  g.globalAlpha = 0.5;
  for (const [x, y, d, c] of [[3000, 700, 2400, 'rgba(255,244,206,.4)'], [10800, 6200, 2600, 'rgba(150,120,70,.24)'], [900, 6300, 1900, 'rgba(120,104,70,.26)']]) glow(g, x, y, d, c);
  g.restore();
}
/** The outside of the folded map. */
function cover() {
  return canvas(1050, 1575, (g, w, h) => {
    g.scale(w / 1500, h / 2250);
    g.fillStyle = '#f0e2bd';
    g.fillRect(0, 0, 1500, 2250);
    g.save();
    g.beginPath();
    g.rect(90, 90, 1320, 2070);
    g.clip();
    g.fillStyle = '#f3c25b';
    g.fillRect(0, 0, 1500, 2250);
    blob(g, 1010, 1180, 270, '#fff0c4');
    const hill = (y, amp, seed, c) => {
      const n = bumps(seed);
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(0, 2250);
      for (let x = 0; x <= 1500; x += 12) g.lineTo(x, y - n(x / 330, 3) * amp);
      g.lineTo(1500, 2250);
      g.fill();
    };
    hill(1560, 420, 5, '#e88f55');
    hill(1680, 330, 6, '#c9603f');
    hill(1840, 300, 7, '#3f7f80');
    hill(2010, 230, 8, '#24505c');
    // One road, all the way up and over.
    const road = (d, c) => {
      const at = (t) => [760 + Math.sin(t * 9.4) * 470 * (1 - t) ** 1.25 + t * 190, mix(2300, 1392, t ** 0.72)];
      g.fillStyle = c;
      g.beginPath();
      const l = [];
      for (let k = 0; k <= 80; k++) {
        const t = k / 80;
        const [x, y] = at(t);
        const wide = mix(150, 7, t ** 0.62) + d * (1 - t);
        g.lineTo(x - wide, y);
        l.push([x + wide, y]);
      }
      for (const p of l.reverse()) g.lineTo(...p);
      g.fill();
    };
    road(22, '#7e2a22');
    road(0, RED);
    g.restore();
    g.fillStyle = '#24505c';
    g.font = '800 206px Jakarta';
    g.letterSpacing = '-6px';
    g.fillText('Eleven', 180, 390);
    g.fillText('days,', 180, 600);
    g.fillText('one road', 180, 810);
    g.letterSpacing = '0px';
    g.font = 'italic 500 84px Newsreader';
    g.fillText('August 2025', 190, 950);
    // Rubbed edges.
    const r = rng(4);
    for (let i = 0; i < 520; i++) {
      const side = Math.floor(r() * 4);
      const t = r();
      const d = r() ** 2 * 26;
      g.fillStyle = `rgba(250,244,226,${0.35 + r() * 0.5})`;
      const x = side < 2 ? t * 1500 : side === 2 ? d : 1500 - d;
      const y = side < 2 ? (side ? d : 2250 - d) : t * 2250;
      g.fillRect(x - 8, y - 5, side < 2 ? 10 + r() * 40 : 4 + r() * 9, side < 2 ? 4 + r() * 9 : 10 + r() * 40);
    }
    const s = g.createLinearGradient(0, 0, 1500, 0);
    s.addColorStop(0, 'rgba(255,255,240,.2)');
    s.addColorStop(0.5, 'rgba(255,255,240,0)');
    s.addColorStop(1, 'rgba(50,30,20,.16)');
    g.fillStyle = s;
    g.fillRect(0, 0, 1500, 2250);
  });
}
const plainBack = () => canvas(300, 450, (g, w, h) => {
  g.fillStyle = '#e9ddbd';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(60,110,116,.4)';
  g.lineWidth = 1.4;
  for (let y = 40; y < h - 30; y += 12) {
    g.beginPath();
    g.moveTo(28, y);
    g.lineTo(28 + (w - 56) * (0.55 + 0.45 * Math.abs(Math.sin(y * 7))), y);
    g.stroke();
  }
});

// ---- Setting it out -----------------------------------------------------------------------------
const WORLD = { x: -5200, y: -4600, w: 22400, h: 15800 };
const V = {};
function build() {
  const world = $('world');
  lay(world, cloth(), WORLD.x, WORLD.y, WORLD.w, '', 0);
  V.lies = lay(world, softBox(1500, 1500, 60, 'rgba(10,20,18,.75)', 8), 0, 0, 1000, '', 0);
  foldable(world);
  V.titles = TITLES.map((t) => title(world, t));
  V.route = lay(world, canvas(MAP.w / 5, MAP.h / 5), 0, 0, MAP.w, '', 4);
  V.marks = MARKS.map((m) => ({ ...m, e: lay(world, postmark(m), m.x - m.r * (m.big ? 1.2 : 2.35), m.y - m.r * 1.2, m.r * (m.big ? 2.4 : 3.55), '', m.big ? 8 : 24) }));
  V.car = car(world);
  V.prints = PRINTS.map((p, n) => {
    const wear = rng(n + 9);
    const print = makePrint(world, {
      ...p,
      pic: p.movie ? canvas(1500, 1000, (g, w, h) => p.movie(g, w, h, 1.2)) : makePhoto(PHOTOS[p.id], p.id, 1500, 'mid'),
      px: 1650,
      moviePx: 1320,
      box: [3.6, 3.6, 3.6, 3.6],
      shadow: { col: 'rgba(24,34,30,.6)', blur: 18 },
      face: (g, W, H) => {
        g.fillStyle = '#fbf6e6';
        g.beginPath();
        g.roundRect(0, 0, W, H, 0.9);
        g.fill();
      },
      over: (g, W, H) => {
        // Corners softened by a bag.
        for (const [x, y] of [[0, 0], [W, 0], [0, H], [W, H]]) {
          const s = g.createRadialGradient(x, y, 0, x, y, 5 + wear() * 3);
          s.addColorStop(0, `rgba(168,150,116,${0.3 + wear() * 0.3})`);
          s.addColorStop(1, 'rgba(168,150,116,0)');
          g.fillStyle = s;
          g.fillRect(x - 9, y - 9, 18, 18);
        }
        if (!p.movie) return;
        g.fillStyle = 'rgba(24,40,44,.66)';
        g.beginPath();
        g.roundRect(6, H - 13, 14.4, 6.8, 3.4);
        g.fill();
        g.fillStyle = '#fbf6e6';
        g.font = '700 3.4px Jakarta';
        g.textAlign = 'center';
        g.fillText('Movie', 13.2, H - 8.4);
      },
      back: p.note ? (g, W, H) => cardBack(g, W, H, p) : undefined,
    });
    print.e.style.zIndex = 12 + n;
    const s = STOPS.find((q) => q.print === p.id);
    const g = PRINTS.filter((q) => q.in === p.in).indexOf(p);
    return { ...print, stop: s, z: 12 + n, land: stopAt(p.in).at - 1.15 + g * 0.34, from: [(wear() - 0.3) * 900, -1500, (wear() - 0.5) * 50] };
  });
  const full = (z, background) => div('', world, { left: `${WORLD.x}px`, top: `${WORLD.y}px`, width: `${WORLD.w}px`, height: `${WORLD.h}px`, zIndex: z, background });
  V.dim = full(40, '#14292c');
  const puff = canvas(300, 190, (g) => {
    const r = rng(31);
    g.filter = 'blur(16px)';
    for (let i = 0; i < 26; i++) blob(g, 60 + r() * 180, 66 + r() * 60, 18 + r() * 28, 'rgba(26,52,58,.9)');
  });
  V.clouds = [[-1500, 1500, 5200, 150], [5200, 4200, 6200, 118], [11000, 900, 5000, 136]].map(([x, y, w, v]) => ({ x, y, w, v, e: lay(world, canvas(300, 190, (g) => g.drawImage(puff, 0, 0)), 0, 0, w, '', 26) }));
}
/** Heavy canvas, dark green: what the map is spread out on. */
function cloth() {
  const W = 2240;
  const H = (W * WORLD.h) / WORLD.w;
  return canvas(W, H, (g) => {
    g.fillStyle = '#35524a';
    g.fillRect(0, 0, W, H);
    const r = rng(20);
    for (let y = 0; y < H; y += 2) {
      g.fillStyle = r() > 0.5 ? `rgba(255,255,230,${r() * 0.05})` : `rgba(0,10,10,${r() * 0.1})`;
      g.fillRect(0, y, W, 1);
    }
    for (let x = 0; x < W; x += 2) {
      g.fillStyle = r() > 0.5 ? `rgba(255,255,230,${r() * 0.05})` : `rgba(0,10,10,${r() * 0.1})`;
      g.fillRect(x, 0, 1, H);
    }
    g.filter = 'blur(40px)';
    for (const [x0, y0, x1, y1, c] of [[0, 300, 900, 0, 'rgba(255,255,230,.09)'], [100, 1500, 2240, 1250, 'rgba(0,0,0,.2)'], [1500, 0, 2240, 700, 'rgba(0,0,0,.16)'], [0, 1100, 500, 1580, 'rgba(255,255,230,.07)']]) {
      g.strokeStyle = c;
      g.lineWidth = 90;
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + 90, x1, y1);
      g.stroke();
    }
    g.filter = 'none';
  });
}
/** The map in its panels, so that it can really be unfolded. */
function foldable(world) {
  const map = drawMap();
  V.fold = div('fold', world, { left: 0, top: 0, width: `${MAP.w}px`, height: `${MAP.h}px`, zIndex: 1 });
  V.fold.style.perspectiveOrigin = `${CW / 2}px 50%`;
  const q = map.width / MAP.w;
  V.cols = [];
  for (let i = MAP.cols - 1; i >= 0; i--) {
    const e = div('sheet', V.fold, { left: 0, top: 0, width: `${CW}px`, height: `${MAP.h}px` });
    const parts = [];
    for (let j = 0; j < MAP.rows; j++) {
      const p = div('panel', e, { top: `${j * RH}px`, width: `${CW}px`, height: `${RH}px` });
      // A hair of overlap, so that no line of cloth shows between two panels.
      p.appendChild(canvas(CW * q, RH * q, (g, w, h) => g.drawImage(map, i * CW * q, j * RH * q, w, h, 0, 0, w, h)));
      if (i === 0 && j !== 1) {
        const b = j ? plainBack() : cover();
        b.className = 'under';
        p.appendChild(b);
        p.style.transformOrigin = j ? '50% 0' : '50% 100%';
      }
      parts.push(p);
    }
    const tone = div('tone', e);
    V.cols[i] = { e, parts, tone };
  }
}
function unfold(t) {
  const io = (a, b) => inOut(clamp((t - a) / (b - a)));
  const up = io(...OPEN.up);
  const down = io(...OPEN.down);
  const out = io(...OPEN.out);
  const done = t >= OPEN.out[1];
  if (V.unfolded === done && done) return;
  V.unfolded = done;
  const a = (1 - out) * 90;
  let x = CW;
  V.cols.forEach((c, i) => {
    if (i === 0) {
      c.parts[0].style.transform = done ? 'none' : `translateZ(${(46 * (1 - up)).toFixed(1)}px) rotateX(${(-179.6 * (1 - up)).toFixed(2)}deg)`;
      c.parts[2].style.transform = done ? 'none' : `rotateX(${(179.2 * (1 - down)).toFixed(2)}deg)`;
      c.e.style.transform = 'none';
      css(c.tone, 'opacity', '0');
      return;
    }
    const down01 = i % 2;
    const z = down01 ? 0 : -CW * Math.sin(a * RAD);
    show(c.e, a < 89.5);
    c.e.style.transform = done ? `translate(${i * CW}px,0)` : `translate3d(${x.toFixed(1)}px,0,${z.toFixed(1)}px) rotateY(${(down01 ? a : -a).toFixed(2)}deg)`;
    css(c.tone, 'opacity', (Math.sin(a * RAD) * (down01 ? 0.62 : 0.2)).toFixed(3));
    x += CW * Math.cos(a * RAD);
  });
  const w = done ? MAP.w : x;
  const top = RH * (1 - up);
  const bottom = MAP.h - RH * (1 - down);
  V.lies.style.transform = `translate(${-60}px,${(top - 20).toFixed(0)}px) scale(${((w + 330) / 1000).toFixed(4)},${((bottom - top + 330) / 1000).toFixed(4)})`;
}
/** A name lettered on the map the way maps letter a whole stretch of country: wide apart, on a slight bend. */
function title(world, t) {
  const q = 0.62;
  const w = 2300;
  const h = 980;
  const c = canvas(w * q, h * q, (g) => {
    g.scale(q, q);
    g.textAlign = 'center';
    g.fillStyle = t.col;
    const words = t.text.split(' ');
    words.forEach((word, n) => {
      const size = n ? t.size : t.size * 0.62;
      g.font = `800 ${size}px Jakarta`;
      const gap = size * (n ? 0.17 : 0.3);
      const all = [...word].map((l) => g.measureText(l).width);
      let x = w / 2 - (all.reduce((a, b) => a + b, 0) + gap * (all.length - 1)) / 2;
      const y0 = n ? 520 : 250;
      [...word].forEach((l, k) => {
        const cx = x + all[k] / 2;
        const d = (cx - w / 2) / 3600;
        g.save();
        g.translate(cx, y0 + 3600 * (1 - Math.cos(d)));
        g.rotate(d);
        g.lineWidth = 22;
        g.lineJoin = 'round';
        g.strokeStyle = 'rgba(247,241,222,.6)';
        g.strokeText(l, 0, 0);
        g.fillText(l, 0, 0);
        g.restore();
        x += all[k] + gap;
      });
    });
    g.font = 'italic 500 150px Newsreader';
    g.strokeStyle = 'rgba(247,241,222,.6)';
    g.lineWidth = 18;
    g.strokeText(t.sub, w / 2, 780);
    g.fillText(t.sub, w / 2, 780);
  });
  return { ...t, e: lay(world, c, t.x - w / 2, t.y - 520, w, '', 3) };
}
/** A hand stamp in blue-black ink, not quite even. */
function postmark(m) {
  const q = 0.62;
  const R = m.r;
  const w = R * (m.big ? 2.4 : 3.55);
  const h = R * 2.4;
  const cx = R * (m.big ? 1.2 : 2.35);
  const cy = R * 1.2;
  const round = (g, text, rad, size, top) => {
    g.font = `800 ${size}px Jakarta`;
    g.textAlign = 'center';
    const step = [...text].map((l) => (g.measureText(l).width + size * 0.2) / rad);
    let a = -step.reduce((x, y) => x + y, 0) / 2;
    [...text].forEach((l, i) => {
      a += step[i] / 2;
      g.save();
      g.rotate(top ? a : -a);
      g.translate(0, top ? -rad : rad + size * 0.72);
      g.fillText(l, 0, 0);
      g.restore();
      a += step[i] / 2;
    });
  };
  return canvas(w * q, h * q, (g) => {
    g.scale(q, q);
    g.translate(cx, cy);
    g.rotate(m.a * RAD);
    g.fillStyle = g.strokeStyle = m.big ? '#1f3654' : '#27354e';
    g.lineWidth = R * 0.034;
    for (const e of [1, 0.6]) {
      g.beginPath();
      g.arc(0, 0, R * e, 0, 7);
      g.stroke();
    }
    round(g, m.top, R * 0.72, R * 0.19, true);
    round(g, m.big ? 'ONE ROAD' : '2025', R * 0.72, R * 0.19, false);
    g.textAlign = 'center';
    g.font = `800 ${R * (m.big ? 0.36 : 0.56)}px Jakarta`;
    g.fillText(m.day, 0, R * (m.big ? 0.04 : 0.3));
    g.font = `800 ${R * (m.big ? 0.36 : 0.2)}px Jakarta`;
    g.fillText(m.month, 0, R * (m.big ? 0.36 : -0.22));
    if (!m.big) {
      // The waves that cancel the stamp.
      for (let k = 0; k < 5; k++) {
        g.beginPath();
        for (let x = 0; x <= R * 1.25; x += 12) g.lineTo(-R * 1.08 - x, (k - 2) * R * 0.27 + Math.sin(x / (R * 0.12)) * R * 0.05);
        g.stroke();
      }
    }
    // Ink never takes evenly on paper.
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'destination-out';
    const r = rng(R + m.x);
    for (let i = 0; i < 1500; i++) {
      g.globalAlpha = r() * 0.55;
      g.beginPath();
      g.ellipse(r() * w * q, r() * h * q, 0.8 + r() ** 5 * 15, 0.8 + r() ** 4 * 6, r() * 3, 0, 7);
      g.fill();
    }
  });
}
function cardBack(g, W, H, p) {
  g.fillStyle = '#f7f0da';
  g.beginPath();
  g.roundRect(0, 0, W, H, 0.9);
  g.fill();
  glow(g, W * 0.3, H * 0.2, W * 0.7, 'rgba(255,255,255,.6)');
  g.strokeStyle = 'rgba(47,58,61,.5)';
  g.lineWidth = 0.28;
  g.beginPath();
  g.moveTo(W * 0.6, 7);
  g.lineTo(W * 0.6, H - 7);
  for (let k = 0; k < 4; k++) {
    g.moveTo(W * 0.65, H * 0.56 + k * 7);
    g.lineTo(W - 6, H * 0.56 + k * 7);
  }
  g.stroke();
  // The stamp: a small mountain, a frame, teeth.
  const [sx, sy, sw, sh] = [W - 21, 6, 15, 18.4];
  g.save();
  g.fillStyle = '#fffdf4';
  g.shadowColor = 'rgba(40,40,30,.4)';
  g.shadowBlur = 5;
  g.fillRect(sx, sy, sw, sh);
  g.restore();
  g.fillStyle = '#f7f0da';
  for (let x = 0; x <= sw + 0.1; x += 1.5) for (const y of [0, sh]) blob(g, sx + x, sy + y, 0.46, '#f7f0da');
  for (let y = 0; y <= sh + 0.1; y += 1.53) for (const x of [0, sw]) blob(g, sx + x, sy + y, 0.46, '#f7f0da');
  g.save();
  g.beginPath();
  g.rect(sx + 1.5, sy + 1.5, sw - 3, sh - 3);
  g.clip();
  g.fillStyle = '#f3c25b';
  g.fillRect(sx, sy, sw, sh);
  blob(g, sx + 10, sy + 6, 2.2, '#fff0c4');
  for (const [c, y, pts] of [['#e88f55', 9, [0, 4, 9, 0, 15, 5]], ['#24505c', 12, [0, 3, 6, 0, 15, 4]]]) {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(sx + pts[0], sy + y + pts[1]);
    g.lineTo(sx + pts[2], sy + y + pts[3]);
    g.lineTo(sx + pts[4], sy + y + pts[5]);
    g.lineTo(sx + 15, sy + 20);
    g.lineTo(sx, sy + 20);
    g.fill();
  }
  g.restore();
  const m = postmark({ r: 400, a: 8, x: 77, top: 'DAY SIX', day: '8', month: 'AUG' });
  g.globalAlpha = 0.72;
  g.drawImage(m, W - 45, 3.6, 34, (34 * m.height) / m.width);
  g.globalAlpha = 1;
  g.fillStyle = '#28486e';
  g.font = '600 7.6px Caveat';
  const lines = wrapText(g, p.note, W * 0.6 - 11);
  const top = H / 2 - ((lines.length + 1.2) * 8.7) / 2 + 6.5;
  lines.forEach((l, i) => g.fillText(l, 6.5, top + i * 8.7));
  g.fillText(p.by, W * 0.6 - 15, top + lines.length * 8.7 + 1.6);
  g.fillText('Home', W * 0.67, H * 0.56 - 1);
}
/** The car, cut out of paper, seen from above, with the canoe on its roof. */
function car(world) {
  const q = 0.5;
  const paint = canvas(560 * q, 300 * q, (g) => {
    g.scale(q, q);
    g.translate(280, 150);
    const body = (grow) => {
      g.beginPath();
      g.roundRect(-196 - grow, -88 - grow, 392 + grow * 2, 176 + grow * 2, [54 + grow, 62 + grow, 62 + grow, 54 + grow]);
    };
    const boat = (grow) => {
      g.beginPath();
      g.moveTo(-238 - grow, 0);
      g.quadraticCurveTo(-120, -58 - grow, 0, -58 - grow);
      g.quadraticCurveTo(120, -58 - grow, 238 + grow, 0);
      g.quadraticCurveTo(120, 58 + grow, 0, 58 + grow);
      g.quadraticCurveTo(-120, 58 + grow, -238 - grow, 0);
    };
    g.fillStyle = '#fffaf0';
    body(16);
    g.fill();
    boat(16);
    g.fill();
    for (const [x, y] of [[104, -98], [104, 98], [-112, -98], [-112, 98]]) {
      g.fillStyle = '#23292c';
      g.beginPath();
      g.roundRect(x - 34, y - 11, 68, 22, 8);
      g.fill();
    }
    g.fillStyle = fade(g, 0, -88, 0, 88, [[0, '#ec6450'], [0.5, '#d6432f'], [1, '#a52d22']]);
    body(0);
    g.fill();
    g.fillStyle = '#27424c';
    g.beginPath();
    g.moveTo(64, -70);
    g.quadraticCurveTo(116, 0, 64, 70);
    g.lineTo(34, 58);
    g.lineTo(34, -58);
    g.fill();
    g.beginPath();
    g.roundRect(-150, -62, 32, 124, 12);
    g.fill();
    for (const y of [-58, 58]) blob(g, 184, y, 13, '#ffeaa8');
    g.save();
    g.shadowColor = 'rgba(60,10,10,.6)';
    g.shadowBlur = 8;
    g.shadowOffsetX = 5;
    g.shadowOffsetY = 7;
    g.fillStyle = fade(g, 0, -58, 0, 58, [[0, '#f6c663'], [0.5, '#e5a53c'], [1, '#b87722']]);
    boat(0);
    g.fill();
    g.restore();
    g.strokeStyle = '#8a5516';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(-226, 0);
    g.lineTo(226, 0);
    for (const x of [-110, -36, 38, 112]) {
      const y = 50 * (1 - (x / 238) ** 2);
      g.moveTo(x, -y);
      g.lineTo(x, y);
    }
    g.stroke();
    g.strokeStyle = '#2b3236';
    g.lineWidth = 9;
    for (const x of [-70, 74]) {
      g.beginPath();
      g.moveTo(x, -76);
      g.lineTo(x, 76);
      g.stroke();
    }
  });
  const sh = canvas(280, 150, (g) => {
    g.filter = 'blur(9px)';
    g.fillStyle = 'rgba(24,34,30,.7)';
    g.beginPath();
    g.roundRect(36, 26, 208, 98, 34);
    g.fill();
  });
  const both = { sh: lay(world, sh, 0, 0, 560, '', 6), e: lay(world, paint, 0, 0, 560, '', 7) };
  for (const e of Object.values(both)) e.style.transformOrigin = '50% 50%';
  return both;
}

// ---- One moment ---------------------------------------------------------------------------------
function frame(t) {
  const shot = cameraAt(STOPS, t, LINE, FOLLOW);
  // The stamp comes down hard enough to feel.
  let jolt = 0;
  for (const m of MARKS) {
    const s = t - stamped(m) - 0.13;
    if (s > 0 && s < 0.6) jolt = Math.sin(s * 46) * Math.exp(-s * 11);
  }
  look({ ...shot.pose, y: shot.pose.y + jolt * shot.pose.w * 0.0036 });
  const { z } = view;
  unfold(t);
  const i = shot.i;
  const open = t >= OPEN.out[1];

  // The route, and the car that draws it.
  route(i);
  const c = i > 2;
  show(V.car.e, c);
  show(V.car.sh, c);
  if (c) {
    const [x, y] = along(LINE.pts, i);
    let [dx, dy] = [0, 0];
    for (let k = -9; k <= 9; k += 3) {
      const d = along(LINE.dir, i + k - 5);
      dx += d[0];
      dy += d[1];
    }
    const a = Math.atan2(dy, dx) / RAD;
    // It bounces a little on the way.
    const run = shot.moving ? 1 + 0.012 * Math.sin(i * 0.9) : 1;
    const put = (e, ox, oy) => {
      e.style.transform = `translate(${(x + ox).toFixed(1)}px,${(y + oy).toFixed(1)}px) translate(-50%,-50%) rotate(${a.toFixed(2)}deg) scale(${run.toFixed(4)})`;
    };
    put(V.car.e, 0, 0);
    put(V.car.sh, 26, 34);
  }

  for (const w of V.titles) {
    const k = smooth(0, 0.9, t - stopAt(w.in).at + 1.5);
    show(w.e, k > 0);
    css(w.e, 'opacity', k.toFixed(3));
  }
  for (const m of V.marks) {
    const s = t - stamped(m);
    show(m.e, s > 0);
    if (s <= 0) continue;
    const k = clamp(s / 0.13);
    const e = k * k;
    m.e.style.transformOrigin = '55% 50%';
    m.e.style.transform = `scale(${mix(1.55, 1, e).toFixed(4)})`;
    css(m.e, 'opacity', (mix(0, 0.84, e)).toFixed(3));
  }

  let near01 = 0;
  for (const p of V.prints) {
    const s = t - p.land;
    show(p.e, s > 0);
    if (s <= 0) continue;
    const st = p.stop;
    const close = st ? smooth(st.leave + st.go * 0.3, st.at, t) * (1 - smooth(st.until, st.until + 0.9, t)) : 0;
    near01 = Math.max(near01, close);
    // Dealt onto the map: it slides in, turning, and stops.
    const k = 1 - (1 - clamp(s / 0.75)) ** 3.4;
    const [fx, fy, fr] = p.from;
    p.e.style.transform = `translate(-50%,-50%) translate(${(fx * (1 - k)).toFixed(1)}px,${(fy * (1 - k)).toFixed(1)}px) rotate(${(p.r + fr * (1 - k)).toFixed(3)}deg) scale(${(1 + (1 - k) * 0.1 + close * 0.02).toFixed(4)})`;
    css(p.card, 'opacity', clamp(s * 9).toFixed(3));
    css(p.sh, 'opacity', clamp(s * 5).toFixed(3));
    css(p.e, 'zIndex', close > 0.001 ? 41 : p.z);
    const up = 20 + (1 - k) * 120 + close * 30;
    p.sh.style.transform = `translate(${up.toFixed(1)}px,${(up * 1.3).toFixed(1)}px)`;
    sharp(p.faces, p.w * z);
    if (st?.flip) {
      const over = inOut(clamp((t - st.at - st.flip[0]) / 0.9)) - inOut(clamp((t - st.at - st.flip[1]) / 0.9));
      css(p.card, 'transform', `rotateY(${(over * 180).toFixed(2)}deg) scale(${(1 + 0.05 * Math.sin(Math.PI * over)).toFixed(4)})`);
    }
    if (p.movie) film(p, t);
  }
  css(V.dim, 'opacity', (near01 * 0.6).toFixed(3));
  show(V.dim, near01 > 0.002);

  // Clouds going over.
  const over = open ? smooth(OPEN.out[1], OPEN.out[1] + 2, t) : 0;
  for (const c2 of V.clouds) {
    const x = ((c2.x + t * c2.v + 9000) % 24000) - 6500;
    c2.e.style.transform = `translate(${x.toFixed(1)}px,${(c2.y - t * 14).toFixed(1)}px)`;
    css(c2.e, 'opacity', (0.17 * over).toFixed(3));
    show(c2.e, over > 0);
  }
  css($('night'), 'opacity', Math.max(1 - smooth(0, 0.9, t), smooth(LENGTH - 1.2, LENGTH - 0.05, t)).toFixed(3));
}
const stamped = (m) => stopAt(m.in).at + (m.big ? 0.9 : 0.35);
function film(p, t) {
  const st = p.stop;
  const s = t - st.at + 0.7;
  const here = s > 0 && t < st.until + 1;
  show(p.movie, here);
  if (!here) return;
  const f = Math.round(Math.min(s, st.hold + 1.6) * 30) / 30;
  if (p.filmed === f) return;
  p.filmed = f;
  p.movieAt(p.movie.getContext('2d'), p.movie.width, p.movie.height, f);
}
/** Marker pen: a red line with a darker edge, and darker again where it crosses itself. */
function inked(g, from, to) {
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const run = (w, c) => {
    g.lineWidth = w;
    g.strokeStyle = c;
    g.beginPath();
    for (let q = Math.floor(from); q <= to; q++) g.lineTo(LINE.pts[q][0], LINE.pts[q][1]);
    g.lineTo(...along(LINE.pts, to));
    g.stroke();
  };
  run(150, 'rgba(250,244,226,.85)');
  run(108, '#b3301f');
  run(92, RED);
  g.lineCap = 'butt';
  run(30, 'rgba(240,108,84,.55)');
}
function route(i) {
  const key = i.toFixed(1);
  show(V.route, i > 2);
  if (V.route.key !== key) {
    V.route.key = key;
    const g = V.route.getContext('2d');
    const k = V.route.width / MAP.w;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, MAP.w, MAP.h);
    if (i > 2) inked(g, 0, i);
  }
}
begin({
  fonts: ['800 100px Jakarta', '700 40px Jakarta', 'italic 500 40px Newsreader', '600 40px Caveat'],
  build,
  frame,
  length: () => LENGTH,
  still: 1.6,
});
