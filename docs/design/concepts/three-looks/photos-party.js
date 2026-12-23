// Zoe's photos: drawn, nobody real.
const PHOTOS = {
  ...SCENES,
  firstcake: {
    size: [1200, 900],
    draw(g, r) {
      sky(g, [[0, '#3b2140'], [0.6, '#7a3a3c'], [1, '#2a1418']]);
      blurred(g, 16, () => bokeh(g, r, 40, ['#ffb35a', '#ff7d7a', '#ffe08a', '#8fd0c9'], 0, 560, 18, 60, 0.6));
      // Someone holding her up, out of focus behind.
      blurred(g, 14, () => {
        limb(g, 640, 520, 150, 640, 940, 260, '#51606f');
        limb(g, 640, 180, 104, 640, 260, 96, '#a9714f');
        blob(g, 640, 130, 116, '#2e1c18');
      });
      // The baby, looking at the flame.
      const x = 610;
      limb(g, x, 610, 120, x, 900, 190, '#f7d9c9');
      limb(g, x - 120, 640, 44, x - 230, 740, 34, '#f7d9c9');
      limb(g, x + 120, 640, 44, x + 250, 720, 34, '#f7d9c9');
      const skin = '#eeb48c';
      blob(g, x, 420, 148, skin);
      blob(g, x - 146, 440, 28, '#e2a07a');
      blob(g, x + 146, 440, 28, '#e2a07a');
      g.fillStyle = '#7a4a2c';
      g.beginPath();
      g.ellipse(x, 330, 138, 74, 0, Math.PI, 0);
      g.quadraticCurveTo(x + 60, 318, x + 20, 344);
      g.quadraticCurveTo(x - 70, 310, x - 138, 330);
      g.fill();
      g.strokeStyle = '#7a4a2c';
      g.lineWidth = 9;
      g.lineCap = 'round';
      g.beginPath();
      g.arc(x + 14, 258, 30, 0.6, 4.4);
      g.stroke();
      for (const s of [-1, 1]) {
        blob(g, x + s * 52, 440, 15, '#2a1612');
        blob(g, x + s * 52 + 5, 434, 5, '#fff');
        blob(g, x + s * 92, 492, 34, 'rgba(236,96,72,.3)');
      }
      g.fillStyle = '#8f3b32';
      g.beginPath();
      g.ellipse(x, 512, 26, 22, 0, 0, 7);
      g.fill();
      blob(g, x, 528, 13, '#e98a80');
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) limb(g, x + s * 236 - s * i * 15, 744, 14, x + s * 214 - s * i * 18, 772, 12, skin);
      // Table, plate and cake.
      g.fillStyle = fade(g, 0, 780, 0, 900, [[0, '#5b2c26'], [1, '#2c1512']]);
      g.fillRect(0, 796, PW, 110);
      g.fillStyle = '#f7ecdd';
      g.beginPath();
      g.ellipse(x, 822, 240, 34, 0, 0, 7);
      g.fill();
      g.fillStyle = '#d9c4ab';
      g.beginPath();
      g.ellipse(x, 830, 240, 34, 0, 0, Math.PI);
      g.fill();
      const cake = fade(g, x - 160, 0, x + 160, 0, [[0, '#d97a7a'], [0.4, '#ffc2b8'], [1, '#b85860']]);
      g.fillStyle = cake;
      g.beginPath();
      g.roundRect(x - 160, 660, 320, 164, [26, 26, 40, 40]);
      g.fill();
      g.fillStyle = '#fff4e6';
      g.beginPath();
      g.moveTo(x - 162, 700);
      for (let i = 0; i <= 8; i++) g.quadraticCurveTo(x - 162 + i * 40.5 - 20, 744 + (i % 3) * 13, x - 162 + i * 40.5, 700);
      g.quadraticCurveTo(x + 160, 652, x + 120, 650);
      g.lineTo(x - 120, 650);
      g.quadraticCurveTo(x - 160, 652, x - 162, 700);
      g.fill();
      for (let i = 0; i < 26; i++) {
        g.fillStyle = ['#ff5a5f', '#ffc83d', '#2fa7a0', '#4f6fd8'][i % 4];
        g.save();
        g.translate(x - 140 + r() * 280, 660 + r() * 40);
        g.rotate(r() * 6);
        g.fillRect(-7, -2, 14, 5);
        g.restore();
      }
      limb(g, x, 566, 9, x, 650, 9, '#ffd76a');
      glow(g, x, 545, 520, 'rgba(255,176,90,.62)');
      glow(g, x, 535, 130, 'rgba(255,236,170,.95)');
      g.fillStyle = '#fff7d6';
      g.beginPath();
      g.moveTo(x, 498);
      g.quadraticCurveTo(x + 17, 536, x, 562);
      g.quadraticCurveTo(x - 17, 536, x, 498);
      g.fill();
    },
  },
  sprinkler: {
    size: [1200, 900],
    draw(g, r) {
      sky(g, [[0, '#ffe9a8'], [0.5, '#f6c25a'], [1, '#7f8f2e']]);
      blurred(g, 20, () => {
        trees(g, r, 480, 9, ['#7a8c34', '#a9a63e', '#5d7a30', '#d1b548'], 190);
        g.fillStyle = '#9fae3a';
        g.fillRect(0, 470, PW, 440);
        g.fillStyle = '#c9c44e';
        g.fillRect(0, 560, PW, 90);
      });
      bokeh(g, r, 26, ['#fff3b8', '#ffe28a'], 40, 460, 16, 52, 0.5);
      glow(g, 960, 120, 900, 'rgba(255,232,150,.85)');
      // Grass at the feet.
      for (let i = 0; i < 1500; i++) {
        const y = 720 + r() * 180;
        const x = r() * PW;
        g.strokeStyle = r() > 0.4 ? `rgba(110,140,40,${0.3 + r() * 0.5})` : `rgba(230,226,110,${0.3 + r() * 0.5})`;
        g.lineWidth = 1.5 + (y - 700) / 90;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (r() - 0.5) * 14, y - 12 - (y - 700) * 0.13);
        g.stroke();
      }
      shadow(g, 500, 806, 120, 0.35, -90);
      const o = { x: 520, y: 800, h: 430, age: 3, lean: 7, face: 1, shorts: 1, shirt: '#ff5d4d', pants: '#ff5d4d', socks: '#eab48c', shoe: '#eab48c', hair: '#7d4d2a', tail: 0.55, legs: [[-40, -76], [38, 10]], arms: [[-128, -150], [118, 142]], light: 1 };
      figure(g, { ...o, sil: '#fff0b4', x: 526, y: 796 });
      figure(g, o);
      // The sprinkler and its fans of water.
      limb(g, 860, 790, 10, 860, 812, 16, '#4d5a35');
      g.save();
      g.globalCompositeOperation = 'screen';
      for (let k = 0; k < 15; k++) {
        const vx = -430 + k * 58;
        const vy = -1010 - Math.sin((k / 14) * Math.PI) * 170;
        for (let i = 0; i < 46; i++) {
          const s = i / 45 + r() * 0.02;
          const x = 860 + vx * s * 1.6 + (r() - 0.5) * 16;
          const y = 788 + vy * s + 1080 * s * s + (r() - 0.5) * 14;
          if (y > 830) continue;
          blob(g, x, y, 1.6 + r() * 4.4 * (0.4 + s), `rgba(255,252,226,${0.35 + r() * 0.6})`);
        }
      }
      g.restore();
      glow(g, 1000, 80, 700, 'rgba(255,240,180,.5)');
    },
  },
  cannonball: {
    size: [1200, 900],
    draw(g, r) {
      sky(g, [[0, '#2aa4dc'], [0.45, '#8fdcf0'], [1, '#8fdcf0']]);
      blurred(g, 14, () => {
        trees(g, r, 380, 9, ['#2f7a45', '#3f8f4e', '#256a3e'], 150);
        g.fillStyle = '#e9dcc4';
        g.fillRect(0, 372, PW, 80);
        for (const [x, c] of [[160, '#ff5d4d'], [940, '#ffc22e']]) {
          g.fillStyle = c;
          g.beginPath();
          g.moveTo(x - 130, 230);
          g.quadraticCurveTo(x, 120, x + 130, 230);
          g.fill();
          g.fillRect(x - 4, 200, 8, 190);
        }
      });
      g.fillStyle = fade(g, 0, 440, 0, 900, [[0, '#7fe3ea'], [0.25, '#1fb6d6'], [1, '#0a7fc0']]);
      g.fillRect(0, 446, PW, 460);
      g.fillStyle = '#fdf7ea';
      g.fillRect(0, 436, PW, 14);
      // Light on the water.
      for (let i = 0; i < 90; i++) {
        const y = 470 + r() ** 1.4 * 430;
        const k = (y - 440) / 460;
        g.strokeStyle = `rgba(255,255,255,${0.16 + r() * 0.4})`;
        g.lineWidth = 1.5 + k * 5;
        g.beginPath();
        const x = r() * PW;
        const w = 30 + k * 130;
        g.moveTo(x, y);
        g.bezierCurveTo(x + w * 0.3, y - 8 - k * 12, x + w * 0.7, y + 8 + k * 12, x + w, y);
        g.stroke();
      }
      blurred(g, 8, () => {
        g.fillStyle = 'rgba(4,60,110,.5)';
        g.beginPath();
        g.ellipse(600, 640, 150, 24, 0, 0, 7);
        g.fill();
      });
      // Tucked up tight, high over the water.
      const x = 600;
      const y = 250;
      const skin = '#e2a878';
      const lit = '#f3c496';
      limb(g, x - 64, y + 76, 46, x + 56, y + 92, 44, '#ff5d4d');
      limb(g, x - 40, y - 26, 62, x - 58, y + 60, 60, '#ffc22e');
      blob(g, x + 6, y - 112, 62, skin);
      g.fillStyle = '#4a2f20';
      g.beginPath();
      g.arc(x - 4, y - 122, 67, Math.PI * 0.78, Math.PI * 1.98);
      g.quadraticCurveTo(x + 20, y - 160, x - 36, y - 76);
      g.fill();
      g.strokeStyle = '#4a2f20';
      g.lineWidth = 34;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x - 52, y - 150);
      g.quadraticCurveTo(x - 116, y - 226, x - 96, y - 262);
      g.stroke();
      g.strokeStyle = 'rgba(70,35,20,.9)';
      g.lineWidth = 6;
      for (const e of [14, 46]) {
        g.beginPath();
        g.arc(x + e, y - 112, 9, Math.PI * 1.1, Math.PI * 1.9);
        g.stroke();
      }
      g.fillStyle = '#8f3b32';
      g.beginPath();
      g.arc(x + 30, y - 92, 17, 0.05 * Math.PI, 0.95 * Math.PI);
      g.fill();
      limb(g, x + 52, y + 84, 40, x + 66, y - 14, 33, lit);
      limb(g, x + 66, y - 14, 31, x + 30, y + 108, 23, skin);
      limb(g, x + 24, y + 112, 17, x + 74, y + 122, 13, skin);
      limb(g, x - 40, y - 34, 25, x + 28, y + 40, 20, lit);
      limb(g, x + 28, y + 40, 20, x + 92, y + 34, 17, lit);
      // Drops shaken off, and rings where a friend went in before.
      for (let i = 0; i < 60; i++) {
        const a = r() * TAU;
        const d = 130 + r() * 150;
        blob(g, 600 + Math.cos(a) * d, 240 + Math.sin(a) * d * 0.9, 2 + r() * 5, `rgba(255,255,255,${0.5 + r() * 0.5})`);
      }
      for (let i = 0; i < 4; i++) {
        g.strokeStyle = `rgba(255,255,255,${0.75 - i * 0.16})`;
        g.lineWidth = 9 - i * 1.6;
        g.beginPath();
        g.ellipse(820, 690, 70 + i * 66, 15 + i * 15, 0, 0, 7);
        g.stroke();
      }
      for (let i = 0; i < 120; i++) {
        const a = -Math.PI * (0.16 + 0.68 * r());
        const d = 20 + r() ** 0.7 * 210;
        blob(g, 820 + Math.cos(a) * d * 0.7, 690 + Math.sin(a) * d, 2.5 + r() * 9 * (1 - d / 260), `rgba(255,255,255,${0.6 + r() * 0.4})`);
      }
      glow(g, 1080, 30, 760, 'rgba(255,250,210,.55)');
    },
  },
  lights: {
    size: [1200, 900],
    draw(g, r) {
      // Friends in the garden after dark, arms round each other, seen from behind.
      sky(g, [[0, '#14173f'], [0.5, '#4a2a6a'], [0.75, '#d4586a'], [1, '#2a1430']]);
      blurred(g, 14, () => {
        trees(g, r, 620, 8, ['#1b1536', '#251a40', '#171130'], 230);
        bokeh(g, r, 34, ['#ffcf8a', '#ff8f9f', '#ffe7b0'], 320, 640, 12, 40, 0.75);
      });
      for (const [y0, s] of [[70, 120], [150, 150], [20, 230]]) {
        g.strokeStyle = 'rgba(16,10,30,.9)';
        g.lineWidth = 3;
        g.beginPath();
        for (let x = 0; x <= PW; x += 20) g.lineTo(x, y0 + Math.sin((x / PW) * Math.PI) * s);
        g.stroke();
        for (let x = 30; x < PW; x += 74) {
          const y = y0 + Math.sin((x / PW) * Math.PI) * s + 12;
          glow(g, x, y, 58, 'rgba(255,200,110,.95)');
          blob(g, x, y, 8, '#fff6d8');
        }
      }
      g.fillStyle = '#1a0f22';
      g.fillRect(0, 830, PW, 80);
      const k = '#150c1f';
      [[190, 980, 0.6], [400, 1060, 0], [600, 1010, 0.25], [805, 1100, 0], [1020, 1000, 0.1]].forEach(([x, h, tail], i) => {
        backlit(g, { x, y: 1390, h, age: 18, back: 1, tail, face: i % 2 ? 1 : -1, legs: [[-4, -1], [5, 1]], arms: [[i ? -84 : -12, i ? -100 : 4], [i < 4 ? 84 : 150, i < 4 ? 100 : 168]] }, k, '#ff9f7a', i < 2 ? 5 : i > 2 ? -5 : 0, -5);
      });
      glow(g, 600, 420, 620, 'rgba(255,160,120,.35)');
    },
  },
};
/** The movie: nine candles, a breath, and nine little curls of smoke. s: seconds into it. */
const WISH = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ x: 392 + i * 52, y: 548 - Math.sin((i / 8) * Math.PI) * 16, out: 2.55 + i * 0.13 }));
let wishLit = null;
let wishRoom = null;
function wish(g, W, H, s) {
  g.save();
  g.scale(W / 1200, H / 900);
  if (!wishRoom) {
    [PW, PH] = [1200, 900];
    SHARP = 1;
    wishRoom = canvas(1200, 900, (q) => {
      sky(q, [[0, '#1c1026'], [1, '#0d0712']]);
      const r = rng(12);
      blurred(q, 14, () => bokeh(q, r, 30, ['#ff9d5a', '#ff6f7d', '#ffd98a', '#7fb8d9'], 40, 420, 14, 44, 0.42));
      // The others round the table, in the dark.
      blurred(q, 6, () => {
        for (const [x, y, h] of [[90, 330, 86], [250, 390, 74], [955, 385, 76], [1120, 330, 88]]) {
          blob(q, x, y, h, '#2c1a28');
          limb(q, x, y + h * 1.6, h * 0.9, x, 900, h * 1.5, '#24141f');
        }
      });
    });
  }
  g.drawImage(wishRoom, 0, 0);
  // Somebody finds the light switch, and there they all are.
  const room = smooth(3.7, 4.3, s);
  if (!wishLit) {
    wishLit = canvas(1200, 900, (q) => {
      sky(q, [[0, '#d98a52'], [0.7, '#b8583f'], [1, '#8a3a34']]);
      glow(q, 600, 60, 700, 'rgba(255,224,160,.9)');
      const r = rng(13);
      blurred(q, 10, () => bokeh(q, r, 26, ['#ffe2a8', '#ffc27a', '#ff9d8a', '#fff1cf'], 20, 330, 12, 30, 0.6));
      blurred(q, 4, () => {
        for (const [x, y, o] of [
          [96, 1080, { h: 790, shirt: '#2f7f8c', skin: '#c98a62', hair: '#2b1a16' }],
          [262, 1010, { h: 640, shirt: '#e8b13e', skin: '#f0bd92', hair: '#7a4526', tail: 0.4 }],
          [948, 1020, { h: 650, shirt: '#5b57b8', skin: '#8a5a3e', hair: '#1c1213' }],
          [1112, 1080, { h: 800, shirt: '#d8566a', skin: '#f2c39c', hair: '#4a2a1c', tail: 0.2 }],
        ]) figure(q, { x, y, age: 30, sleeves: 1, legs: [[0, 0], [0, 0]], arms: [[-150, -166], [150, 166]], face: x < 600 ? 1 : -1, light: 1, ...o });
      });
    });
  }
  if (room) {
    g.globalAlpha = room;
    g.drawImage(wishLit, 0, 0);
    g.globalAlpha = 1;
  }
  const lit = WISH.filter((c) => s < c.out).length / 9;
  const flick = 0.92 + 0.05 * Math.sin(s * 13) + 0.03 * Math.sin(s * 29 + 1);
  const L = Math.max(0.1, lit * flick, room);
  const lean = smooth(1.5, 2.4, s) * (1 - smooth(3.9, 4.8, s));
  const cheer = smooth(4, 4.6, s);
  const x = 600;
  const y = 292 + lean * 44 + Math.sin(s * 1.7) * 4;
  const warm = (a, b) => `rgb(${a.map((v, i) => Math.round(mix(b[i], v, clamp(L)))).join(',')})`;
  const skin = warm([246, 178, 124], [74, 44, 48]);
  const hair = warm([110, 62, 34], [30, 18, 22]);
  const shirt = warm([240, 90, 78], [64, 26, 38]);
  limb(g, x, y + 230, 104, x, 900, 190, shirt);
  // Hair behind, face, fringe.
  g.fillStyle = hair;
  g.beginPath();
  g.ellipse(x, y - 6, 146, 158, 0, 0, 7);
  g.fill();
  limb(g, x - 118, y + 20, 38, x - 142, y + 190, 26, hair);
  limb(g, x + 118, y + 20, 38, x + 142, y + 190, 26, hair);
  g.fillStyle = skin;
  g.beginPath();
  g.ellipse(x, y + 26, 114, 126, 0, 0, 7);
  g.fill();
  g.fillStyle = hair;
  g.beginPath();
  g.moveTo(x - 122, y + 10);
  g.quadraticCurveTo(x - 96, y - 86, x + 6, y - 78);
  g.quadraticCurveTo(x + 104, y - 82, x + 122, y + 10);
  g.quadraticCurveTo(x + 122, y - 130, x, y - 134);
  g.quadraticCurveTo(x - 122, y - 130, x - 122, y + 10);
  g.fill();
  const ink = warm([92, 40, 26], [24, 12, 18]);
  g.strokeStyle = ink;
  g.lineCap = 'round';
  g.lineWidth = 7;
  for (const e of [-1, 1]) {
    g.beginPath();
    if (cheer < 0.5) g.arc(x + e * 46, y + 14, 17, 0.12 * Math.PI, 0.88 * Math.PI);
    else g.arc(x + e * 46, y + 24, 17, 1.12 * Math.PI, 1.88 * Math.PI);
    g.stroke();
    blob(g, x + e * 74, y + 66, 26 + lean * 8, `rgba(240,96,66,${0.34 * clamp(L + 0.2)})`);
  }
  if (cheer < 0.5) {
    g.fillStyle = ink;
    g.beginPath();
    g.ellipse(x, y + 92, mix(17, 11, lean), mix(5, 13, lean), 0, 0, 7);
    g.fill();
  } else {
    g.fillStyle = ink;
    g.beginPath();
    g.arc(x, y + 78, 34, 0.04 * Math.PI, 0.96 * Math.PI);
    g.fill();
  }
  // Table and cake.
  g.fillStyle = warm([112, 52, 44], [34, 16, 22]);
  g.fillRect(0, 796, 1200, 110);
  const cw = fade(g, 330, 0, 870, 0, [[0, warm([196, 96, 104], [44, 20, 30])], [0.5, warm([255, 206, 190], [70, 40, 48])], [1, warm([196, 96, 104], [44, 20, 30])]]);
  g.fillStyle = cw;
  g.beginPath();
  g.roundRect(330, 636, 540, 176, [30, 30, 12, 12]);
  g.fill();
  g.fillStyle = warm([255, 246, 230], [84, 56, 62]);
  g.beginPath();
  g.moveTo(328, 690);
  for (let i = 0; i <= 10; i++) g.quadraticCurveTo(328 + i * 54.4 - 27, 738 + (i % 3) * 12, 328 + i * 54.4, 690);
  g.quadraticCurveTo(872, 628, 836, 626);
  g.lineTo(364, 626);
  g.quadraticCurveTo(328, 628, 328, 690);
  g.fill();
  g.save();
  g.globalCompositeOperation = 'screen';
  const halo = g.createRadialGradient(600, 540, 0, 600, 540, 640);
  halo.addColorStop(0, `rgba(255,170,80,${0.6 * lit * flick})`);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = halo;
  g.fillRect(0, 0, 1200, 900);
  g.restore();
  WISH.forEach((c, i) => {
    limb(g, c.x, c.y + 20, 7, c.x, 640, 7, warm([[255, 200, 80], [120, 196, 190], [255, 130, 120]][i % 3], [50, 32, 40]));
    const blown = smooth(2.2, c.out, s);
    if (s < c.out) {
      const f = 1 + 0.12 * Math.sin(s * 17 + i * 2);
      const bend = blown * 26 * (c.x < 600 ? -1 : 1) + Math.sin(s * 9 + i) * 2;
      g.save();
      g.globalCompositeOperation = 'screen';
      const a = g.createRadialGradient(c.x, c.y, 0, c.x, c.y, 76);
      a.addColorStop(0, 'rgba(255,206,120,.95)');
      a.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = a;
      g.fillRect(c.x - 80, c.y - 80, 160, 160);
      g.restore();
      g.fillStyle = '#fff4cc';
      g.beginPath();
      g.moveTo(c.x + bend, c.y - 34 * f * (1 - blown * 0.45));
      g.quadraticCurveTo(c.x + 13, c.y - 2, c.x, c.y + 14);
      g.quadraticCurveTo(c.x - 13, c.y - 2, c.x + bend, c.y - 34 * f * (1 - blown * 0.45));
      g.fill();
    } else {
      // A curl of smoke, thinning as it climbs.
      const d = s - c.out;
      for (let k = 0; k < 16; k++) {
        const h = (k / 15) * Math.min(1, d * 0.8) * 210;
        const px = c.x + Math.sin(h / 34 - d * 2.4 + i) * h * 0.11;
        blob(g, px, c.y - h, 4 + h * 0.075, `rgba(236,228,236,${0.17 * Math.exp(-d * 0.9) * (1 - k / 16)})`);
      }
    }
  });
  g.restore();
}
