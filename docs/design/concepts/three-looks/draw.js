// Drawing tools for the stand-in photos: nobody real. Seeded, so they are the same every time.
/** The size a scene is drawn in, set before each one. */
let PW = 960;
let PH = 720;
let SHARP = 1.75;

function sky(g, stops, h = PH) {
  const s = g.createLinearGradient(0, 0, 0, h);
  stops.forEach(([p, col]) => {
    s.addColorStop(p, col);
  });
  g.fillStyle = s;
  g.fillRect(0, 0, PW, PH);
}
function glow(g, x, y, r, col, mode = 'screen') {
  g.save();
  g.globalCompositeOperation = mode;
  const s = g.createRadialGradient(x, y, 0, x, y, r);
  s.addColorStop(0, col);
  s.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = s;
  g.fillRect(0, 0, PW, PH);
  g.restore();
}
function blurred(g, px, fn) {
  g.save();
  g.filter = `blur(${px * SHARP}px)`;
  fn();
  g.restore();
}
function blob(g, x, y, r, col) {
  if (r <= 0) return;
  g.fillStyle = col;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
}
function trees(g, r, y, n, cols, size) {
  for (let i = 0; i < n; i++) {
    const x = (i + r()) * (PW / n);
    const s = size * (0.7 + r() * 0.7);
    for (let k = 0; k < 6; k++)
      blob(g, x + (r() - 0.5) * s * 1.3, y - s * (0.3 + r() * 0.9), s * (0.35 + r() * 0.3), cols[Math.floor(r() * cols.length)]);
  }
}
function bokeh(g, r, n, cols, y0, y1, s0, s1, a = 0.5) {
  g.save();
  g.globalCompositeOperation = 'screen';
  for (let i = 0; i < n; i++) {
    g.globalAlpha = a * (0.35 + r() * 0.65);
    blob(g, r() * PW, y0 + r() * (y1 - y0), s0 + r() * (s1 - s0), cols[Math.floor(r() * cols.length)]);
  }
  g.restore();
}

/** A tapered limb. */
function limb(g, x1, y1, r1, x2, y2, r2, col) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  g.fillStyle = col;
  g.beginPath();
  g.arc(x1, y1, r1, a + Math.PI / 2, a - Math.PI / 2);
  g.arc(x2, y2, r2, a - Math.PI / 2, a + Math.PI / 2);
  g.closePath();
  g.fill();
}

/**
 * A figure. Angles in degrees from straight down, positive toward the right of the picture.
 * o: x, y (feet), h, age, lean, legs [[hip, knee], [hip, knee]], arms [[shoulder, elbow], ...],
 * shirt, pants, skin, hair, tail (ponytail), back (seen from behind), number, gown
 */
