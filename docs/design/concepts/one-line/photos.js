// Stand-in photos, drawn in code: nobody real. Seeded, so they are the same every time.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

const PW = 960;
const PH = 720;
const SHARP = 1.75;

function makePhoto(kind) {
  const c = document.createElement('canvas');
  c.width = PW * SHARP;
  c.height = PH * SHARP;
  const g = c.getContext('2d');
  g.scale(SHARP, SHARP);
  SCENES[kind](g, rng(kind.length * 977 + kind.charCodeAt(0) * 31));
  finish(g, rng(77 + kind.charCodeAt(1)));
  return c.toDataURL('image/jpeg', 0.88);
}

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
  hands[0] = arm(arms[0], -1);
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
  hands[1] = arm(arms[1], 1);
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

const SCENES = {
  steps(g, r) {
    sky(g, [[0, '#ffe6ad'], [0.55, '#f6bf78'], [1, '#c98d4c']]);
    blurred(g, 16, () => {
      trees(g, r, 430, 7, ['#8d8a43', '#a79a4b', '#6f7a3a', '#c9a455'], 170);
      g.fillStyle = '#a9983f';
      g.fillRect(0, 420, PW, 300);
      g.fillStyle = '#c9b257';
      g.fillRect(0, 520, PW, 90);
    });
    bokeh(g, r, 16, ['#ffe7a8', '#ffd27a'], 40, 420, 14, 42, 0.45);
    shadow(g, 360, 640, 120, 0.35, -60);
    shadow(g, 566, 640, 70, 0.35, -40);
    figure(g, { x: 350, y: 640, h: 760, age: 35, shirt: '#5f7f98', pants: '#3f4757', hair: '#5a3a26', lean: 6, legs: [[-9, -4], [10, 2]], arms: [[-10, 4], [24, 28]], light: 1 });
    figure(g, { x: 566, y: 640, h: 270, age: 1, shirt: '#e4694f', pants: '#f0e3cd', hair: '#7a4a2a', face: -1, legs: [[-22, -6], [16, 24]], arms: [[-150, -165], [128, 100]], light: 1 });
    glow(g, 830, 90, 620, 'rgba(255,214,130,.75)');
  },
  cake(g, r) {
    sky(g, [[0, '#2c1a22'], [1, '#160c12']]);
    blurred(g, 9, () => bokeh(g, r, 34, ['#ffb35a', '#ff7d5a', '#ffe08a', '#7fb4c9'], 20, 420, 10, 34, 0.55));
    const h = { x: 480, y: 300 };
    limb(g, 480, 440, 62, 480, 640, 120, '#3f7d84');
    blob(g, h.x, h.y - 14, 124, '#4a2c1d');
    limb(g, 372, 300, 30, 340, 440, 18, '#4a2c1d');
    limb(g, 588, 300, 30, 620, 440, 18, '#4a2c1d');
    g.fillStyle = '#eab58c';
    g.beginPath();
    g.ellipse(h.x, h.y + 16, 96, 104, 0, 0, 7);
    g.fill();
    g.fillStyle = '#4a2c1d';
    g.beginPath();
    g.ellipse(h.x, h.y - 66, 100, 44, 0, Math.PI, 0);
    g.fill();
    g.strokeStyle = '#5c3020';
    g.lineWidth = 6;
    g.lineCap = 'round';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.arc(h.x + s * 38, h.y + 6, 15, 0.15 * Math.PI, 0.85 * Math.PI);
      g.stroke();
      blob(g, h.x + s * 58, h.y + 48, 22, 'rgba(235,90,70,.32)');
    }
    g.fillStyle = '#9c4235';
    g.beginPath();
    g.ellipse(h.x, h.y + 66, 13, 15, 0, 0, 7);
    g.fill();
    glow(g, 480, 470, 420, 'rgba(255,170,80,.62)');
    g.fillStyle = '#3a1f1b';
    g.fillRect(0, 648, PW, 80);
    g.fillStyle = '#f7e6da';
    g.beginPath();
    g.roundRect(270, 530, 420, 130, 22);
    g.fill();
    g.fillStyle = '#e2766b';
    g.beginPath();
    g.moveTo(270, 575);
    for (let i = 0; i <= 7; i++) g.quadraticCurveTo(270 + i * 60 - 30, 575 + (i % 2 ? 40 : 28), 270 + i * 60, 572);
    g.lineTo(690, 552);
    g.quadraticCurveTo(690, 530, 668, 530);
    g.lineTo(292, 530);
    g.quadraticCurveTo(270, 530, 270, 552);
    g.fill();
    for (let i = 0; i < 4; i++) {
      const x = 345 + i * 90;
      limb(g, x, 465, 6, x, 530, 6, ['#ffe08a', '#8fc7d0', '#ffe08a', '#8fc7d0'][i]);
      glow(g, x, 445, 90, 'rgba(255,190,90,.9)');
      g.fillStyle = '#fff3c4';
      g.beginPath();
      g.ellipse(x, 445, 8, 18, 0, 0, 7);
      g.fill();
    }
  },
  firstball(g, r) {
    sky(g, [[0, '#a8d2e8'], [0.6, '#e9f1e4'], [1, '#e9f1e4']]);
    blurred(g, 13, () => {
      trees(g, r, 420, 8, ['#5f9150', '#79a85c', '#4c7d47'], 130);
      g.fillStyle = '#6fa450';
      g.fillRect(0, 400, PW, 330);
      g.fillStyle = '#86b85c';
      g.fillRect(0, 500, PW, 90);
    });
    shadow(g, 420, 632, 92, 0.32, 50);
    shadow(g, 610, 634, 62, 0.32, 34);
    figure(g, { x: 420, y: 630, h: 360, age: 4, shirt: '#f1b833', pants: '#33415e', shorts: 1, tail: 0.35, lean: -8, legs: [[-6, -10], [44, 30]], arms: [[-70, -96], [58, 84]], light: -1 });
    ballAt(g, 610, 588, 46);
    glow(g, 80, 40, 560, 'rgba(255,240,190,.5)');
  },
  school(g, r) {
    sky(g, [[0, '#f3d9a8'], [0.6, '#f0c98e'], [1, '#d6a96f']]);
    blurred(g, 9, () => {
      g.fillStyle = '#f0b429';
      g.beginPath();
      g.roundRect(330, 130, 720, 400, 36);
      g.fill();
      g.fillStyle = '#2f3640';
      for (let i = 0; i < 5; i++) {
        g.beginPath();
        g.roundRect(520 + i * 112, 190, 88, 100, 12);
        g.fill();
      }
      g.fillRect(330, 372, 720, 12);
      g.fillStyle = '#454a55';
      g.beginPath();
      g.roundRect(385, 180, 96, 330, 10);
      g.fill();
      blob(g, 640, 530, 66, '#23252b');
      blob(g, 640, 530, 28, '#9a9a96');
      g.fillStyle = '#b9a58a';
      g.fillRect(0, 570, PW, 160);
      trees(g, r, 420, 2, ['#8f9c52', '#a7a85c'], 190);
    });
    shadow(g, 330, 672, 96, 0.38, 60);
    const f = figure(g, { x: 330, y: 670, h: 420, age: 5, shirt: '#5a93a8', pants: '#3b4a6b', back: 1, tail: 0.1, hair: '#5a3422', legs: [[-14, -4], [12, 6]], arms: [[-10, -4], [150, 168]], light: -1 });
    g.fillStyle = '#d8473d';
    g.beginPath();
    g.roundRect(f.hip.x - 58, f.neck.y + 4, 116, 128, 30);
    g.fill();
    g.fillStyle = '#b3352f';
    g.beginPath();
    g.roundRect(f.hip.x - 40, f.neck.y + 66, 80, 54, 14);
    g.fill();
    glow(g, 60, 120, 640, 'rgba(255,224,150,.6)');
  },
  team(g, r) {
    sky(g, [[0, '#9ecbe6'], [0.6, '#e2efe9'], [1, '#e2efe9']]);
    blurred(g, 11, () => {
      trees(g, r, 390, 8, ['#4f8349', '#6b9c55', '#3f7040'], 130);
      g.fillStyle = '#5f9a47';
      g.fillRect(0, 380, PW, 350);
    });
    blurred(g, 2, () => {
      g.strokeStyle = 'rgba(255,255,255,.4)';
      g.lineWidth = 2;
      for (let x = 60; x < 910; x += 26) {
        g.beginPath();
        g.moveTo(x, 130);
        g.lineTo(x, 450);
        g.stroke();
      }
      for (let y = 130; y < 450; y += 26) {
        g.beginPath();
        g.moveTo(60, y);
        g.lineTo(900, y);
        g.stroke();
      }
      g.strokeStyle = '#fff';
      g.lineWidth = 13;
      g.strokeRect(54, 126, 852, 330);
    });
    const skins = ['#8a5a3c', '#eec09a', '#e2ad86', '#c78a5e', '#f1caa8'];
    const hairs = ['#241812', '#b9803f', '#4a2f20', '#1e1613', '#8a4a2a'];
    [190, 335, 480, 625, 770].forEach((x, i) => {
      shadow(g, x, 652, 62, 0.35, 16);
      figure(g, { x, y: 650, h: [330, 352, 340, 362, 326][i], age: 8, shirt: '#f1b833', pants: '#2b3a63', socks: '#2b3a63', shorts: 1, number: ['4', '10', '7', '9', '2'][i], skin: skins[i], hair: hairs[i], tail: i % 2 ? 0 : 0.2, face: i < 2 ? 1 : -1, arms: i === 2 ? [[-158, -172], [158, 172]] : [[-20, 12], [20, -12]], light: -1 });
    });
    ballAt(g, 556, 640, 27);
    glow(g, 120, 30, 520, 'rgba(255,246,205,.45)');
  },
  kick(g, r) {
    sky(g, [[0, '#2f4d63'], [0.55, '#e49a5a'], [1, '#e49a5a']]);
    blurred(g, 15, () => {
      for (let i = 0; i < 240; i++) blob(g, r() * PW, 170 + r() * 190, 9 + r() * 9, ['#c9503f', '#e9d9bd', '#39506e', '#e8ad44', '#5b3b34'][Math.floor(r() * 5)]);
      g.fillStyle = '#4c8a3c';
      g.fillRect(0, 395, PW, 340);
      g.fillStyle = '#5f9c46';
      g.fillRect(0, 470, PW, 70);
    });
    shadow(g, 410, 668, 140, 0.42, 70);
    figure(g, { x: 410, y: 668, h: 540, age: 11, shirt: '#f1b833', pants: '#2b3a63', socks: '#2b3a63', shorts: 1, number: '7', tail: 0.9, lean: -17, legs: [[-13, -20], [70, 48]], arms: [[-88, -112], [40, 74]], light: 1 });
    for (let i = 0; i < 9; i++) {
      g.globalAlpha = 0.09;
      ballAt(g, 700 + i * 9, 452 - i * 7, 48);
    }
    g.globalAlpha = 1;
    ballAt(g, 790, 386, 50);
    for (let i = 0; i < 46; i++) {
      const a = -0.2 - r() * 1.6;
      const d = 30 + r() * 170;
      g.fillStyle = r() > 0.5 ? '#79b04e' : '#35632b';
      g.fillRect(590 + Math.cos(a) * d, 640 + Math.sin(a) * d, 4 + r() * 6, 3 + r() * 4);
    }
    glow(g, 900, 120, 620, 'rgba(255,180,95,.6)');
  },
  sunset(g) {
    sky(g, [[0, '#43365c'], [0.35, '#b8586a'], [0.62, '#f49a57'], [0.8, '#ffd17c'], [1, '#ffd17c']]);
    glow(g, 590, 470, 560, 'rgba(255,214,130,.9)');
    blob(g, 590, 455, 112, '#fff0c2');
    const k = '#2a1a2b';
    blurred(g, 3, () => {
      g.fillStyle = '#3d2436';
      g.beginPath();
      g.moveTo(0, 560);
      for (let x = 0; x <= PW; x += 60) g.lineTo(x, 545 - Math.sin(x / 110) * 14 - Math.sin(x / 47) * 7);
      g.lineTo(PW, PH);
      g.lineTo(0, PH);
      g.fill();
    });
    g.fillStyle = k;
    g.fillRect(0, 610, PW, 110);
    g.strokeStyle = k;
    g.lineWidth = 9;
    g.strokeRect(60, 380, 250, 236);
    g.lineWidth = 1.4;
    for (let i = 1; i < 12; i++) {
      g.beginPath();
      g.moveTo(60 + i * 21, 380);
      g.lineTo(60 + i * 21, 612);
      g.moveTo(60, 380 + i * 20);
      g.lineTo(310, 380 + i * 20);
      g.stroke();
    }
    figure(g, { x: 590, y: 614, h: 330, age: 14, sil: k, tail: 0.5, face: -1, arms: [[-14, -4], [42, -52]], legs: [[-4, -1], [15, 6]] });
    blob(g, 672, 590, 27, k);
  },
  friends(g) {
    sky(g, [[0, '#2f4a78'], [0.4, '#d2708a'], [0.66, '#ffb273'], [1, '#ffcf92']]);
    glow(g, 480, 430, 520, 'rgba(255,200,130,.85)');
    g.fillStyle = '#7a5a78';
    g.fillRect(0, 468, PW, 60);
    for (let i = 0; i < 24; i++) {
      g.fillStyle = 'rgba(255,214,150,.55)';
      g.fillRect(350 + ((i * 53) % 260), 472 + i * 2.2, 40 + ((i * 31) % 60), 2);
    }
    const k = '#2a1a33';
    g.fillStyle = '#4b3148';
    g.fillRect(0, 526, PW, 200);
    figure(g, { x: 250, y: 600, up: 90, h: 330, age: 17, sil: k, tail: 0.9, legs: [[-40, -86], [34, -40]], arms: [[-140, -160], [138, 160]] });
    figure(g, { x: 480, y: 600, up: 130, h: 340, age: 17, sil: k, legs: [[-50, 20], [48, -18]], arms: [[-150, -170], [150, 172]] });
    figure(g, { x: 710, y: 600, up: 80, h: 326, age: 17, sil: k, tail: 0.7, face: -1, legs: [[-30, 50], [42, 92]], arms: [[-128, -156], [146, 170]] });
    for (const [x, w] of [[250, 60], [480, 70], [710, 60]]) shadow(g, x, 640, w, 0.5);
  },
  stage(g, r) {
    sky(g, [[0, '#1a1030'], [1, '#0c0716']]);
    g.save();
    g.globalCompositeOperation = 'screen';
    for (const [x, col, dx] of [[180, 'rgba(255,120,80,.5)', 210], [480, 'rgba(255,205,120,.62)', 0], [800, 'rgba(150,90,255,.5)', -230]]) {
      blurred(g, 14, () => {
        const s = g.createLinearGradient(0, 0, 0, 640);
        s.addColorStop(0, col);
        s.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = s;
        g.beginPath();
        g.moveTo(x - 16, -20);
        g.lineTo(x + 16, -20);
        g.lineTo(x + dx + 170, 700);
        g.lineTo(x + dx - 170, 700);
        g.fill();
      });
    }
    g.restore();
    blurred(g, 6, () => bokeh(g, r, 18, ['#ffb35a', '#c58bff'], 20, 200, 8, 22, 0.6));
    g.fillStyle = '#140b1f';
    g.fillRect(0, 610, PW, 120);
    const f = figure(g, { x: 480, y: 625, h: 500, age: 15, shirt: '#b6423c', pants: '#1d1b2c', shoe: '#ddd', tail: 0.4, face: -1, lean: 3, sleeves: 1, legs: [[-9, -4], [11, 5]], arms: [[-34, 62], [44, -58]], nod: -0.15, light: -1 });
    // The guitar, across the body.
    g.save();
    g.translate(f.hip.x + 14, f.hip.y - 62);
    g.rotate(-0.42);
    g.fillStyle = '#2b1710';
    g.fillRect(-268, -9, 230, 18);
    g.beginPath();
    g.roundRect(-312, -15, 50, 30, 6);
    g.fill();
    const s = g.createRadialGradient(20, 0, 10, 20, 0, 110);
    s.addColorStop(0, '#f3b35c');
    s.addColorStop(1, '#a4521f');
    g.fillStyle = s;
    g.beginPath();
    g.ellipse(-16, 0, 48, 50, 0, 0, 7);
    g.ellipse(56, 0, 62, 68, 0, 0, 7);
    g.fill();
    blob(g, 8, 0, 21, '#1a0d08');
    g.strokeStyle = 'rgba(255,240,210,.7)';
    g.lineWidth = 1;
    for (let i = -2; i <= 2; i++) {
      g.beginPath();
      g.moveTo(-300, i * 2.4);
      g.lineTo(78, i * 3);
      g.stroke();
    }
    g.restore();
    limb(g, f.hands[1].x + 30, f.hands[1].y - 20, 15, f.hands[1].x - 14, f.hands[1].y, 13, '#e2ad86');
    glow(g, 470, 330, 330, 'rgba(255,200,130,.35)');
    for (let i = 0; i < 9; i++) {
      const x = 50 + i * 112;
      blob(g, x, 712, 48, '#07040d');
      if (i % 3 === 1) {
        limb(g, x - 34, 700, 13, x - 48, 610, 10, '#07040d');
        limb(g, x + 34, 700, 13, x + 52, 604, 10, '#07040d');
      }
    }
  },
  car(g) {
    sky(g, [[0, '#31466f'], [0.36, '#c56c74'], [0.56, '#ffb974'], [1, '#ffb974']]);
    glow(g, 480, 372, 460, 'rgba(255,222,150,.95)');
    const hill = (y, a, col, f) => {
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(0, PH);
      for (let x = 0; x <= PW; x += 20) g.lineTo(x, y - Math.sin(x / f + a) * 34 - Math.sin(x / (f * 0.4)) * 9);
      g.lineTo(PW, PH);
      g.fill();
    };
    blurred(g, 4, () => {
      hill(400, 1, '#a55a68', 150);
      hill(436, 3, '#6d4058', 190);
    });
    g.fillStyle = '#46304a';
    g.fillRect(0, 452, PW, 300);
    g.fillStyle = '#34263d';
    g.beginPath();
    g.moveTo(440, 452);
    g.lineTo(520, 452);
    g.lineTo(900, PH);
    g.lineTo(60, PH);
    g.fill();
    g.fillStyle = '#ffd27c';
    for (const [y, w, h] of [[470, 4, 12], [500, 6, 20]]) g.fillRect(480 - w / 2, y, w, h);
    shadow(g, 480, 664, 230, 0.6);
    g.fillStyle = '#1c1420';
    g.beginPath();
    g.roundRect(296, 610, 66, 58, 12);
    g.roundRect(598, 610, 66, 58, 12);
    g.fill();
    const body = g.createLinearGradient(0, 400, 0, 640);
    body.addColorStop(0, '#5f97a3');
    body.addColorStop(1, '#274a57');
    g.fillStyle = body;
    g.beginPath();
    g.moveTo(352, 505);
    g.quadraticCurveTo(372, 402, 398, 396);
    g.lineTo(562, 396);
    g.quadraticCurveTo(588, 402, 608, 505);
    g.quadraticCurveTo(682, 508, 682, 560);
    g.lineTo(682, 625);
    g.quadraticCurveTo(682, 642, 662, 642);
    g.lineTo(298, 642);
    g.quadraticCurveTo(278, 642, 278, 625);
    g.lineTo(278, 560);
    g.quadraticCurveTo(278, 508, 352, 505);
    g.fill();
    const glass = g.createLinearGradient(0, 410, 0, 505);
    glass.addColorStop(0, '#ffcf95');
    glass.addColorStop(1, '#8d5a66');
    g.fillStyle = glass;
    g.beginPath();
    g.moveTo(378, 500);
    g.quadraticCurveTo(392, 418, 408, 414);
    g.lineTo(552, 414);
    g.quadraticCurveTo(568, 418, 582, 500);
    g.fill();
    blob(g, 440, 462, 22, '#33202c');
    limb(g, 440, 484, 20, 440, 500, 30, '#33202c');
    limb(g, 360, 486, 13, 312, 452, 10, '#33202c');
    limb(g, 312, 452, 10, 300, 388, 9, '#33202c');
    blob(g, 299, 378, 14, '#33202c');
    for (const x of [306, 654]) {
      g.fillStyle = '#ff5a44';
      g.beginPath();
      g.roundRect(x - 20, 545, 40, 26, 8);
      g.fill();
      glow(g, x, 558, 90, 'rgba(255,80,50,.75)');
    }
    g.fillStyle = '#efe6d2';
    g.beginPath();
    g.roundRect(436, 566, 88, 34, 5);
    g.fill();
  },
  night(g, r) {
    sky(g, [[0, '#0b1730'], [0.55, '#1d3350'], [1, '#1d3350']]);
    blurred(g, 8, () => {
      g.fillStyle = '#101d2b';
      for (let i = 0; i < 12; i++) g.fillRect(i * 84, 330 - r() * 50, 90, 170);
      g.fillStyle = '#2f6a37';
      g.fillRect(0, 420, PW, 320);
    });
    for (const x of [130, 830]) {
      limb(g, x, 60, 5, x, 420, 7, '#182230');
      for (let i = 0; i < 6; i++) blob(g, x - 40 + (i % 3) * 40, 52 + Math.floor(i / 3) * 30, 13, '#fff9df');
      glow(g, x, 66, 460, 'rgba(225,238,255,.75)');
    }
    g.strokeStyle = 'rgba(255,255,255,.55)';
    g.lineWidth = 8;
    g.beginPath();
    g.moveTo(0, 660);
    g.lineTo(PW, 560);
    g.stroke();
    blurred(g, 6, () => {
      g.fillStyle = 'rgba(4,16,10,.55)';
      g.beginPath();
      g.moveTo(385, 640);
      g.lineTo(435, 640);
      g.lineTo(330, 720);
      g.lineTo(210, 720);
      g.moveTo(520, 640);
      g.lineTo(566, 640);
      g.lineTo(690, 720);
      g.lineTo(590, 720);
      g.fill();
    });
    figure(g, { x: 410, y: 640, h: 400, age: 45, back: 1, shirt: '#46566a', pants: '#27303f', hair: '#3a2a22', sleeves: 1, legs: [[-9, -2], [9, 9]], arms: [[-12, -2], [58, 62]], light: 1 });
    figure(g, { x: 542, y: 640, h: 356, age: 16, back: 1, number: '7', shirt: '#f1b833', pants: '#2b3a63', socks: '#2b3a63', shorts: 1, tail: 0.1, legs: [[-9, -9], [10, 2]], arms: [[-10, 2], [16, 34]], light: -1 });
    ballAt(g, 604, 498, 27);
  },
  grad(g, r) {
    sky(g, [[0, '#5b9fd4'], [0.5, '#bfe0ee'], [0.78, '#ffe7ba'], [1, '#ffe7ba']]);
    glow(g, 760, 560, 640, 'rgba(255,225,150,.9)');
    blurred(g, 12, () => {
      trees(g, r, 620, 7, ['#6b9458', '#84a75f', '#557f4c'], 120);
    });
    const people = [[90, 330], [215, 352], [350, 340], [610, 350], [745, 332], [875, 346]];
    people.forEach(([x, h], i) =>
      figure(g, { x, y: 790, h: h + 90, age: 18, back: 1, gown: 1, shirt: '#20284a', sleeves: 1, hair: ['#241812', '#b9803f', '#1e1613', '#8a4a2a', '#d8b26a', '#2f1f18'][i], skin: ['#8a5a3c', '#eec09a', '#c78a5e', '#f1caa8', '#e2ad86', '#6f4630'][i], arms: [[-150 + i * 4, -170], [150 - i * 5, 172]], light: 1 }),
    );
    figure(g, { x: 480, y: 800, h: 520, age: 18, back: 1, gown: 1, tail: 0.1, shirt: '#232c55', sleeves: 1, arms: [[-152, -172], [152, 174]], light: 1 });
    g.fillStyle = '#f1b833';
    g.fillRect(452, 408, 12, 190);
    g.fillRect(496, 408, 12, 190);
    for (let i = 0; i < 11; i++) {
      const x = 60 + i * 84 + (r() - 0.5) * 50;
      const y = 60 + r() * 210;
      const s = 30 + r() * 20;
      g.save();
      g.translate(x, y);
      g.rotate((r() - 0.5) * 1.6);
      g.fillStyle = '#1c2342';
      g.beginPath();
      g.moveTo(-s, 0);
      g.lineTo(0, -s * 0.45);
      g.lineTo(s, 0);
      g.lineTo(0, s * 0.45);
      g.fill();
      g.fillStyle = '#2f3868';
      g.beginPath();
      g.moveTo(-s * 0.5, s * 0.24);
      g.lineTo(0, s * 0.46);
      g.lineTo(s * 0.5, s * 0.24);
      g.lineTo(s * 0.5, s * 0.55);
      g.quadraticCurveTo(0, s * 0.85, -s * 0.5, s * 0.55);
      g.fill();
      g.strokeStyle = '#f1b833';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(s * 0.7, s * 0.1, s * 0.8, s * 0.8);
      g.stroke();
      g.restore();
    }
  },
};

