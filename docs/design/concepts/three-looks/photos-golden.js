// Eve and Joe's photos: drawn, nobody real.
const PHOTOS = {
  shore: {
    size: [1200, 800],
    draw(g, r) {
      // Two people walking where the sand is wet, the sun nearly down.
      sky(g, [[0, '#5f6f9a'], [0.3, '#d08a86'], [0.52, '#ffc27a'], [0.6, '#ffe2a0'], [1, '#ffe2a0']]);
      blurred(g, 7, () => {
        for (let i = 0; i < 9; i++) {
          g.fillStyle = `rgba(255,${180 + i * 6},150,.28)`;
          g.beginPath();
          g.ellipse(r() * PW, 120 + r() * 220, 180 + r() * 220, 9 + r() * 12, 0, 0, 7);
          g.fill();
        }
      });
      glow(g, 760, 430, 620, 'rgba(255,214,130,.95)');
      blob(g, 760, 432, 44, '#fff6d6');
      g.fillStyle = fade(g, 0, 466, 0, 610, [[0, '#e8a070'], [1, '#8a6a7c']]);
      g.fillRect(0, 466, PW, 150);
      glints(g, r, 760, 260, 470, 606, 150, '#fff0c0');
      g.fillStyle = fade(g, 0, 590, 0, 800, [[0, '#d79a6e'], [0.4, '#a8705a'], [1, '#5b3a40']]);
      g.beginPath();
      g.moveTo(0, 612);
      g.bezierCurveTo(260, 588, 420, 626, 700, 604);
      g.bezierCurveTo(900, 590, 1050, 616, 1200, 598);
      g.lineTo(1200, 800);
      g.lineTo(0, 800);
      g.fill();
      g.strokeStyle = 'rgba(255,244,220,.8)';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(0, 612);
      g.bezierCurveTo(260, 588, 420, 626, 700, 604);
      g.bezierCurveTo(900, 590, 1050, 616, 1200, 598);
      g.stroke();
      // The sun lying on the wet sand.
      g.save();
      g.globalCompositeOperation = 'screen';
      const s = g.createRadialGradient(760, 640, 0, 760, 640, 300);
      s.addColorStop(0, 'rgba(255,206,130,.7)');
      s.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = s;
      g.fillRect(0, 600, PW, 200);
      g.restore();
      const dark = '#3a2030';
      const pair = (k, y) => {
        const one = { h: 262, age: 24, back: 1, y };
        k(g, { ...one, x: 474, legs: [[-9, -14], [12, 3]], arms: [[-16, -8], [26, 14]] });
        k(g, { ...one, x: 548, h: 238, gown: 0, tail: 0.5, face: 1, legs: [[-10, -2], [9, -8]], arms: [[-22, -14], [18, 8]] });
        // Her skirt.
        g.fillStyle = k === ink ? dark : '#ffcf90';
        g.beginPath();
        g.moveTo(536, y - 128);
        g.lineTo(562, y - 128);
        g.quadraticCurveTo(592, y - 74, 600, y - 56);
        g.quadraticCurveTo(552, y - 46, 520, y - 58);
        g.fill();
      };
      const ink = (q, o) => figure(q, { ...o, sil: dark });
      const lit = (q, o) => figure(q, { ...o, sil: '#ffd79a', x: o.x + 3, y: o.y - 2 });
      // Long shadows toward us, softened by the wet.
      g.save();
      g.globalAlpha = 0.42;
      g.filter = `blur(${3 * SHARP}px)`;
      g.translate(0, 700 * 1.62);
      g.transform(1, 0, -0.42, -0.62, 294, 0);
      pair(ink, 700);
      g.restore();
      pair(lit, 700);
      pair(ink, 700);
    },
  },
  aisle: {
    size: [1200, 800],
    draw(g, r) {
      // Just married, walking out under the trees, seen from behind.
      sky(g, [[0, '#ffeab4'], [0.6, '#f0c070'], [1, '#b98a4a']]);
      glow(g, 600, 300, 620, 'rgba(255,246,206,.95)');
      blurred(g, 15, () => {
        trees(g, r, 420, 8, ['#8f9a4c', '#b0ae5a', '#76863e', '#c9b45a'], 210);
        g.fillStyle = '#a6a24e';
        g.fillRect(0, 440, PW, 380);
      });
      g.fillStyle = fade(g, 0, 440, 0, 800, [[0, '#f6e3b0'], [1, '#c79a66']]);
      g.beginPath();
      g.moveTo(556, 440);
      g.lineTo(648, 440);
      g.lineTo(900, 800);
      g.lineTo(300, 800);
      g.fill();
      // Guests on either side, throwing petals.
      blurred(g, 3.5, () => {
        const cols = ['#7e5a64', '#51607a', '#8a6a4a', '#6a4a5e', '#4e6a62', '#93705e'];
        for (const side of [-1, 1]) for (let i = 0; i < 6; i++) {
          const k = i / 5;
          const x = 600 + side * mix(96, 500, k ** 1.2);
          const h = mix(170, 560, k ** 1.3);
          const y = mix(486, 900, k ** 1.25);
          figure(g, { x, y, h, age: 30, face: -side, shirt: cols[(i + (side > 0 ? 3 : 0)) % 6], pants: '#4a4048', hair: ['#2a1a14', '#6a4028', '#b08a50'][i % 3], sleeves: 1, light: -side, arms: side < 0 ? [[-8, 4], [118, 142]] : [[-118, -142], [8, -4]] });
        }
      });
      shadow(g, 575, 714, 130, 0.4, -10);
      // The couple.
      const him = { x: 520, y: 706, h: 400, age: 25, back: 1, shirt: '#343a52', pants: '#343a52', shoe: '#1d1d28', hair: '#4a2c1c', sleeves: 1, legs: [[-9, -3], [11, 7]], arms: [[-16, -6], [40, 22]], light: 1 };
      const her = { x: 636, y: 706, h: 366, age: 24, back: 1, shirt: '#fff8ea', pants: '#f3e4ca', shoe: '#f3e4ca', skin: '#eeb892', hair: '#7a4426', gown: 1, legs: [[-4, -1], [4, 1]], arms: [[-34, -30], [96, 150]], light: -1 };
      figure(g, { ...him, sil: '#fff0c4', x: 524, y: 703 });
      figure(g, him);
      // The skirt, spreading behind her, and the veil.
      g.fillStyle = fade(g, 560, 0, 760, 0, [[0, '#fffdf4'], [0.5, '#fff3dc'], [1, '#dcc3a0']]);
      g.beginPath();
      g.moveTo(614, 520);
      g.lineTo(660, 520);
      g.bezierCurveTo(690, 600, 744, 660, 770, 722);
      g.bezierCurveTo(700, 748, 610, 744, 556, 718);
      g.bezierCurveTo(584, 650, 604, 590, 614, 520);
      g.fill();
      figure(g, { ...her, legs: [[0, 0], [0, 0]] });
      g.fillStyle = 'rgba(255,252,240,.62)';
      g.beginPath();
      g.moveTo(620, 366);
      g.quadraticCurveTo(640, 350, 662, 368);
      g.bezierCurveTo(704, 450, 712, 560, 742, 640);
      g.quadraticCurveTo(672, 668, 602, 636);
      g.bezierCurveTo(610, 560, 606, 450, 620, 366);
      g.fill();
      // Flowers held up.
      for (let i = 0; i < 9; i++) blob(g, 732 + (r() - 0.5) * 40, 398 + (r() - 0.5) * 34, 11, ['#f6b0a0', '#fff1df', '#e87f7a'][i % 3]);
      for (let i = 0; i < 150; i++) {
        const y = 170 + r() * 520;
        g.save();
        g.translate(200 + r() * 800, y);
        g.rotate(r() * 6);
        g.fillStyle = ['#fff6e6', '#ffd0c0', '#fbb7a8'][i % 3];
        g.globalAlpha = 0.55 + r() * 0.45;
        g.beginPath();
        const s = 3 + r() * 6;
        g.ellipse(0, 0, s, s * 0.55, 0, 0, 7);
        g.fill();
        g.restore();
      }
      glow(g, 600, 200, 520, 'rgba(255,240,190,.55)');
    },
  },
  window: {
    size: [800, 1066],
    draw(g, r) {
      // A new baby, held up to the morning.
      sky(g, [[0, '#c9966a'], [1, '#7a4c3c']]);
      g.fillStyle = '#fff4d6';
      g.fillRect(250, 110, 400, 620);
      blurred(g, 12, () => {
        g.save();
        g.beginPath();
        g.rect(250, 110, 400, 620);
        g.clip();
        g.fillStyle = fade(g, 0, 110, 0, 730, [[0, '#fffaf0'], [0.6, '#ffe8b0'], [1, '#d9cf86']]);
        g.fillRect(250, 110, 400, 620);
        for (let i = 0; i < 26; i++) blob(g, 250 + r() * 400, 500 + r() * 240, 30 + r() * 40, ['#c4c274', '#dfd28c', '#a8b066'][i % 3]);
        g.restore();
      });
      g.strokeStyle = '#f4dcb4';
      g.lineWidth = 16;
      g.strokeRect(250, 110, 400, 620);
      g.lineWidth = 9;
      for (const [a, b, c, d] of [[450, 110, 450, 730], [250, 316, 650, 316], [250, 522, 650, 522]]) {
        g.beginPath();
        g.moveTo(a, b);
        g.lineTo(c, d);
        g.stroke();
      }
      // Curtains with the light in them.
      for (const s of [-1, 1]) {
        const x0 = s < 0 ? 130 : 610;
        g.fillStyle = fade(g, x0, 0, x0 + 170, 0, s < 0 ? [[0, '#e8c092'], [0.5, '#fff0cc'], [0.8, '#f0cf9c'], [1, '#fff6dc']] : [[0, '#fff6dc'], [0.3, '#f0cf9c'], [0.6, '#fff0cc'], [1, '#e0b484']]);
        g.beginPath();
        g.moveTo(x0, 80);
        g.lineTo(x0 + 170, 80);
        g.bezierCurveTo(x0 + (s < 0 ? 130 : 190), 400, x0 + (s < 0 ? 120 : 170), 640, x0 + (s < 0 ? 150 : 170), 930);
        g.lineTo(x0, 930);
        g.bezierCurveTo(x0 + (s < 0 ? -4 : 30), 640, x0 + (s < 0 ? 0 : 40), 400, x0, 80);
        g.fill();
      }
      glow(g, 450, 360, 640, 'rgba(255,230,170,.6)');
      const dark = '#4a2a2a';
      const rim = '#ffe9bc';
      const pose = { x: 420, y: 1350, h: 990, age: 28, face: 1, lean: -5, armless: 1, legs: [[0, 0], [0, 0]] };
      const holding = (dx, dy, c) => {
        const at = (x0, y0, r0, x1, y1, r1) => limb(g, x0 + dx, y0 + dy, r0, x1 + dx, y1 + dy, r1, c);
        const f = figure(g, { ...pose, sil: c, x: pose.x + dx, y: pose.y + dy });
        // Her hair, pinned up, and her face turned down to the baby.
        blob(g, f.head.x - 54, f.head.y - 52, 38, c);
        blob(g, f.head.x - 6, f.head.y - 12, f.head.r * 1.06, c);
        at(420, 620, 46, 440, 780, 36);
        at(440, 780, 36, 596, 736, 24);
        // The baby on her shoulder: a back, a small head, a hand on her neck.
        at(532, 610, 54, 520, 706, 62);
        at(548, 520, 47, 552, 536, 47);
        at(520, 590, 18, 474, 566, 13);
        at(566, 730, 24, 598, 768, 17);
      };
      holding(6, -5, rim);
      holding(0, 0, dark);
      glow(g, 560, 420, 330, 'rgba(255,236,190,.42)');
    },
  },
  dock: {
    size: [1200, 800],
    draw(g, r) {
      sky(g, [[0, '#4d5c8a'], [0.34, '#c98090'], [0.5, '#ffb978'], [1, '#ffb978']]);
      glow(g, 600, 372, 560, 'rgba(255,220,140,.95)');
      ridge(g, { y: 372, amp: 96, wide: 300, seed: 5, col: '#a0687a', foot: '#e2a07a', base: 402 });
      ridge(g, { y: 392, amp: 52, wide: 170, seed: 8, col: '#6e4660', foot: '#a86a6c', base: 402 });
      g.fillStyle = fade(g, 0, 400, 0, 800, [[0, '#ffc78a'], [0.3, '#d98a80'], [1, '#4a4668']]);
      g.fillRect(0, 400, PW, 400);
      glints(g, r, 600, 210, 404, 760, 240, '#fff0c4');
      // The boards run out to them.
      g.fillStyle = fade(g, 0, 560, 0, 800, [[0, '#5a3a44'], [1, '#2c1e2c']]);
      g.beginPath();
      g.moveTo(380, 588);
      g.lineTo(820, 588);
      g.lineTo(1010, 800);
      g.lineTo(190, 800);
      g.fill();
      g.strokeStyle = 'rgba(255,190,140,.3)';
      for (let i = 0; i < 9; i++) {
        const y = 596 + i * i * 2.9 + i * 6;
        g.lineWidth = 1.5 + i * 0.5;
        g.beginPath();
        const k = (y - 588) / 212;
        g.moveTo(mix(380, 190, k), y);
        g.lineTo(mix(820, 1010, k), y);
        g.stroke();
      }
      for (const x of [372, 828]) limb(g, x, 520, 13, x, 640, 15, '#2c1c28');
      // The four of them, sitting on the end, seen from behind.
      const dark = '#33202e';
      const sat = (x, s, hair, tail) => {
        for (const [c, dx, dy] of [['#ffd89a', 0, -4], [dark, 0, 0]]) {
          const X = x + dx;
          const Y = 596 + dy;
          limb(g, X, Y - 118 * s, 30 * s, X, Y - 26 * s, 38 * s, c);
          limb(g, X - 28 * s, Y - 116 * s, 13 * s, X - 48 * s, Y - 16 * s, 10 * s, c);
          limb(g, X + 28 * s, Y - 116 * s, 13 * s, X + 48 * s, Y - 16 * s, 10 * s, c);
          limb(g, X, Y - 150 * s, 11 * s, X, Y - 176 * s, 11 * s, c);
          blob(g, X, Y - 186 * s, 28 * s, c);
          if (hair) blob(g, X, Y - 180 * s, 32 * s, c);
          if (tail) limb(g, X, Y - 180 * s, 26 * s, X + 3, Y - 120 * s, 16 * s, c);
        }
      };
      sat(440, 1.12);
      sat(548, 0.68, 0, 1);
      sat(634, 0.58, 1);
      sat(748, 1.02, 1, 1);
    },
  },
  bench: {
    size: [1200, 800],
    draw(g, r) {
      sky(g, [[0, '#86a0b8'], [0.35, '#f0c08c'], [0.6, '#ffdc9c'], [1, '#ffdc9c']]);
      glow(g, 820, 330, 620, 'rgba(255,236,170,.95)');
      blob(g, 820, 330, 40, '#fffbe6');
      ridge(g, { y: 420, amp: 120, wide: 360, seed: 21, col: '#b9988c', foot: '#f0c896', base: 560 });
      ridge(g, { y: 470, amp: 90, wide: 280, seed: 22, col: '#94786c', foot: '#dcae7a', base: 620 });
      ridge(g, { y: 540, amp: 90, wide: 320, seed: 23, col: '#6e6248', foot: '#b89a58', base: 700 });
      g.fillStyle = fade(g, 0, 590, 0, 800, [[0, '#9a8a42'], [1, '#4a4526']]);
      g.beginPath();
      g.moveTo(0, 636);
      g.quadraticCurveTo(600, 570, 1200, 640);
      g.lineTo(1200, 800);
      g.lineTo(0, 800);
      g.fill();
      for (let i = 0; i < 900; i++) {
        const x = r() * PW;
        const y = 640 + r() * 170;
        g.strokeStyle = r() > 0.5 ? 'rgba(250,216,120,.5)' : 'rgba(70,66,30,.5)';
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (r() - 0.5) * 14, y - 14 - r() * 18);
        g.stroke();
      }
      const wood = '#4a3428';
      const back = (dx, dy, c) => {
        const seat = (x, s, col) => {
          limb(g, x + dx, 520 + dy, 42 * s, x + dx, 606 + dy, 47 * s, c || col);
          limb(g, x + dx, 476 + dy, 14 * s, x + dx, 450 + dy, 14 * s, c || '#dba884');
        };
        seat(500, 1.08, '#5a6a78');
        seat(620, 0.95, '#a8645a');
      };
      back(4, -4, '#ffe9b4');
      back(0, 0);
      // His arm round her, silver hair, her head on his shoulder.
      limb(g, 520, 512, 20, 604, 528, 17, '#50606e');
      limb(g, 604, 528, 16, 656, 548, 13, '#50606e');
      for (const [dx, dy, a, b] of [[4, -4, '#fff4cc', '#fff4cc'], [0, 0, '#d9d2c6', '#efe6da']]) {
        blob(g, 504 + dx, 418 + dy, 39, a);
        blob(g, 588 + dx, 434 + dy, 37, b);
        blob(g, 604 + dx, 404 + dy, 19, b);
      }
      g.fillStyle = wood;
      g.fillRect(384, 566, 372, 22);
      g.fillRect(384, 606, 372, 22);
      g.fillRect(378, 652, 384, 18);
      for (const x of [398, 726]) g.fillRect(x, 556, 16, 176);
      g.fillStyle = 'rgba(255,226,160,.6)';
      g.fillRect(384, 565, 372, 3);
      g.fillRect(384, 605, 372, 3);
      glow(g, 860, 300, 560, 'rgba(255,230,160,.5)');
    },
  },
  porch: {
    size: [1200, 800],
    draw(g, r) {
      sky(g, [[0, '#26315a'], [0.55, '#8a5a7a'], [0.8, '#e89a78'], [1, '#e89a78']]);
      blurred(g, 10, () => trees(g, r, 600, 7, ['#2c2a44', '#3a3350', '#252440'], 210));
      g.fillStyle = '#2f3130';
      g.fillRect(0, 640, PW, 160);
      const w = '#8f7f86';
      g.fillStyle = w;
      g.fillRect(330, 330, 560, 320);
      for (let i = 0; i < 16; i++) {
        g.fillStyle = 'rgba(30,20,40,.16)';
        g.fillRect(330, 344 + i * 20, 560, 3);
      }
      g.fillStyle = '#4a3a4e';
      g.beginPath();
      g.moveTo(290, 344);
      g.lineTo(610, 150);
      g.lineTo(930, 344);
      g.fill();
      g.fillRect(720, 170, 54, 110);
      for (const [x, y, ww, h] of [[390, 420, 120, 130], [710, 420, 120, 130], [560, 230, 100, 80]]) {
        glow(g, x + ww / 2, y + h / 2, 240, 'rgba(255,190,100,.6)');
        g.fillStyle = '#ffd98c';
        g.fillRect(x, y, ww, h);
        g.fillStyle = '#5a4450';
        g.fillRect(x + ww / 2 - 3, y, 6, h);
        g.fillRect(x, y + h / 2 - 3, ww, 6);
      }
      g.fillStyle = '#a8483e';
      g.fillRect(566, 420, 92, 230);
      blob(g, 642, 540, 6, '#ffd98c');
      glow(g, 612, 400, 200, 'rgba(255,214,130,.9)');
      g.fillStyle = '#6a5660';
      g.fillRect(520, 648, 190, 22);
      g.fillRect(500, 670, 230, 24);
      const dark = '#241826';
      const p = (x, s, tail) => {
        for (const [c, d] of [['#ffcf8a', -3], [dark, 0]]) {
          limb(g, x, 560 + d, 21 * s, x, 632 + d, 26 * s, c);
          limb(g, x, 640 + d, 17 * s, x + 26 * s, 654 + d, 14 * s, c);
          limb(g, x + 26 * s, 654 + d, 13 * s, x + 30 * s, 706 + d, 10 * s, c);
          blob(g, x + 4, 520 + d, 20 * s, c);
          if (tail) limb(g, x - 8, 522 + d, 14, x - 14, 568 + d, 9, c);
        }
      };
      p(578, 1.1);
      p(640, 1, 1);
      limb(g, 594, 566, 9, 636, 576, 8, dark);
      for (let i = 0; i < 40; i++) blob(g, r() * PW, r() * 260, 1 + r() * 1.6, 'rgba(255,245,220,.7)');
    },
  },
  drive: {
    size: [1200, 800],
    draw(g, r) {
      sky(g, [[0, '#7fa6bd'], [0.45, '#f2d39c'], [1, '#f2d39c']]);
      glow(g, 300, 260, 620, 'rgba(255,236,170,.85)');
      ridge(g, { y: 420, amp: 150, wide: 300, seed: 31, col: '#a98a86', foot: '#e8c090', base: 520 });
      ridge(g, { y: 480, amp: 80, wide: 240, seed: 32, col: '#8a7a56', foot: '#c8a860', base: 600 });
      g.fillStyle = fade(g, 0, 500, 0, 800, [[0, '#c8ac5a'], [1, '#7a6a34']]);
      g.fillRect(0, 506, PW, 300);
      blurred(g, 2, () => {
        for (let i = 0; i < 700; i++) {
          g.fillStyle = r() > 0.5 ? 'rgba(255,226,130,.6)' : 'rgba(110,90,40,.4)';
          const y = 510 + r() ** 1.5 * 290;
          g.fillRect(r() * PW, y, 3 + (y - 500) / 20, 1 + (y - 500) / 80);
        }
      });
      g.fillStyle = '#6a5c5c';
      g.beginPath();
      g.moveTo(0, 660);
      g.lineTo(1200, 610);
      g.lineTo(1200, 716);
      g.lineTo(0, 790);
      g.fill();
      shadow(g, 640, 712, 260, 0.5, -20);
      // An open car, two heads and a scarf in the wind.
      const c = fade(g, 0, 540, 0, 700, [[0, '#f0785a'], [1, '#a23c32']]);
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(386, 690);
      g.quadraticCurveTo(372, 612, 430, 604);
      g.lineTo(560, 596);
      g.lineTo(600, 604);
      g.lineTo(748, 600);
      g.quadraticCurveTo(880, 604, 902, 640);
      g.quadraticCurveTo(910, 684, 890, 690);
      g.fill();
      g.strokeStyle = '#ffe6c0';
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(744, 602);
      g.lineTo(706, 540);
      g.stroke();
      g.fillStyle = 'rgba(255,240,210,.8)';
      g.fillRect(396, 640, 500, 6);
      const head = (x, y, h, s) => {
        limb(g, x, y + 26, 13, x, y + 70, 26, s);
        blob(g, x + 2, y, 22, '#e8b48c');
        g.fillStyle = h;
        g.beginPath();
        g.arc(x - 3, y - 4, 25, Math.PI * 0.55, Math.PI * 1.95);
        g.fill();
      };
      head(624, 542, '#4a2c1c', '#f4ead6');
      head(560, 548, '#7a4426', '#ffd06a');
      g.fillStyle = c;
      g.fillRect(500, 599, 204, 40);
      g.strokeStyle = '#fff1d4';
      g.lineWidth = 13;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(546, 562);
      g.bezierCurveTo(500, 540, 470, 586, 424, 552);
      g.stroke();
      for (const x of [474, 812]) {
        blob(g, x, 690, 46, '#2a2226');
        blob(g, x, 690, 22, '#efe2cc');
        blob(g, x, 690, 8, '#8a7a70');
      }
    },
  },
};
/** The movie: a slow dance under a string of lights. s: seconds into it. */
let floorOf = null;
function dance(g, W, H, s) {
  g.save();
  g.scale(W / 1200, H / 800);
  if (!floorOf) {
    [PW, PH] = [1200, 800];
    SHARP = 1;
    floorOf = canvas(1200, 800, (q) => {
      const r = rng(5);
      sky(q, [[0, '#2a1c3a'], [0.62, '#8a4a50'], [0.8, '#3a2230'], [1, '#1d1220']]);
      blurred(q, 16, () => {
        trees(q, r, 600, 8, ['#2c1e36', '#38243e', '#251a30'], 230);
        bokeh(q, r, 46, ['#ffc070', '#ff9a78', '#ffe2a4'], 250, 610, 12, 46, 0.62);
      });
      q.fillStyle = fade(q, 0, 630, 0, 800, [[0, '#5a3434'], [1, '#1f141e']]);
      q.fillRect(0, 636, 1200, 170);
      glow(q, 600, 660, 460, 'rgba(255,176,104,.55)');
    });
  }
  g.drawImage(floorOf, 0, 0);
  for (const [y0, sag, k] of [[40, 150, 0], [120, 190, 1.7]]) {
    g.strokeStyle = 'rgba(20,10,24,.9)';
    g.lineWidth = 3;
    const at = (x) => y0 + Math.sin((x / 1200) * Math.PI) * (sag + Math.sin(s * 0.9 + k) * 5);
    g.beginPath();
    for (let x = 0; x <= 1200; x += 24) g.lineTo(x, at(x));
    g.stroke();
    for (let x = 34; x < 1200; x += 88) {
      const y = at(x) + 13;
      const tw = 0.8 + 0.2 * Math.sin(s * 2.1 + x * 1.3 + k);
      glow(g, x, y, 66, `rgba(255,196,104,${0.9 * tw})`);
      blob(g, x, y, 8, '#fff2cc');
    }
  }
  // They turn slowly on the spot, leaning into each other, and she is spun once.
  const sway = Math.sin(s * 1.45);
  const spin = smooth(2.3, 4.1, s);
  const apart = Math.sin(Math.PI * clamp((s - 2) / 2.5));
  const y = 712;
  const dark = '#24141f';
  g.save();
  g.globalAlpha = 0.5;
  g.filter = 'blur(9px)';
  g.fillStyle = '#120a14';
  g.beginPath();
  g.ellipse(600, 716, 170, 20, 0, 0, 7);
  g.fill();
  g.restore();
  const wide = Math.cos(spin * TAU);
  for (const [c, dx, dy] of [['#ffc88a', 0, -4], [dark, 0, 0]]) {
    const hx = 548 + sway * 13 - apart * 34 + dx;
    const wx = 650 + sway * 15 + apart * 46 + dx;
    const he = figure(g, { x: hx, y: y + dy, h: 470, age: 50, sil: c, face: 1, armless: 1, lean: 4 + sway * 1.6 - apart * 3, legs: [[-7 + sway * 4, -3], [9 + sway * 4, 4]] });
    g.fillStyle = c;
    // Her dress swings out as she turns.
    const w = mix(58, 128, apart) + Math.abs(sway) * 10;
    g.beginPath();
    g.moveTo(wx - 24, y - 262 + dy);
    g.lineTo(wx + 24, y - 262 + dy);
    g.bezierCurveTo(wx + 40, y - 180 + dy, wx + w, y - 90 + dy, wx + w + sway * 16, y - 54 + dy);
    g.quadraticCurveTo(wx, y - 30 + dy, wx - w + sway * 16, y - 54 + dy);
    g.bezierCurveTo(wx - w, y - 90 + dy, wx - 40, y - 180 + dy, wx - 24, y - 262 + dy);
    g.fill();
    const she = figure(g, { x: wx, y: y + dy, h: 424, age: 48, sil: c, face: wide < 0 ? 1 : -1, armless: 1, lean: -5 + sway * 1.6 + apart * 6, legs: [[-5, -2], [6, 3]] });
    blob(g, she.head.x - (wide < 0 ? 1 : -1) * 22, she.head.y - 16, 17, c);
    // Arms go from shoulder to elbow to a place: round each other, or up over her head as she turns.
    const reach = (a, ex, ey, hand, r0) => {
      limb(g, a.x, a.y, r0, ex, ey, r0 * 0.8, c);
      limb(g, ex, ey, r0 * 0.78, hand.x, hand.y, r0 * 0.56, c);
      blob(g, hand.x, hand.y, r0 * 0.66, c);
    };
    const hs = { x: he.neck.x + 18, y: he.neck.y + 16 };
    const ss = { x: she.neck.x - 16, y: she.neck.y + 14 };
    const top = { x: mix(ss.x + 40, (hs.x + ss.x) / 2 + 26, apart), y: mix(ss.y + 74, ss.y - 118, apart) };
    reach(hs, mix((hs.x + top.x) / 2, hs.x + 48, apart), mix(hs.y + 62, hs.y - 34, apart), top, 14);
    const his = { x: mix(he.neck.x + 6, top.x, apart), y: mix(he.neck.y - 2, top.y, apart) };
    reach(ss, mix(ss.x - 30, ss.x - 14, apart), mix(ss.y + 16, ss.y - 58, apart), his, 11);
    // Her other arm floats out as she turns; his other hand rests behind him.
    if (apart > 0.02) reach({ x: she.neck.x + 16, y: she.neck.y + 14 }, she.neck.x + mix(24, 66, apart), she.neck.y + mix(60, 48, apart), { x: she.neck.x + mix(20, 122, apart), y: she.neck.y + mix(110, 74, apart) }, 11);
    reach({ x: he.neck.x - 24, y: he.neck.y + 18 }, he.neck.x - 40, he.neck.y + 84, { x: mix(wx - 8, he.neck.x - 14, apart), y: he.neck.y + mix(116, 138, apart) }, 13);
  }
  // Dust in the light, and the film's own dark corners.
  for (let i = 0; i < 26; i++) {
    const x = (i * 197 + s * (8 + (i % 5) * 3)) % 1240;
    const yy = 700 - ((i * 131 + s * (10 + (i % 7) * 4)) % 620);
    blob(g, x, yy, 1.6 + (i % 3), `rgba(255,224,170,${0.22 + 0.2 * Math.sin(s * 1.3 + i)})`);
  }
  const v = g.createRadialGradient(600, 400, 300, 600, 400, 760);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(20,6,16,.55)');
  g.fillStyle = v;
  g.fillRect(0, 0, 1200, 800);
  g.restore();
}