function figure(g, o) {
  const big = o.age >= 14;
  const head = o.h * (big ? 0.075 : 0.118 - o.age * 0.0028);
  const legL = o.h * (big ? 0.47 : 0.36 + o.age * 0.007);
  const torso = o.h - legL - head * 2.25;
  const w = o.h * (big ? 0.066 : 0.085);
  const rad = (d) => (d * Math.PI) / 180;
  const lean = rad(o.lean || 0);
  const hip = { x: o.x, y: o.y - legL * (o.crouch ? 1 - o.crouch : 1) - (o.up || 0) };
  const neck = { x: hip.x + Math.sin(lean) * torso, y: hip.y - Math.cos(lean) * torso };
  const shade = o.sil;
  const skin = shade || o.skin || '#e2ad86';
  const shirt = shade || o.shirt || '#e0a526';
  const pants = shade || o.pants || '#33415e';
  const hair = shade || o.hair || '#4a2f20';
  const shoe = shade || o.shoe || '#f3efe6';
  const leg = ([a, b], side) => {
    const hx = hip.x + side * w * 0.5;
    const kx = hx + Math.sin(rad(a)) * legL * 0.5;
    const ky = hip.y + Math.cos(rad(a)) * legL * 0.5;
    const fx = kx + Math.sin(rad(b)) * legL * 0.47;
    const fy = ky + Math.cos(rad(b)) * legL * 0.47;
    limb(g, kx, ky, w * 0.42, fx, fy, w * 0.27, o.shorts ? skin : pants);
    limb(g, hx, hip.y, w * 0.62, kx, ky, w * 0.46, pants);
    if (o.shorts) limb(g, fx - (fx - kx) * 0.55, fy - (fy - ky) * 0.55, w * 0.36, fx, fy, w * 0.29, shade || o.socks || '#f3efe6');
    const dir = o.face || 1;
    limb(g, fx, fy + w * 0.12, w * 0.3, fx + dir * w * (o.back ? 0.1 : 0.62), fy + w * 0.2, w * 0.22, shoe);
  };
  const arm = ([a, b], side) => {
    const sx = neck.x + side * w * 0.95;
    const sy = neck.y + w * 0.45;
    const L = torso * 0.56;
    const ex = sx + Math.sin(rad(a)) * L;
    const ey = sy + Math.cos(rad(a)) * L;
    const hx = ex + Math.sin(rad(b)) * L * 0.95;
    const hy = ey + Math.cos(rad(b)) * L * 0.95;
    limb(g, ex, ey, w * 0.27, hx, hy, w * 0.2, o.sleeves ? shirt : skin);
    limb(g, sx, sy, w * 0.4, ex, ey, w * 0.3, shirt);
    blob(g, hx, hy, w * 0.25, skin);
    return { x: hx, y: hy };
  };
  const legs = o.legs || [[-5, -2], [6, 2]];
  const arms = o.arms || [[-14, -6], [14, 6]];
  const hands = [];
  if (!o.armless) hands[0] = arm(arms[0], -1);
  if (!o.gown) {
    leg(legs[0], -1);
    leg(legs[1], 1);
  } else {
    leg(legs[0], -0.6);
    leg(legs[1], 0.6);
  }
  // Body, a little wider at the shoulders.
  g.fillStyle = shirt;
  g.beginPath();
  const px = Math.cos(lean);
  const py = Math.sin(lean);
  const sw = w * 1.18;
  const hw = o.gown ? w * 1.9 : w * 1.0;
  const hem = o.gown ? { x: hip.x, y: hip.y + legL * 0.72 } : { x: hip.x, y: hip.y + w * 0.4 };
  g.moveTo(neck.x - px * sw, neck.y - py * sw + w * 0.5);
  g.quadraticCurveTo(neck.x - px * sw * 0.7, neck.y - w * 0.1, neck.x, neck.y - w * 0.1);
  g.quadraticCurveTo(neck.x + px * sw * 0.7, neck.y - w * 0.1, neck.x + px * sw, neck.y + py * sw + w * 0.5);
  g.lineTo(hem.x + hw, hem.y);
  g.quadraticCurveTo(hem.x, hem.y + w * 0.35, hem.x - hw, hem.y);
  g.closePath();
  g.fill();
  if (!shade) {
    const lit = g.createLinearGradient(hip.x - w * 1.4, 0, hip.x + w * 1.4, 0);
    const L = o.light === -1;
    lit.addColorStop(0, L ? 'rgba(255,225,170,.38)' : 'rgba(20,10,30,.34)');
    lit.addColorStop(0.55, 'rgba(0,0,0,0)');
    lit.addColorStop(1, L ? 'rgba(20,10,30,.34)' : 'rgba(255,225,170,.38)');
    g.fillStyle = lit;
    g.fill();
  }
  if (o.number && !shade) {
    g.fillStyle = '#fffaf0';
    g.font = `800 ${torso * 0.42}px "Plus Jakarta Sans Variable", sans-serif`;
    g.textAlign = 'center';
    g.fillText(o.number, (hip.x + neck.x) / 2, (hip.y + neck.y) / 2 + torso * 0.14);
  }
  if (!o.armless) hands[1] = arm(arms[1], 1);
  // Head and hair.
  const hx = neck.x + Math.sin(lean) * head * 1.2 + (o.nod || 0) * head;
  const hy = neck.y - head * 1.12;
  limb(g, neck.x, neck.y, head * 0.36, hx, hy, head * 0.36, skin);
  if (o.tail) {
    const d = -(o.face || 1);
    g.strokeStyle = hair;
    g.lineCap = 'round';
    g.lineWidth = head * 0.55;
    g.beginPath();
    g.moveTo(hx + d * head * 0.75, hy - head * 0.45);
    g.quadraticCurveTo(hx + d * head * (1.5 + o.tail), hy - head * 0.5, hx + d * head * (1.35 + o.tail * 1.3), hy + head * (1.1 - o.tail));
    g.stroke();
  }
  g.fillStyle = skin;
  g.beginPath();
  g.ellipse(hx, hy, head * 0.9, head, 0, 0, 7);
  g.fill();
  g.fillStyle = hair;
  g.beginPath();
  if (o.back) g.ellipse(hx, hy - head * 0.06, head * 0.99, head * 1.04, 0, 0, 7);
  else {
    const f = o.face || 1;
    g.arc(hx, hy - head * 0.1, head * 1.02, Math.PI * (f > 0 ? 0.62 : 1.05), Math.PI * (f > 0 ? 1.95 : 0.38 + 2));
    g.quadraticCurveTo(hx + f * head * 0.2, hy - head * 0.55, hx - f * head * 0.55, hy + head * 0.5);
  }
  g.fill();
  if (!o.back && !shade && head > 13) {
    const f = o.face || 1;
    g.strokeStyle = 'rgba(70,35,20,.85)';
    g.lineWidth = Math.max(1.6, head * 0.085);
    g.lineCap = 'round';
    for (const e of [0.12, 0.62]) {
      g.beginPath();
      g.arc(hx + f * head * e, hy + head * 0.05, head * 0.13, Math.PI * 1.1, Math.PI * 1.9);
      g.stroke();
    }
    g.beginPath();
    g.arc(hx + f * head * 0.38, hy + head * 0.3, head * 0.27, Math.PI * 0.12, Math.PI * 0.88);
    g.stroke();
    blob(g, hx + f * head * 0.02, hy + head * 0.36, head * 0.15, 'rgba(230,90,70,.25)');
  }
  if (o.cap) {
    g.fillStyle = shade || '#1c2036';
    g.beginPath();
    g.moveTo(hx - head * 1.5, hy - head * 0.85);
    g.lineTo(hx, hy - head * 1.4);
    g.lineTo(hx + head * 1.5, hy - head * 0.85);
    g.lineTo(hx, hy - head * 0.35);
    g.closePath();
    g.fill();
  }
  return { hands, head: { x: hx, y: hy, r: head }, neck, hip, w };
}