Object.assign(SCENES, {
  beach(g, r) {
    sky(g, [[0, '#8fc6e4'], [0.42, '#e9f3ee'], [1, '#e9f3ee']]);
    blurred(g, 5, () => {
      g.fillStyle = '#4c9fb5';
      g.fillRect(0, 290, PW, 150);
      g.fillStyle = 'rgba(255,255,255,.75)';
      for (let i = 0; i < 16; i++) g.fillRect(r() * PW, 310 + r() * 110, 60 + r() * 120, 4);
      g.fillStyle = '#f7efe0';
      g.fillRect(0, 424, PW, 18);
      g.fillStyle = '#ecd2a0';
      g.fillRect(0, 440, PW, 290);
    });
    shadow(g, 640, 620, 190, 0.22, 40);
    g.fillStyle = '#d9b679';
    for (const [x, y, w, h] of [[520, 520, 240, 100], [545, 450, 66, 90], [670, 450, 66, 90], [604, 410, 72, 130]]) {
      g.fillRect(x, y, w, h);
      for (let k = 0; k < Math.floor(w / 24); k++) if (k % 2 === 0) g.fillRect(x + k * 24, y - 16, 22, 18);
    }
    g.fillStyle = '#b8935b';
    g.beginPath();
    g.roundRect(612, 556, 56, 64, [28, 28, 0, 0]);
    g.fill();
    limb(g, 640, 394, 3, 640, 330, 3, '#8a6a42');
    g.fillStyle = '#e4594a';
    g.beginPath();
    g.moveTo(640, 326);
    g.lineTo(692, 344);
    g.lineTo(640, 362);
    g.fill();
    shadow(g, 330, 640, 90, 0.28, 40);
    figure(g, { x: 330, y: 638, h: 330, age: 2, shirt: '#e4594a', pants: '#e4594a', shorts: 1, socks: '#e2ad86', shoe: '#e2ad86', legs: [[-16, -8], [14, 10]], arms: [[-40, -30], [96, 78]], tail: 0.2, light: -1 });
    glow(g, 120, 30, 620, 'rgba(255,250,215,.5)');
  },
  dog(g, r) {
    sky(g, [[0, '#ffe9bd'], [0.5, '#f5cf91'], [1, '#f5cf91']]);
    blurred(g, 14, () => {
      trees(g, r, 400, 7, ['#8c9a4b', '#a5ab58', '#6f8440'], 150);
      g.fillStyle = '#8fa348';
      g.fillRect(0, 390, PW, 340);
      g.fillStyle = '#b3b75a';
      g.fillRect(0, 500, PW, 80);
    });
    shadow(g, 390, 640, 90, 0.32, -40);
    shadow(g, 600, 640, 130, 0.32, -50);
    const c = '#c98742';
    for (const x of [540, 572, 668, 696]) limb(g, x, 540, 17, x + 2, 630, 12, x % 3 ? c : '#b57637');
    limb(g, 556, 520, 54, 684, 526, 46, c);
    g.strokeStyle = c;
    g.lineWidth = 22;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(722, 510);
    g.quadraticCurveTo(790, 480, 778, 410);
    g.stroke();
    limb(g, 540, 500, 40, 516, 430, 44, c);
    limb(g, 500, 438, 28, 462, 452, 19, '#d99a55');
    blob(g, 446, 446, 10, '#2a1a14');
    blob(g, 500, 420, 6, '#2a1a14');
    limb(g, 540, 404, 17, 560, 470, 21, '#a4652c');
    limb(g, 470, 474, 8, 466, 496, 9, '#e8756b');
    figure(g, { x: 370, y: 640, h: 330, age: 3, shirt: '#4f8a9c', pants: '#c9574a', hair: '#7a4a2a', legs: [[-10, -4], [10, 4]], arms: [[-22, -8], [108, 82]], light: -1 });
    glow(g, 90, 60, 620, 'rgba(255,226,150,.65)');
  },
  bike(g, r) {
    sky(g, [[0, '#a7cfe3'], [0.6, '#eef0dd'], [1, '#eef0dd']]);
    blurred(g, 13, () => {
      trees(g, r, 430, 7, ['#6f9a52', '#8bb062', '#54824a', '#d59a4e'], 170);
      g.fillStyle = '#87a95a';
      g.fillRect(0, 420, PW, 110);
      g.fillStyle = '#9b9a9c';
      g.fillRect(0, 520, PW, 200);
    });
    shadow(g, 480, 650, 190, 0.36, 40);
    for (const x of [380, 600]) {
      g.strokeStyle = '#262a33';
      g.lineWidth = 11;
      g.beginPath();
      g.arc(x, 575, 70, 0, 7);
      g.stroke();
      g.strokeStyle = 'rgba(240,240,240,.7)';
      g.lineWidth = 2;
      for (let i = 0; i < 9; i++) {
        g.beginPath();
        g.moveTo(x, 575);
        g.lineTo(x + Math.cos(i * 0.7) * 64, 575 + Math.sin(i * 0.7) * 64);
        g.stroke();
      }
    }
    g.strokeStyle = '#d8473d';
    g.lineWidth = 13;
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(380, 575);
    g.lineTo(445, 470);
    g.lineTo(565, 465);
    g.lineTo(478, 578);
    g.lineTo(380, 575);
    g.moveTo(478, 578);
    g.lineTo(436, 448);
    g.moveTo(600, 575);
    g.lineTo(556, 420);
    g.stroke();
    limb(g, 412, 446, 9, 462, 446, 9, '#262a33');
    limb(g, 556, 418, 7, 526, 404, 7, '#262a33');
    figure(g, { x: 440, y: 640, h: 380, age: 6, shirt: '#f1b833', pants: '#33415e', lean: 14, tail: 0.95, legs: [[56, -4], [50, 14]], arms: [[60, 82], [52, 74]], up: 36, light: 1 });
    glow(g, 860, 40, 600, 'rgba(255,240,190,.55)');
  },
  snow(g, r) {
    sky(g, [[0, '#8fa9c9'], [0.5, '#dbe4ee'], [1, '#dbe4ee']]);
    blurred(g, 12, () => {
      for (let i = 0; i < 9; i++) {
        const x = i * 120 + r() * 40;
        const h = 170 + r() * 130;
        g.fillStyle = ['#46627a', '#5a7890', '#3b566c'][i % 3];
        g.beginPath();
        g.moveTo(x - 80, 430);
        g.lineTo(x, 430 - h);
        g.lineTo(x + 80, 430);
        g.fill();
      }
      g.fillStyle = '#f4f7fb';
      g.fillRect(0, 420, PW, 310);
    });
    shadow(g, 600, 640, 130, 0.2, 50);
    for (const [y, s] of [[560, 92], [430, 66], [330, 47]]) {
      const b = g.createRadialGradient(590, y - s * 0.4, s * 0.1, 610, y, s);
      b.addColorStop(0, '#fff');
      b.addColorStop(1, '#c4d2e2');
      blob(g, 610, y, s, b);
    }
    limb(g, 604, 336, 9, 560, 344, 3, '#ee8a3a');
    blob(g, 592, 318, 6, '#22262e');
    blob(g, 624, 316, 6, '#22262e');
    for (const y of [410, 440, 470]) blob(g, 602, y, 6, '#22262e');
    limb(g, 566, 376, 14, 654, 376, 14, '#d8473d');
    limb(g, 648, 380, 13, 660, 450, 13, '#c03a33');
    limb(g, 672, 420, 5, 760, 350, 4, '#5a4334');
    shadow(g, 370, 646, 80, 0.24, 40);
    const f = figure(g, { x: 370, y: 645, h: 360, age: 10, shirt: '#3f7d84', pants: '#33415e', shoe: '#7a4a2a', sleeves: 1, tail: 0.1, legs: [[-9, -3], [12, 6]], arms: [[-30, -50], [100, 78]], light: -1 });
    g.fillStyle = '#f1b833';
    g.beginPath();
    g.arc(f.head.x, f.head.y - f.head.r * 0.3, f.head.r * 1.08, Math.PI, 0);
    g.fill();
    blob(g, f.head.x, f.head.y - f.head.r * 1.45, f.head.r * 0.34, '#fff');
    for (let i = 0; i < 130; i++) blob(g, r() * PW, r() * PH, 2 + r() * 4, `rgba(255,255,255,${0.5 + r() * 0.5})`);
    glow(g, 100, 60, 560, 'rgba(255,240,225,.4)');
  },
  camp(g, r) {
    sky(g, [[0, '#0c1433'], [0.6, '#2b3766'], [0.8, '#54507c'], [1, '#54507c']]);
    for (let i = 0; i < 190; i++) blob(g, r() * PW, r() * 430, 0.8 + r() * 1.9, `rgba(255,250,230,${0.3 + r() * 0.7})`);
    g.fillStyle = '#121a30';
    for (let i = 0; i < 13; i++) {
      const x = i * 80 + r() * 30;
      const h = 150 + r() * 170;
      g.beginPath();
      g.moveTo(x - 60, 520);
      g.lineTo(x, 520 - h);
      g.lineTo(x + 60, 520);
      g.fill();
    }
    g.fillStyle = '#161a24';
    g.fillRect(0, 510, PW, 220);
    glow(g, 340, 500, 330, 'rgba(255,180,90,.55)');
    const tent = g.createLinearGradient(0, 340, 0, 600);
    tent.addColorStop(0, '#ffc268');
    tent.addColorStop(1, '#dd7a3a');
    g.fillStyle = tent;
    g.beginPath();
    g.moveTo(130, 600);
    g.lineTo(330, 335);
    g.lineTo(560, 600);
    g.fill();
    g.fillStyle = '#7a3420';
    g.beginPath();
    g.moveTo(262, 600);
    g.lineTo(330, 390);
    g.lineTo(412, 600);
    g.fill();
    for (const x of [650, 806]) {
      const k = '#0c0e16';
      figure(g, { x, y: 640, h: 210, age: 17, sil: k, face: x > 700 ? -1 : 1, crouch: 0.45, legs: [[40, -20], [60, 10]], arms: [[30, 50], [40, 60]], tail: x < 700 ? 0.3 : 0 });
    }
    for (const [x, a] of [[716, -0.3], [738, 0.3]]) limb(g, x - a * 60, 630, 8, x + a * 60, 616, 8, '#3a2014');
    glow(g, 727, 590, 260, 'rgba(255,150,60,.8)');
    for (const [s, c] of [[1, '#ff8a3a'], [0.62, '#ffd46a']]) {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(727 - 34 * s, 618);
      g.quadraticCurveTo(727 - 40 * s, 570, 727 + 4 * s, 618 - 104 * s);
      g.quadraticCurveTo(727 + 44 * s, 580, 727 + 32 * s, 618);
      g.fill();
    }
  },
  prom(g, r) {
    sky(g, [[0, '#1b1836'], [0.7, '#4a3358'], [1, '#4a3358']]);
    blurred(g, 9, () => bokeh(g, r, 30, ['#ffcf8a', '#ff9fb0', '#c9a5ff'], 150, 520, 10, 34, 0.5));
    for (const [y0, s] of [[60, 70], [130, 90], [30, 130]]) {
      g.strokeStyle = 'rgba(20,14,30,.9)';
      g.lineWidth = 2;
      g.beginPath();
      for (let x = 0; x <= PW; x += 20) g.lineTo(x, y0 + Math.sin((x / PW) * Math.PI) * s);
      g.stroke();
      for (let x = 20; x < PW; x += 62) {
        const y = y0 + Math.sin((x / PW) * Math.PI) * s + 8;
        glow(g, x, y, 34, 'rgba(255,205,120,.9)');
        blob(g, x, y, 5, '#fff3cf');
      }
    }
    g.fillStyle = '#241a30';
    g.fillRect(0, 612, PW, 120);
    glow(g, 480, 560, 420, 'rgba(255,190,130,.4)');
    shadow(g, 480, 652, 170, 0.6);
    figure(g, { x: 410, y: 650, h: 440, age: 17, shirt: '#20284a', pants: '#20284a', shoe: '#15182a', hair: '#2a1a14', sleeves: 1, legs: [[-7, -2], [8, 4]], arms: [[60, 74], [64, 40]], light: 1 });
    figure(g, { x: 556, y: 650, h: 410, age: 17, gown: 1, face: -1, shirt: '#c94f6d', skin: '#e2ad86', hair: '#4a2f20', tail: 0.2, legs: [[-5, -2], [6, 2]], arms: [[-104, -132], [-66, -50]], light: -1 });
  },
});

/** The print's own light: soft corners, a little warmth and film grain. */
function finish(g, r) {
  const v = g.createRadialGradient(PW / 2, PH / 2, PH * 0.45, PW / 2, PH / 2, PH * 0.92);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(25,8,18,.42)');
  g.fillStyle = v;
  g.fillRect(0, 0, PW, PH);
  g.fillStyle = 'rgba(255,170,90,.055)';
  g.fillRect(0, 0, PW, PH);
  const d = g.getImageData(0, 0, PW * SHARP, PH * SHARP);
  for (let i = 0; i < d.data.length; i += 4) {
    const n = (r() - 0.5) * 15;
    d.data[i] += n;
    d.data[i + 1] += n;
    d.data[i + 2] += n;
  }
  g.putImageData(d, 0, 0);
}
