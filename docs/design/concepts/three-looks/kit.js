// Shared by the three samples: the line, the camera, the prints and the clock.
// Everything on screen is worked out from t alone: frame(t). Nothing here remembers the moment before.
const $ = (id) => document.getElementById(id);
const TAU = Math.PI * 2;
const RAD = Math.PI / 180;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => {
  const k = clamp((v - a) / (b - a));
  return k * k * (3 - 2 * k);
};
/** Off and on again softly: nought at both ends, one in the middle stretch. */
const inOut = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
/** A thing let go: overshoots and settles, still at the end. */
const spring = (s, hz = 2.4, damp = 5) => (s <= 0 ? 0 : 1 - Math.exp(-damp * s) * Math.cos(TAU * hz * s));
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  if (draw) draw(c.getContext('2d'), c.width, c.height);
  return c;
}
function div(cls, parent, css = {}) {
  const e = document.createElement('div');
  e.className = cls;
  for (const k in css) k.startsWith('--') ? e.style.setProperty(k, css[k]) : (e.style[k] = css[k]);
  parent.appendChild(e);
  return e;
}
/** Sets a style only when it changes, so still things cost nothing. */
function css(e, name, v) {
  const key = `$${name}`;
  if (e[key] === v) return;
  e[key] = v;
  e.style[name] = v;
}
const show = (e, on) => css(e, 'visibility', on ? 'visible' : 'hidden');