function ballAt(g, x, y, r) {
  const s = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  s.addColorStop(0, '#fff');
  s.addColorStop(1, '#b9b7b8');
  g.fillStyle = s;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = '#23242c';
  for (let i = 0; i < 6; i++) {
    const a = i * 1.2566 + 0.4;
    const d = i === 5 ? 0 : r * 0.86;
    g.beginPath();
    for (let k = 0; k < 5; k++) {
      const b = a + k * 1.2566;
      g.lineTo(x + Math.cos(a) * d + Math.cos(b) * r * 0.34, y + Math.sin(a) * d + Math.sin(b) * r * 0.34);
    }
    g.fill();
  }
  g.restore();
}
function shadow(g, x, y, w, a = 0.35, dx = 0) {
  blurred(g, 7, () => {
    g.fillStyle = `rgba(20,14,10,${a})`;
    g.beginPath();
    g.ellipse(x + dx, y, w, w * 0.18, 0, 0, 7);
    g.fill();
  });
}

/** Smooth bumps along a line: hills, treetops, drifting fog. */
function bumps(seed) {
  const r = rng(seed);
  const v = Array.from({ length: 256 }, r);
  const at = (x) => {
    const i = Math.floor(x);
    const k = x - i;
    return mix(v[i & 255], v[(i + 1) & 255], k * k * (3 - 2 * k));
  };
  return (x, oct = 3) => {
    let s = 0;
    let a = 0.5;
    let n = 0;
    for (let k = 0; k < oct; k++) {
      s += at(x * 2 ** k + k * 37) * a;
      n += a;
      a *= 0.5;
    }
    return s / n;
  };
}
function fade(g, x0, y0, x1, y1, stops) {
  const s = g.createLinearGradient(x0, y0, x1, y1);
  stops.forEach(([p, c]) => s.addColorStop(p, c));
  return s;
}
/** A line of hills, lighter toward the foot, where haze lies. */
function ridge(g, { y, amp, wide = 260, seed, col, foot, oct = 4, base = PH }) {
  const n = bumps(seed);
  g.fillStyle = foot ? fade(g, 0, y - amp, 0, base, [[0, col], [1, foot]]) : col;
  g.beginPath();
  g.moveTo(0, base);
  for (let x = 0; x <= PW; x += 3) g.lineTo(x, y - amp * n(x / wide, oct));
  g.lineTo(PW, base);
  g.fill();
}
function fir(g, x, y, h, col, r) {
  g.fillStyle = col;
  g.beginPath();
  g.moveTo(x, y - h);
  const n = Math.max(5, Math.round(h / 16));
  const w = h * 0.21;
  const side = (s) => {
    for (let i = 0; i < n; i++) {
      const k = (i + 1) / n;
      const out = w * k ** 0.85 * (0.8 + r() * 0.4);
      g.lineTo(x + s * out, y - h * (1 - k) * 0.94 - r() * 3);
      g.lineTo(x + s * out * 0.55, y - h * (1 - k) * 0.94 - h * 0.012);
    }
  };
  side(1);
  g.lineTo(x + h * 0.012, y + 3);
  g.lineTo(x - h * 0.012, y + 3);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(x, y - h);
  side(-1);
  g.lineTo(x, y);
  g.fill();
}
/** Glints lying on water, closer together toward the horizon. */
function glints(g, r, x, wide, y0, y1, n, col) {
  for (let i = 0; i < n; i++) {
    const k = r() ** 1.6;
    const y = mix(y0, y1, k);
    const w = (10 + r() * 60) * (0.25 + k);
    const px = x + (r() + r() - 1) * wide * (0.35 + k * 0.8);
    g.globalAlpha = 0.25 + r() * 0.65;
    g.fillStyle = col;
    g.beginPath();
    g.ellipse(px, y, w, 0.8 + k * 3, 0, 0, 7);
    g.fill();
  }
  g.globalAlpha = 1;
}
/** Shafts of light from one place. */
function shafts(g, r, x, y, from, to, n, len, col, a = 0.5) {
  g.save();
  g.globalCompositeOperation = 'screen';
  g.filter = `blur(${9 * SHARP}px)`;
  for (let i = 0; i < n; i++) {
    const an = mix(from, to, (i + r()) / n);
    const w = (0.012 + r() * 0.03) * Math.PI;
    const s = g.createRadialGradient(x, y, 0, x, y, len);
    s.addColorStop(0, col);
    s.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = a * (0.35 + r() * 0.65);
    g.fillStyle = s;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(an - w) * len, y + Math.sin(an - w) * len);
    g.lineTo(x + Math.cos(an + w) * len, y + Math.sin(an + w) * len);
    g.fill();
  }
  g.restore();
}
/** Someone against the light: a bright edge on the side the light comes from. */
function backlit(g, o, dark, rim, dx, dy) {
  figure(g, { ...o, sil: rim, x: o.x + dx, y: o.y + dy });
  return figure(g, { ...o, sil: dark });
}
/** The print's own light: soft corners, the film's color, a little bloom and grain. */
const FILMS = {
  // Faded: blacks gone brown, a pink-gold cast.
  old: { lift: 'rgba(120,58,40,.2)', wash: 'rgba(255,190,120,.14)', edge: 'rgba(60,20,20,.36)', grain: 17, bloom: 0.2 },
  // A one-hour print: warm, strong.
  mid: { lift: 'rgba(60,30,40,.08)', wash: 'rgba(255,180,100,.07)', edge: 'rgba(25,8,18,.4)', grain: 17, bloom: 0.16 },
  new: { lift: 'rgba(20,20,40,.03)', wash: 'rgba(255,220,180,.02)', edge: 'rgba(12,8,20,.34)', grain: 8, bloom: 0.14 },
};
function develop(g, film, r) {
  const f = FILMS[film];
  const c = g.canvas;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  // Bright things bleed a little.
  const small = canvas(c.width / 8, c.height / 8, (s, w, h) => s.drawImage(c, 0, 0, w, h));
  g.globalCompositeOperation = 'soft-light';
  g.globalAlpha = f.bloom * 2.2;
  g.filter = `blur(${c.width / 90}px)`;
  g.drawImage(small, 0, 0, c.width, c.height);
  g.restore();
  g.save();
  g.globalCompositeOperation = 'lighten';
  g.fillStyle = f.lift.replace(/,[^,]*\)$/, ',1)');
  g.globalAlpha = +/,([\d.]+)\)$/.exec(f.lift)[1];
  g.fillRect(0, 0, PW, PH);
  g.restore();
  g.fillStyle = f.wash;
  g.fillRect(0, 0, PW, PH);
  const v = g.createRadialGradient(PW / 2, PH / 2, PH * 0.45, PW / 2, PH / 2, Math.hypot(PW, PH) * 0.56);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, f.edge);
  g.fillStyle = v;
  g.fillRect(0, 0, PW, PH);
  const d = g.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < d.data.length; i += 4) {
    const n = (r() - 0.5) * f.grain;
    d.data[i] += n;
    d.data[i + 1] += n;
    d.data[i + 2] += n;
  }
  g.putImageData(d, 0, 0);
}
/** Draws one photo at `px` pixels wide. A scene is a function, or { size: [w, h], draw }. */
function makePhoto(scene, name, px, film = 'mid') {
  const s = typeof scene === 'function' ? { size: [960, 720], draw: scene } : scene;
  [PW, PH] = s.size;
  SHARP = px / PW;
  return canvas(px, (px * PH) / PW, (g) => {
    g.scale(SHARP, SHARP);
    s.draw(g, rng(name.length * 977 + name.charCodeAt(0) * 31));
    develop(g, film, rng(77 + name.charCodeAt(1)));
  });
}