// ---- The line ---------------------------------------------------------------------------------
const STEP = 12;
/** One course from curves: points STEP apart, which way each one goes, and a calmer path for the camera. */
function makeLine(start, curves, calmBy = 110) {
  const raw = [];
  let p = start;
  curves.forEach((c, si) => {
    const n = 200;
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
  const sum = [[0, 0]];
  for (const q of pts) sum.push([sum.at(-1)[0] + q[0], sum.at(-1)[1] + q[1]]);
  const calm = pts.map((_, i) => {
    const w = Math.min(calmBy, i, N - 1 - i);
    return [0, 1].map((k) => (sum[i + w + 1][k] - sum[i - w][k]) / (2 * w + 1));
  });
  return { pts, dir, calm, N, at: (seg) => { const i = pts.findIndex((q) => q[2] >= seg); return i < 0 ? N - 1 : i; } };
}
const along = (arr, i) => {
  const c = clamp(i, 0, arr.length - 1);
  const a = Math.floor(c);
  const b = Math.min(a + 1, arr.length - 1);
  return [mix(arr[a][0], arr[b][0], c - a), mix(arr[a][1], arr[b][1], c - a)];
};
/** A name from names.json, set down in the world at a size. */
function placed(word, x, y, size) {
  const k = size / 100;
  const at = (c) => c.map((v, i) => v * k + (i % 2 ? y : x));
  return {
    start: at(word.start),
    curves: word.curves.map(at),
    marks: word.marks.map((m) => ({ start: at(m.start), curves: m.curves.map(at), after: m.after })),
    k,
  };
}

// ---- The camera ---------------------------------------------------------------------------------
/**
 * Stops: { x, y, w (how much of the world is across the picture), rot, tilt, hold, go, by, i }.
 * by: 'fly' straight there, 'line' along the line, 'cut' at once. i: how far the line has come by then.
 * punch: how much a cut lands too close, settling in a moment.
 */
function timed(stops) {
  let t = 0;
  stops.forEach((s, k) => {
    s.k = k;
    s.i ??= k ? stops[k - 1].i : 0;
    s.leave = t;
    s.at = t + (s.go || 0);
    t = s.at + s.hold;
    s.until = t;
  });
  return t;
}
/** Never quite still: a slow push in for as long as it holds, already moving as it arrives. */
function held(s, t) {
  const h = (t - s.at) / Math.max(s.hold, 1);
  const c = Math.max(-0.6, Math.min(1.5, h));
  const p = s.by === 'cut' && t >= s.at ? (s.punch || 0) * Math.exp(-(t - s.at) * 7) : 0;
  return {
    x: s.x + (s.dx || 0) * c,
    y: s.y + (s.dy || 0) * c,
    w: s.w * (1 - (s.push ?? 0.05) * c) * (1 - p),
    rot: s.rot + (s.roll ?? 0.6) * c,
    tilt: s.tilt || 0,
  };
}
function cameraAt(stops, t, line, follow) {
  let k = stops.findIndex((s) => t < s.until);
  if (k < 0) k = stops.length - 1;
  const b = stops[k];
  const a = stops[Math.max(0, k - 1)];
  if (t >= b.at || k === 0) return { pose: held(b, t), i: b.i ?? 0, stop: b, from: a, moving: 0, u: 1 };
  const u = clamp((t - b.leave) / b.go);
  const e = b.ease ? b.ease(u) : inOut(u);
  const A = held(a, t);
  const B = held(b, t);
  const pose = {
    x: mix(A.x, B.x, e),
    y: mix(A.y, B.y, e),
    w: Math.exp(mix(Math.log(A.w), Math.log(B.w), e)),
    rot: mix(A.rot, B.rot, e),
    tilt: mix(A.tilt, B.tilt, e),
  };
  let i = b.i ?? 0;
  const ai = a.i ?? 0;
  if (b.by === 'line') {
    i = mix(ai, i, b.run ? b.run(u) : smooth(0.02, 0.96, u) * 0.55 + inOut(clamp((u - 0.04) / 0.94)) * 0.45);
    // near: how closely it keeps to the line on the way, rather than going straight there.
    const w = smooth(0, follow.join || 0.34, u) * (1 - smooth(follow.part || 0.56, 1, u)) * (b.near ?? 1);
    const c = along(line.calm, i + (follow.ahead || 0));
    const c2 = along(line.calm, i + 70);
    pose.x = mix(pose.x, c[0], w);
    pose.y = mix(pose.y, c[1], w);
    pose.w = Math.exp(mix(Math.log(pose.w), Math.log(b.follow || follow.w), w));
    pose.tilt = mix(pose.tilt, follow.tilt, w);
    pose.rot += w * clamp((-(c2[1] - c[1]) / 700) * -follow.bank, -follow.bank, follow.bank);
  } else {
    i = mix(ai, i, inOut(u));
    if (b.lift) {
      // A hop between two photos rises a little on the way.
      pose.w *= 1 + b.lift * Math.sin(Math.PI * e);
    }
  }
  return { pose, i, stop: b, from: a, moving: Math.sin(Math.PI * u), u };
}
let view = null;
/** Points the world at the camera, and keeps what is needed to find a place on the screen. */
function look(pose) {
  const W = innerWidth;
  const H = innerHeight;
  const z = Math.min(W / pose.w, H / ((pose.w * 9) / 16));
  const P = Math.max(W, (H * 16) / 9) * 1.15;
  view = { W, H, z, cam: pose, P, u: Math.min(W, (H * 16) / 9) / 1920 };
  css($('stage'), 'perspective', `${P}px`);
  $('world').style.transform = `translate(${W / 2}px,${H / 2}px) rotateX(${pose.tilt.toFixed(3)}deg) scale(${z.toFixed(6)}) rotate(${pose.rot.toFixed(4)}deg) translate(${(-pose.x).toFixed(2)}px,${(-pose.y).toFixed(2)}px)`;
  return view;
}
function project(x, y) {
  const { W, H, z, cam, P } = view;
  const r = cam.rot * RAD;
  const dx = (x - cam.x) * z;
  const dy = (y - cam.y) * z;
  const px = dx * Math.cos(r) - dy * Math.sin(r);
  const py = dx * Math.sin(r) + dy * Math.cos(r);
  const a = cam.tilt * RAD;
  const f = P / (P - py * Math.sin(a));
  return [W / 2 + px * f, H / 2 + py * Math.cos(a) * f, f * z];
}
/** Something nearer the lens than the page: it slides by faster than what lies on it. */
function near(e, x, y, depth, rest) {
  const c = view.cam;
  e.style.transform = `translate(${(x + (x - c.x) * depth).toFixed(1)}px,${(y + (y - c.y) * depth).toFixed(1)}px) translate(-50%,-50%) ${rest}`;
}

// ---- Things on the page -------------------------------------------------------------------------
/** A picture laid on the world: built once at `q` pixels to a unit, then only moved. */
function lay(world, c, x, y, w, cls = '', z = 1) {
  const e = c.tagName ? c : canvas(1, 1);
  e.className = `lay ${cls}`;
  Object.assign(e.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${(w * e.height) / e.width}px`, zIndex: z });
  world.appendChild(e);
  return e;
}
/** The same picture smaller, halved step by step, so that far away it stays calm instead of glittering. */
function smaller(c, w) {
  let from = c;
  while (from.width / 2 > w) from = canvas(from.width / 2, from.height / 2, (g, a, b) => {
    g.imageSmoothingQuality = 'high';
    g.drawImage(from, 0, 0, a, b);
  });
  return canvas(w, (w * c.height) / c.width, (g, a, b) => {
    g.imageSmoothingQuality = 'high';
    g.drawImage(from, 0, 0, a, b);
  });
}
/** A picture kept in several sizes in one box; `sharp` shows the one that suits its size on screen. */
function sizes(parent, c, widths, cls, style = {}) {
  const all = [c, ...widths.filter((w) => w < c.width * 0.7).map((w) => smaller(c, w))];
  for (const e of all) {
    e.className = cls;
    Object.assign(e.style, style);
    parent.appendChild(e);
  }
  return all;
}
function sharp(all, px) {
  let k = 0;
  while (k < all.length - 1 && px < all[k + 1].width * 1.25) k++;
  all.forEach((e, i) => css(e, 'visibility', i === k ? 'inherit' : 'hidden'));
}
/** A soft shadow for something this size, stretched: a few pixels are enough. */
function softBox(w, h, blur, col, radius = 0) {
  const k = 160 / Math.max(w, h);
  return canvas((w + blur * 4) * k, (h + blur * 4) * k, (g) => {
    g.filter = `blur(${blur * k}px)`;
    g.fillStyle = col;
    g.beginPath();
    g.roundRect(blur * 2 * k, blur * 2 * k, w * k, h * k, radius * k);
    g.fill();
  });
}
/**
 * One print: its face, its back if it has words, its shadow, and a moving picture if it is a movie.
 * o: { id, pic (canvas), x, y, w, r, face(g, W, H, u), back(g, W, H, u), box: [l, t, r, b] borders in units
 *      of w/100, movie(g, w, h, s), shadow: { col, blur, dx, dy } }
 */
function makePrint(world, o) {
  const [bl, bt, br, bb] = o.box;
  const u = o.w / 100;
  const pw = 100 - bl - br;
  const ph = pw / (o.pic.width / o.pic.height);
  const h = (ph + bt + bb) * u;
  const q = (o.px || 1500) / 100;
  const paint = (draw) => canvas(100 * q, (ph + bt + bb) * q, (g) => {
    // A clear pixel all round, so that a turned edge stays smooth.
    g.translate(1.5, 1.5);
    g.scale(q * (1 - 3 / (100 * q)), q * (1 - 3 / ((ph + bt + bb) * q)));
    g.imageSmoothingQuality = 'high';
    draw(g, 100, ph + bt + bb);
  });
  const e = div('print', world, { width: `${o.w}px`, height: `${h}px`, left: `${o.x}px`, top: `${o.y}px` });
  const s = o.shadow;
  const sh = softBox(o.w, h, s.blur, s.col, u);
  sh.className = 'shade';
  Object.assign(sh.style, { left: `${-s.blur * 2}px`, top: `${-s.blur * 2}px`, width: `${o.w + s.blur * 4}px`, height: `${h + s.blur * 4}px` });
  e.appendChild(sh);
  const card = div('card', e);
  const face = paint((g, W, H) => {
    o.face(g, W, H);
    g.drawImage(o.pic, bl, bt, pw, ph);
    o.over?.(g, W, H, [bl, bt, pw, ph]);
  });
  const faces = sizes(card, face, [560, 190], 'face');
  let movie = null;
  if (o.movie) {
    o.movieAt = o.movie;
    movie = canvas(o.moviePx || 1280, (o.moviePx || 1280) / (o.pic.width / o.pic.height));
    movie.className = 'film';
    Object.assign(movie.style, { left: `${bl * u}px`, top: `${bt * u}px`, width: `${pw * u}px`, height: `${ph * u}px` });
    card.appendChild(movie);
  }
  if (o.back) {
    card.appendChild(Object.assign(paint((g, W, H) => o.back(g, W, H)), { className: 'face back' }));
  }
  return { ...o, e, card, sh, h, movie, faces, filmed: '' };
}
/** Words on several lines within a width; returns the lines. */
function wrapText(g, text, width) {
  const out = [];
  let line = '';
  for (const w of text.split(' ')) {
    const next = line ? `${line} ${w}` : w;
    if (g.measureText(next).width > width && line) {
      out.push(line);
      line = w;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

/** The picture over everything, in screen pixels: what is in the air. */
function air() {
  const c = $('fx');
  const dpr = Math.min(1.5, devicePixelRatio || 1);
  const W = innerWidth;
  const H = innerHeight;
  if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
    c.width = Math.round(W * dpr);
    c.height = Math.round(H * dpr);
  }
  const g = c.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, W, H);
  return g;
}

// ---- The clock ----------------------------------------------------------------------------------
/** Plays round and round. build() sets the world out once; frame(t) shows one moment of it. */
async function begin({ fonts, build, frame, length, still = 0.4 }) {
  await document.fonts.ready;
  await Promise.all(fonts.map((f) => document.fonts.load(f))).catch(() => {});
  // Let the first words show before the long work.
  await new Promise((r) => setTimeout(r, 30));
  build();
  const D = length();
  const clock = { t: 0, playing: false, last: 0 };
  const button = $('play');
  const labels = () => {
    button.textContent = clock.playing ? 'Pause' : 'Play';
    document.body.classList.toggle('still', !clock.playing);
  };
  const tick = (now) => {
    if (!clock.playing) return;
    // A held-up moment is waited for, never skipped.
    clock.t = (clock.t + Math.min(0.05, (now - clock.last) / 1000)) % D;
    clock.last = now;
    frame(clock.t);
    requestAnimationFrame(tick);
  };
  const play = () => {
    clock.playing = true;
    clock.last = performance.now();
    labels();
    requestAnimationFrame(tick);
  };
  const pause = () => {
    clock.playing = false;
    labels();
  };
  let hide;
  const wake = () => {
    document.body.classList.add('awake');
    clearTimeout(hide);
    hide = setTimeout(() => document.body.classList.remove('awake'), 2200);
  };
  addEventListener('pointermove', wake);
  addEventListener('resize', () => frame(clock.t));
  addEventListener('keydown', (e) => {
    if (e.key !== ' ') return;
    e.preventDefault();
    clock.playing ? pause() : play();
    wake();
  });
  button.onclick = () => (clock.playing ? pause() : play());
  // For checking: hold any moment.
  window.sample = { duration: D, hold(t) { clock.playing = false; clock.t = t; frame(t); labels(); }, get t() { return clock.t; } };
  const asked = /t=([\d.]+)/.exec(location.hash);
  frame(asked ? +asked[1] : still);
  document.body.classList.remove('loading');
  if (asked) window.sample.hold(+asked[1]);
  else play();
}
