// The trip: eleven days along an invented coast. Drawn, nobody real.
const PHOTOS = {
  stacks: {
    size: [1200, 800],
    draw(g, r) {
      // Rocks standing in the sea, the tide just out.
      sky(g, [[0, '#2c5f7e'], [0.28, '#7ba6a6'], [0.46, '#ffd08a'], [0.56, '#ff9e64'], [1, '#ff9e64']]);
      blurred(g, 6, () => {
        for (let i = 0; i < 12; i++) {
          g.fillStyle = `rgba(255,${150 + i * 8},${110 + i * 4},.32)`;
          g.beginPath();
          g.ellipse(r() * PW, 90 + r() * 250, 160 + r() * 260, 6 + r() * 12, -0.03, 0, 7);
          g.fill();
        }
      });
      glow(g, 420, 430, 560, 'rgba(255,220,140,.95)');
      blob(g, 420, 430, 38, '#fff5d0');
      g.fillStyle = fade(g, 0, 452, 0, 600, [[0, '#e88f62'], [0.5, '#a8786c'], [1, '#4d6f7c']]);
      g.fillRect(0, 452, PW, 160);
      glints(g, r, 420, 190, 456, 600, 170, '#ffeab8');
      const rock = (x, y, w, h, seed, col, foot) => {
        const n = bumps(seed);
        g.fillStyle = fade(g, 0, y - h, 0, y, [[0, col], [1, foot]]);
        g.beginPath();
        g.moveTo(x - w / 2, y);
        for (let i = 0; i <= 40; i++) {
          const k = i / 40;
          const side = Math.min(1, Math.sin(k * Math.PI) ** 0.42);
          g.lineTo(x - w / 2 + w * k + (n(k * 9, 2) - 0.5) * w * 0.07, y - h * side * (0.72 + 0.34 * n(k * 5 + 3, 3)));
        }
        g.lineTo(x + w / 2, y);
        g.fill();
      };
      rock(130, 470, 210, 90, 3, '#a07a7c', '#d08f74');
      rock(960, 486, 330, 250, 11, '#4b4654', '#a06a62');
      for (let i = 0; i < 9; i++) fir(g, 880 + i * 20 + r() * 8, 268 + Math.abs(i - 4) * 9, 34 + r() * 20, '#3a3a48', r);
      rock(700, 494, 120, 190, 17, '#544a56', '#aa7264');
      rock(1140, 500, 130, 130, 23, '#463f4c', '#94635e');
      // Wet sand holding the sky.
      g.fillStyle = fade(g, 0, 586, 0, 800, [[0, '#f0a872'], [0.45, '#96736e'], [1, '#3a4450']]);
      g.beginPath();
      g.moveTo(0, 604);
      g.bezierCurveTo(300, 578, 520, 616, 800, 592);
      g.bezierCurveTo(960, 580, 1080, 604, 1200, 590);
      g.lineTo(1200, 800);
      g.lineTo(0, 800);
      g.fill();
      blurred(g, 7, () => {
        g.save();
        g.globalAlpha = 0.5;
        g.fillStyle = '#4b3f4a';
        for (const [x, w, h] of [[960, 280, 150], [700, 90, 120], [1140, 100, 80]]) {
          g.beginPath();
          g.ellipse(x, 606 + h / 2, w / 2, h / 2, 0, 0, 7);
          g.fill();
        }
        g.restore();
      });
      glow(g, 420, 680, 260, 'rgba(255,196,120,.7)');
      g.lineCap = 'round';
      for (const [y, a] of [[604, 0.95], [628, 0.5], [668, 0.28]]) {
        g.strokeStyle = `rgba(255,248,232,${a})`;
        g.lineWidth = 5 - (y - 604) / 24;
        g.beginPath();
        g.moveTo(-10, y);
        g.bezierCurveTo(300, y - 26, 520, y + 14, 800, y - 12);
        g.bezierCurveTo(960, y - 24, 1080, y, 1210, y - 14);
        g.stroke();
      }
      // Two children and a dog, small at the edge of the water.
      const k = '#2e2431';
      figure(g, { x: 268, y: 690, h: 108, age: 9, sil: k, tail: 0.6, legs: [[-22, -40], [26, 6]], arms: [[-60, -90], [50, 80]] });
      figure(g, { x: 338, y: 684, h: 92, age: 7, sil: k, face: 1, legs: [[-30, -60], [30, 4]], arms: [[-130, -150], [120, 150]] });
      limb(g, 206, 668, 9, 234, 666, 8, k);
      for (const x of [203, 212, 230, 238]) limb(g, x, 672, 3, x - 3, 690, 2, k);
      limb(g, 238, 662, 6, 246, 650, 7, k);
      limb(g, 200, 664, 3, 190, 650, 2, k);
    },
  },
  lighthouse: {
    size: [1200, 800],
    draw(g, r) {
      sky(g, [[0, '#24506e'], [0.4, '#7fa4ac'], [0.62, '#f2cfa0'], [1, '#f2cfa0']]);
      blurred(g, 12, () => {
        for (let i = 0; i < 10; i++) {
          g.fillStyle = 'rgba(255,236,214,.35)';
          g.beginPath();
          g.ellipse(r() * PW, 200 + r() * 240, 150 + r() * 200, 14 + r() * 18, 0, 0, 7);
          g.fill();
        }
      });
      g.fillStyle = fade(g, 0, 500, 0, 800, [[0, '#a5b7ae'], [0.3, '#4f8390'], [1, '#1c4658']]);
      g.fillRect(0, 500, PW, 300);
      glints(g, r, 300, 340, 505, 760, 170, '#f7e3c0');
      const land = (y0, seed, c0, c1, x0) => {
        const n = bumps(seed);
        g.fillStyle = fade(g, 0, y0 - 120, 0, 760, [[0, c0], [1, c1]]);
        g.beginPath();
        g.moveTo(PW, 800);
        g.lineTo(PW, y0 - 130);
        for (let x = PW; x >= x0; x -= 6) {
          const k = (x - x0) / (PW - x0);
          g.lineTo(x, y0 - 130 * Math.min(1, k * 3.2) ** 0.5 - 28 * n(x / 90, 3) * Math.min(1, k * 6));
        }
        g.bezierCurveTo(x0 - 6, y0 + 60, x0 + 40, y0 + 140, x0 - 30, 800);
        g.fill();
      };
      land(500, 61, '#7d9a94', '#8aa7a4', 640);
      land(470, 62, '#6d8a4e', '#33403a', 500);
      // Cliff shade.
      g.save();
      g.globalAlpha = 0.35;
      for (let i = 0; i < 60; i++) {
        const x = 512 + r() * 690;
        g.strokeStyle = r() > 0.5 ? '#26302e' : '#b89a78';
        g.lineWidth = 2 + r() * 4;
        g.beginPath();
        g.moveTo(x, 470 + r() * 40);
        g.lineTo(x - 10 + r() * 20, 560 + r() * 220);
        g.stroke();
      }
      g.restore();
      for (let i = 0; i < 13; i++) fir(g, 900 + i * 24 + r() * 10, 344 + r() * 14, 80 + r() * 76, ['#2d4a3e', '#36573f', '#25413a'][i % 3], r);
      // The keeper's house and the light.
      g.fillStyle = '#f4ead8';
      g.fillRect(706, 300, 118, 56);
      g.fillStyle = '#a63f34';
      g.beginPath();
      g.moveTo(692, 304);
      g.lineTo(765, 256);
      g.lineTo(838, 304);
      g.fill();
      for (const x of [722, 788]) {
        glow(g, x + 8, 326, 50, 'rgba(255,200,110,.9)');
        g.fillStyle = '#ffd98c';
        g.fillRect(x, 316, 18, 22);
      }
      g.fillStyle = fade(g, 606, 0, 684, 0, [[0, '#ffffff'], [0.45, '#f4ead8'], [1, '#a99f98']]);
      g.beginPath();
      g.moveTo(622, 130);
      g.lineTo(668, 130);
      g.lineTo(684, 362);
      g.lineTo(606, 362);
      g.fill();
      g.fillStyle = '#a63f34';
      g.beginPath();
      g.moveTo(617, 200);
      g.lineTo(673, 200);
      g.lineTo(677, 256);
      g.lineTo(613, 256);
      g.fill();
      g.fillStyle = '#2b2f36';
      g.fillRect(610, 122, 70, 9);
      g.fillRect(624, 78, 42, 46);
      g.beginPath();
      g.arc(645, 80, 25, Math.PI, 0);
      g.fill();
      g.fillStyle = '#ffeaa8';
      g.fillRect(629, 86, 32, 32);
      g.save();
      g.globalCompositeOperation = 'screen';
      g.filter = `blur(${5 * SHARP}px)`;
      for (const [dx, dy0, dy1, a] of [[-760, -80, 60, 0.7], [620, -110, -20, 0.5]]) {
        const s = g.createLinearGradient(645, 0, 645 + dx, 0);
        s.addColorStop(0, `rgba(255,240,180,${a})`);
        s.addColorStop(1, 'rgba(255,240,180,0)');
        g.fillStyle = s;
        g.beginPath();
        g.moveTo(645, 98);
        g.lineTo(645 + dx, 98 + dy0);
        g.lineTo(645 + dx, 98 + dy1);
        g.lineTo(645, 108);
        g.fill();
      }
      g.restore();
      glow(g, 645, 100, 180, 'rgba(255,240,180,.95)');
      // Surf at the foot, and birds.
      blurred(g, 2.5, () => {
        g.fillStyle = 'rgba(255,255,255,.85)';
        for (let i = 0; i < 34; i++) {
          g.beginPath();
          g.ellipse(470 + r() * 150, 700 + r() * 100, 12 + r() * 40, 3 + r() * 7, 0, 0, 7);
          g.fill();
        }
      });
      g.strokeStyle = '#24404e';
      g.lineWidth = 3;
      for (const [x, y, s] of [[260, 230, 14], [310, 206, 11], [352, 246, 9], [420, 190, 8]]) {
        g.beginPath();
        g.moveTo(x - s, y - s * 0.5);
        g.quadraticCurveTo(x - s * 0.4, y - s * 0.6, x, y);
        g.quadraticCurveTo(x + s * 0.4, y - s * 0.6, x + s, y - s * 0.5);
        g.stroke();
      }
    },
  },
  forest: {
    size: [1200, 800],
    draw(g, r) {
      // The road through the tall trees, early.
      sky(g, [[0, '#cfdcb8'], [0.6, '#f3e7b6'], [1, '#8f9c6a']]);
      glow(g, 660, 260, 620, 'rgba(255,248,206,.95)');
      const trunk = (x, w, col, lit) => {
        g.fillStyle = fade(g, x - w / 2, 0, x + w / 2, 0, [[0, col], [0.7, col], [1, lit]]);
        g.beginPath();
        g.moveTo(x - w * 0.42, -10);
        g.lineTo(x + w * 0.42, -10);
        g.quadraticCurveTo(x + w * 0.5, 520, x + w * 0.8, 640);
        g.lineTo(x - w * 0.8, 640);
        g.quadraticCurveTo(x - w * 0.5, 520, x - w * 0.42, -10);
        g.fill();
      };
      blurred(g, 8, () => {
        for (let i = 0; i < 16; i++) trunk(r() * PW, 16 + r() * 18, '#a9b48c', '#d7d7a6');
      });
      blurred(g, 4, () => {
        for (let i = 0; i < 11; i++) {
          const x = r() * PW;
          if (Math.abs(x - 640) > 90) trunk(x, 30 + r() * 22, '#75836a', '#c0bc88');
        }
      });
      shafts(g, r, 700, -120, 0.9, 2.3, 13, 1000, 'rgba(255,246,196,.95)', 0.62);
      g.fillStyle = fade(g, 0, 560, 0, 800, [[0, '#7f9150'], [1, '#2e4028']]);
      g.beginPath();
      g.moveTo(0, 590);
      g.quadraticCurveTo(640, 540, 1200, 596);
      g.lineTo(1200, 800);
      g.lineTo(0, 800);
      g.fill();
      g.fillStyle = fade(g, 0, 556, 0, 800, [[0, '#cfc4a0'], [1, '#5c5a58']]);
      g.beginPath();
      g.moveTo(628, 562);
      g.lineTo(664, 562);
      g.bezierCurveTo(700, 620, 800, 690, 960, 800);
      g.lineTo(330, 800);
      g.bezierCurveTo(500, 700, 610, 640, 628, 562);
      g.fill();
      g.strokeStyle = 'rgba(255,240,190,.75)';
      g.setLineDash([20, 16]);
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(646, 570);
      g.bezierCurveTo(652, 640, 650, 700, 640, 800);
      g.stroke();
      g.setLineDash([]);
      for (const [x, w] of [[70, 150], [250, 96], [1010, 120], [1160, 170]]) {
        trunk(x, w, '#3b3a30', '#94835a');
        g.save();
        g.globalAlpha = 0.35;
        for (let i = 0; i < 26; i++) {
          g.strokeStyle = r() > 0.5 ? '#20211c' : '#8a7a58';
          g.lineWidth = 2 + r() * 3;
          const px = x + (r() - 0.5) * w * 0.8;
          g.beginPath();
          g.moveTo(px, -10);
          g.quadraticCurveTo(px + (r() - 0.5) * 12, 300, px + (px - x) * 0.4, 640);
          g.stroke();
        }
        g.restore();
      }
      // Ferns.
      for (let i = 0; i < 90; i++) {
        const x = r() * PW;
        if (x > 420 && x < 860) continue;
        const y = 650 + r() * 160;
        g.strokeStyle = ['#4f6f34', '#7f9a44', '#35502c', '#a8b85a'][i % 4];
        for (let k = 0; k < 7; k++) {
          const a = -Math.PI * (0.12 + (k / 6) * 0.76);
          g.lineWidth = 5;
          g.beginPath();
          g.moveTo(x, y);
          const l = 34 + r() * 40;
          g.quadraticCurveTo(x + Math.cos(a) * l * 0.6, y + Math.sin(a) * l, x + Math.cos(a) * l * 1.3, y + Math.sin(a) * l * 0.7);
          g.stroke();
        }
      }
      // The car, a canoe on its roof.
      shadow(g, 640, 676, 74, 0.5, 6);
      limb(g, 598, 566, 11, 684, 566, 11, '#d8a04a');
      g.fillStyle = '#2d2a2c';
      g.fillRect(592, 646, 20, 32);
      g.fillRect(668, 646, 20, 32);
      g.fillStyle = fade(g, 0, 580, 0, 670, [[0, '#e2604a'], [1, '#97332c']]);
      g.beginPath();
      g.roundRect(590, 582, 100, 80, [20, 20, 9, 9]);
      g.fill();
      g.fillStyle = '#f0e6c0';
      g.beginPath();
      g.roundRect(602, 590, 76, 30, 8);
      g.fill();
      for (const x of [600, 680]) {
        blob(g, x, 640, 7, '#ff9a70');
        glow(g, x, 640, 40, 'rgba(255,100,60,.8)');
      }
      glow(g, 700, 120, 700, 'rgba(255,248,206,.55)');
    },
  },
  crater: {
    size: [1200, 800],
    draw(g, r) {
      sky(g, [[0, '#3f86b8'], [0.4, '#a9d3de'], [1, '#a9d3de']]);
      blurred(g, 9, () => {
        for (const [cx, cy, k] of [[250, 120, 1], [560, 92, 0.7], [860, 130, 1.15]]) {
          for (let i = 0; i < 26; i++) {
            const a = r() * 2 - 1;
            g.fillStyle = 'rgba(255,255,255,.34)';
            g.beginPath();
            g.ellipse(cx + a * 150 * k, cy + 26 * k - (1 - a * a) * r() * 54 * k, (22 + r() * 34) * k, (12 + r() * 16) * k, 0, 0, 7);
            g.fill();
          }
        }
      });
      ridge(g, { y: 330, amp: 90, wide: 220, seed: 71, col: '#8fa3b4', foot: '#b3bdbc', base: 420 });
      ridge(g, { y: 372, amp: 100, wide: 180, seed: 72, col: '#6f7a80', foot: '#a4937c', base: 460 });
      // Old snow lying in the gullies.
      g.lineCap = 'round';
      for (let i = 0; i < 74; i++) {
        const x = r() * PW;
        const y = 316 + r() * 76;
        g.strokeStyle = `rgba(246,248,246,${0.25 + r() * 0.5})`;
        g.lineWidth = 2 + r() * 5;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + (r() - 0.5) * 16, y + 14, x + (r() - 0.3) * 26, y + 18 + r() * 34);
        g.stroke();
      }
      g.fillStyle = fade(g, 0, 440, 0, 800, [[0, '#2f7fc0'], [0.35, '#1457a4'], [1, '#0a2f6e']]);
      g.fillRect(0, 446, PW, 354);
      g.save();
      g.globalAlpha = 0.24;
      g.scale(1, -1);
      g.translate(0, -892);
      ridge(g, { y: 372, amp: 100, wide: 180, seed: 72, col: '#cfd8da', base: 446 });
      g.restore();
      for (let i = 0; i < 120; i++) {
        const y = 450 + r() ** 1.3 * 340;
        g.fillStyle = `rgba(190,226,246,${0.1 + r() * 0.25})`;
        g.fillRect(r() * PW, y, 30 + r() * 120, 1 + (y - 440) / 130);
      }
      // The island.
      g.fillStyle = fade(g, 0, 380, 0, 480, [[0, '#6c7a5a'], [1, '#54503f']]);
      g.beginPath();
      g.moveTo(690, 480);
      g.quadraticCurveTo(760, 440, 806, 388);
      g.quadraticCurveTo(836, 374, 860, 396);
      g.quadraticCurveTo(906, 446, 990, 480);
      g.fill();
      for (let i = 0; i < 26; i++) {
        const x = 716 + r() * 250;
        const top = 480 - Math.max(0, 92 - Math.abs(x - 834) * 0.74);
        fir(g, x, top + 12 + r() * 10, 20 + r() * 18, r() > 0.5 ? '#33503c' : '#45624a', r);
      }
      g.fillStyle = 'rgba(8,34,74,.45)';
      g.beginPath();
      g.ellipse(840, 486, 160, 9, 0, 0, 7);
      g.fill();
      // The edge they are standing on.
      g.fillStyle = fade(g, 0, 640, 0, 800, [[0, '#7c6a50'], [1, '#3e3a34']]);
      g.beginPath();
      g.moveTo(0, 660);
      g.quadraticCurveTo(200, 640, 330, 690);
      g.quadraticCurveTo(480, 748, 700, 742);
      g.quadraticCurveTo(960, 736, 1200, 780);
      g.lineTo(1200, 800);
      g.lineTo(0, 800);
      g.fill();
      for (const [x, y, h] of [[40, 720, 470], [150, 740, 330], [1130, 800, 520], [1040, 810, 330]]) fir(g, x, y, h, '#1f3a33', r);
      const p = (x, h, o) => {
        figure(g, { x: x + 2, y: 733, h, age: 30, back: 1, ...o, sil: '#ffe9bd' });
        figure(g, { x, y: 735, h, age: 30, back: 1, light: 1, ...o });
      };
      p(372, 176, { shirt: '#d8a04a', pants: '#3c4a5c', hair: '#4a2c1c', sleeves: 1, arms: [[-10, 4], [36, 130]] });
      p(440, 128, { age: 9, shirt: '#d8503f', pants: '#4a5a66', hair: '#6a4028', tail: 0.4, arms: [[-30, -20], [20, 6]] });
      p(492, 112, { age: 7, shirt: '#4a9a8e', pants: '#5a4a44', hair: '#3a261c', arms: [[-20, -6], [128, 158]] });
      p(556, 164, { shirt: '#f0e4cc', pants: '#54606c', hair: '#2e1d16', tail: 0.3, sleeves: 1, arms: [[-40, -128], [12, 4]] });
      glow(g, 100, 30, 620, 'rgba(255,250,220,.4)');
    },
  },
  bridge: {
    size: [1200, 800],
    draw(g, r) {
      sky(g, [[0, '#91b7bf'], [0.5, '#f4dcb8'], [1, '#e9d6bc']]);
      glow(g, 900, 250, 560, 'rgba(255,240,200,.95)');
      ridge(g, { y: 380, amp: 190, wide: 420, seed: 81, col: '#9fb4b0', foot: '#e0d6c2', base: 640 });
      ridge(g, { y: 470, amp: 210, wide: 360, seed: 87, col: '#7a9a92', foot: '#d2cdb8', base: 700 });
      blurred(g, 20, () => {
        for (let i = 0; i < 12; i++) {
          g.fillStyle = 'rgba(255,248,232,.55)';
          g.beginPath();
          g.ellipse(r() * PW, 500 + r() * 130, 200 + r() * 160, 24 + r() * 24, 0, 0, 7);
          g.fill();
        }
      });
      // One long arch and its deck.
      const c = '#5f7672';
      const lit = '#e8dcc0';
      const deck = 372;
      for (const [col, dx, dy] of [[lit, 0, -5], [c, 0, 0]]) {
        g.strokeStyle = col;
        g.lineWidth = 30;
        g.beginPath();
        g.moveTo(-20 + dx, deck + dy);
        g.lineTo(1220 + dx, deck + dy);
        g.stroke();
        g.lineWidth = 26;
        g.beginPath();
        g.moveTo(230, 690 + dy);
        g.quadraticCurveTo(600, 70 + dy, 970, 690 + dy);
        g.stroke();
        g.lineWidth = 11;
        for (let x = 60; x <= 1160; x += 50) {
          const k = (x - 230) / 740;
          const y = k > 0 && k < 1 ? 690 - 4 * 310 * k * (1 - k) + dy : 690;
          if (k > 0 && k < 1 && y < deck) continue;
          g.beginPath();
          g.moveTo(x, deck + dy);
          g.lineTo(x, y);
          g.stroke();
        }
      }
      for (const x of [214, 986]) {
        g.fillStyle = c;
        g.fillRect(x - 26, 300, 52, 420);
        g.fillStyle = lit;
        g.fillRect(x - 26, 296, 52, 6);
        g.beginPath();
        g.moveTo(x - 18, 296);
        g.lineTo(x, 250);
        g.lineTo(x + 18, 296);
        g.fill();
      }
      g.strokeStyle = lit;
      g.lineWidth = 3;
      for (let x = 0; x < 1200; x += 16) {
        g.beginPath();
        g.moveTo(x, 356);
        g.lineTo(x, 342);
        g.stroke();
      }
      g.fillRect(0, 338, 1200, 4);
      // The red car, and the river under the mist.
      g.fillStyle = '#d8503f';
      g.beginPath();
      g.roundRect(520, 318, 62, 22, 7);
      g.roundRect(532, 304, 36, 20, 7);
      g.fill();
      limb(g, 522, 298, 5, 580, 298, 5, '#d8a04a');
      g.fillStyle = fade(g, 0, 640, 0, 800, [[0, '#d9d8c8'], [0.4, '#7fa3a6'], [1, '#3e6a74']]);
      g.fillRect(0, 660, PW, 140);
      glints(g, r, 860, 220, 666, 790, 120, '#fff6dc');
      blurred(g, 22, () => {
        g.fillStyle = 'rgba(255,250,238,.75)';
        for (let i = 0; i < 8; i++) {
          g.beginPath();
          g.ellipse(r() * PW, 640 + r() * 40, 220 + r() * 140, 22 + r() * 18, 0, 0, 7);
          g.fill();
        }
      });
      for (const [x, y, h] of [[30, 800, 330], [110, 810, 250], [190, 820, 180], [1170, 800, 350], [1090, 820, 220]]) fir(g, x, y, h, '#2f4d49', r);
    },
  },
  tent: {
    size: [1200, 800],
    draw(g, r) {
      sky(g, [[0, '#0b1a38'], [0.5, '#1f3f66'], [0.74, '#4f7c8c'], [1, '#4f7c8c']]);
      blurred(g, 26, () => {
        g.save();
        g.translate(640, 240);
        g.rotate(-0.62);
        for (let i = 0; i < 60; i++) blob(g, (r() - 0.5) * 1500, (r() + r() - 1) * 90, 22 + r() * 60, ['rgba(180,210,240,.16)', 'rgba(255,214,190,.14)', 'rgba(150,170,230,.14)'][i % 3]);
        g.restore();
      });
      for (let i = 0; i < 620; i++) {
        const x = r() * PW;
        const y = r() * 560;
        blob(g, x, y, 0.6 + r() ** 4 * 2.6, `rgba(255,250,236,${0.25 + r() * 0.75})`);
      }
      ridge(g, { y: 540, amp: 110, wide: 260, seed: 91, col: '#173048', foot: '#2c5266', base: 640 });
      g.fillStyle = '#132334';
      g.fillRect(0, 622, PW, 180);
      for (let i = 0; i < 24; i++) {
        const x = i * 52 + r() * 26;
        if (x > 330 && x < 850) fir(g, x, 634, 70 + r() * 60, '#13283a', r);
        else fir(g, x, 660, 220 + r() * 260, '#0c1a28', r);
      }
      glow(g, 560, 640, 380, 'rgba(255,178,90,.6)');
      g.fillStyle = fade(g, 0, 480, 0, 700, [[0, '#ffcf7e'], [1, '#e0793c']]);
      g.beginPath();
      g.moveTo(410, 700);
      g.quadraticCurveTo(480, 540, 560, 490);
      g.quadraticCurveTo(650, 540, 730, 700);
      g.fill();
      g.strokeStyle = '#8a4424';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(410, 700);
      g.quadraticCurveTo(480, 540, 560, 490);
      g.quadraticCurveTo(650, 540, 730, 700);
      g.moveTo(560, 490);
      g.quadraticCurveTo(540, 600, 500, 700);
      g.stroke();
      // Shadows of two people reading inside.
      blurred(g, 5, () => {
        limb(g, 610, 640, 30, 610, 700, 40, 'rgba(120,50,24,.75)');
        blob(g, 612, 602, 24, 'rgba(120,50,24,.75)');
        limb(g, 676, 664, 22, 676, 700, 30, 'rgba(120,50,24,.7)');
        blob(g, 672, 634, 18, 'rgba(120,50,24,.7)');
      });
      const k = '#0a1420';
      g.fillStyle = k;
      g.beginPath();
      g.moveTo(0, 700);
      g.quadraticCurveTo(600, 676, 1200, 706);
      g.lineTo(1200, 800);
      g.lineTo(0, 800);
      g.fill();
      for (const [x, o] of [[880, { face: -1 }], [960, { face: -1, tail: 0.4 }]]) backlit(g, { x, y: 744, h: x > 900 ? 150 : 180, age: 16, legs: [[-6, -2], [7, 2]], arms: [[-150, -120], [16, 4]], ...o }, k, '#e89a5a', -3, -2);
    },
  },
  mountain: {
    size: [1200, 800],
    draw(g, r) {
      sky(g, [[0, '#4f8fb0'], [0.5, '#f2c9b0'], [1, '#f2c9b0']]);
      const peak = () => {
        g.fillStyle = fade(g, 300, 0, 940, 0, [[0, '#ffe9dc'], [0.46, '#f6c6b4'], [0.5, '#8d93b4'], [1, '#6d7ea4']]);
        g.beginPath();
        g.moveTo(200, 440);
        g.lineTo(410, 290);
        g.lineTo(470, 262);
        g.lineTo(584, 118);
        g.lineTo(616, 104);
        g.lineTo(650, 134);
        g.lineTo(760, 270);
        g.lineTo(830, 300);
        g.lineTo(1040, 440);
        g.fill();
        // Bare rock showing through the snow, running down with the slope.
        const q = rng(5);
        g.lineCap = 'round';
        for (let i = 0; i < 120; i++) {
          const k = q() ** 0.7;
          const side = q() * 2 - 1;
          const x = 616 + side * k * 330;
          const y = 130 + k * 290 + q() * 20;
          if (y < 118 + Math.abs(x - 616) * 0.82) continue;
          const d = (x - 616) / 330;
          const l = 10 + q() * 34;
          g.strokeStyle = x < 610 ? `rgba(150,96,110,${0.16 + q() * 0.3})` : `rgba(62,66,104,${0.2 + q() * 0.4})`;
          g.lineWidth = 2 + q() * 7;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + d * l * 0.9 + (q() - 0.5) * 8, y + l);
          g.stroke();
        }
      };
      peak();
      const woods = () => {
        ridge(g, { y: 430, amp: 60, wide: 200, seed: 97, col: '#5d7f80', foot: '#7f9c92', base: 470 });
        const q = rng(8);
        for (let i = 0; i < 64; i++) fir(g, i * 19 + q() * 10, 470, 44 + q() * 64, ['#2f5650', '#3a665a', '#274a48'][i % 3], q);
      };
      woods();
      g.fillStyle = fade(g, 0, 468, 0, 800, [[0, '#e8c4b4'], [0.5, '#7ba0b0'], [1, '#2a5668']]);
      g.fillRect(0, 468, PW, 340);
      g.save();
      g.globalAlpha = 0.62;
      g.beginPath();
      g.rect(0, 468, PW, 340);
      g.clip();
      g.filter = `blur(${2.4 * SHARP}px)`;
      g.translate(0, 938);
      g.scale(1, -1);
      peak();
      woods();
      g.restore();
      for (let i = 0; i < 60; i++) {
        const y = 474 + r() ** 1.2 * 320;
        g.fillStyle = `rgba(255,240,226,${0.12 + r() * 0.3})`;
        g.fillRect(r() * PW, y, 60 + r() * 200, 1 + (y - 470) / 140);
      }
      // The canoe.
      const k = '#23323c';
      blurred(g, 4, () => {
        g.fillStyle = 'rgba(20,44,56,.5)';
        g.beginPath();
        g.ellipse(430, 676, 150, 12, 0, 0, 7);
        g.fill();
      });
      for (const [x, s, tail] of [[372, 1, 0], [486, 0.86, 1]]) {
        limb(g, x, 596, 15 * s, x - 2, 650, 19 * s, tail ? '#d8503f' : '#d8a04a');
        blob(g, x + 4, 566, 14 * s, '#e2ad86');
        g.fillStyle = k;
        g.beginPath();
        g.arc(x + 2, 562, 16 * s, Math.PI * 0.75, Math.PI * 2.05);
        g.fill();
        if (tail) limb(g, x - 10, 566, 8, x - 16, 600, 5, k);
        limb(g, x + 6, 604, 6 * s, x + 30, 630, 5 * s, '#e2ad86');
        limb(g, x + 28, 560, 3, x + 40, 690, 5, '#8a5a34');
      }
      g.fillStyle = fade(g, 0, 636, 0, 680, [[0, '#d2603e'], [1, '#8a3426']]);
      g.beginPath();
      g.moveTo(280, 626);
      g.quadraticCurveTo(300, 642, 430, 644);
      g.quadraticCurveTo(566, 642, 584, 624);
      g.quadraticCurveTo(576, 676, 530, 680);
      g.lineTo(334, 680);
      g.quadraticCurveTo(288, 676, 280, 626);
      g.fill();
      glow(g, 250, 120, 560, 'rgba(255,230,206,.4)');
    },
  },
};
/** The movie: waves coming in, and a kite over the beach. s: seconds into it. */
let beachOf = null;
function kite(g, W, H, s) {
  g.save();
  g.scale(W / 1200, H / 800);
  if (!beachOf) {
    [PW, PH] = [1200, 800];
    SHARP = 1;
    beachOf = canvas(1200, 800, (q) => {
      const r = rng(6);
      sky(q, [[0, '#3f8fb4'], [0.48, '#c8e2de'], [1, '#c8e2de']]);
      blurred(q, 12, () => {
        for (let i = 0; i < 22; i++) {
          q.fillStyle = 'rgba(255,255,255,.55)';
          q.beginPath();
          q.ellipse(r() * 1200, 90 + r() * 240, 60 + r() * 130, 14 + r() * 24, 0, 0, 7);
          q.fill();
        }
      });
      ridge(q, { y: 384, amp: 120, wide: 380, seed: 44, col: '#7fa0a0', foot: '#b9cbc2', base: 400 });
      q.fillStyle = fade(q, 0, 396, 0, 560, [[0, '#3f8a9c'], [1, '#6fb3b4']]);
      q.fillRect(0, 396, 1200, 200);
      q.fillStyle = fade(q, 0, 520, 0, 800, [[0, '#c9b48c'], [0.3, '#ecd7a8'], [1, '#d9b980']]);
      q.fillRect(0, 548, 1200, 260);
      for (let i = 0; i < 1600; i++) {
        const y = 590 + r() * 210;
        q.fillStyle = r() > 0.5 ? 'rgba(150,116,70,.22)' : 'rgba(255,246,220,.4)';
        q.fillRect(r() * 1200, y, 2 + (y - 560) / 60, 1.4);
      }
    });
  }
  g.drawImage(beachOf, 0, 0);
  // Three waves, each rolling in and sliding back out.
  for (let k = 0; k < 4; k++) {
    const p = ((s * 0.17 + k * 0.25) % 1 + 1) % 1;
    const y = mix(410, 556, p ** 1.5);
    const h = mix(2, 17, p) * (1 - smooth(0.86, 1, p));
    const a = smooth(0, 0.16, p) * (1 - smooth(0.9, 1, p));
    g.fillStyle = `rgba(34,104,124,${0.4 * a})`;
    g.beginPath();
    g.moveTo(0, y + 4);
    for (let x = 0; x <= 1200; x += 30) g.lineTo(x, y - h * (0.6 + 0.4 * Math.sin(x / 130 + k * 2 + s * 0.4)) + Math.sin(x / 210 + k) * 6);
    g.lineTo(1200, y + 10);
    g.lineTo(0, y + 10);
    g.fill();
    g.strokeStyle = `rgba(255,255,255,${0.9 * a})`;
    g.lineWidth = mix(1.5, 9, p);
    g.beginPath();
    for (let x = 0; x <= 1200; x += 30) g.lineTo(x, y + 4 + Math.sin(x / 210 + k) * 6 + Math.sin(x / 47 + k * 3 + s) * 2.4 * p);
    g.stroke();
  }
  const edge = (x) => 566 + Math.sin(x / 260 + 1) * 10 + 15 * Math.sin(s * 1.07) + 4 * Math.sin(x / 60 + s * 0.7);
  g.fillStyle = 'rgba(214,240,236,.72)';
  g.beginPath();
  g.moveTo(0, 540);
  for (let x = 0; x <= 1200; x += 20) g.lineTo(x, edge(x));
  g.lineTo(1200, 540);
  g.fill();
  g.strokeStyle = '#fff';
  g.lineWidth = 6;
  g.lineCap = 'round';
  g.beginPath();
  for (let x = 0; x <= 1200; x += 20) g.lineTo(x, edge(x));
  g.stroke();
  // Two of them running with it, and the kite.
  const run = s * 7.2;
  const x = 330 + s * 34;
  const kid = (o, ph, X, Y, h) => {
    const a = Math.sin(run + ph);
    const bob = Math.abs(Math.cos(run + ph)) * 7;
    g.fillStyle = 'rgba(80,60,50,.28)';
    g.beginPath();
    g.ellipse(X - 20, Y + 4, h * 0.26, 6, 0, 0, 7);
    g.fill();
    return figure(g, { x: X, y: Y, up: bob, h, lean: 9, face: 1, shorts: 1, legs: [[-38 * a, -38 * a - 26 - 22 * a], [38 * a, 38 * a - 26 + 22 * a]], light: 1, ...o });
  };
  const f = kid({ age: 9, shirt: '#d8503f', pants: '#3c5a6c', socks: '#e2ad86', shoe: '#e2ad86', hair: '#6a4028', tail: 0.8, arms: [[-40, -70], [128, 150]] }, 0, x, 712, 226);
  kid({ age: 6, shirt: '#e8b44a', pants: '#4a7a6e', socks: '#e2ad86', shoe: '#e2ad86', hair: '#3a261c', arms: [[-130, -150], [120, 140]] }, 1.7, x - 150, 690, 172);
  const kx = 800 + s * 14 + Math.sin(s * 0.9) * 40;
  const ky = 170 + Math.sin(s * 1.3 + 1) * 26;
  const hand = f.hands[1];
  g.strokeStyle = 'rgba(255,255,255,.85)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(hand.x, hand.y);
  g.quadraticCurveTo((hand.x + kx) / 2 + 60, (hand.y + ky) / 2 + 90, kx, ky);
  g.stroke();
  g.strokeStyle = '#e8b44a';
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(kx - 24, ky + 74);
  for (let i = 1; i <= 16; i++) g.lineTo(kx - 24 - i * 13, ky + 74 + i * 9 + Math.sin(i * 0.8 - s * 6) * (4 + i * 1.4));
  g.stroke();
  g.save();
  g.translate(kx, ky);
  g.rotate(0.35 + Math.sin(s * 1.9) * 0.14);
  for (const [c, p] of [['#e2604a', [[0, -88], [58, 0], [0, 0]]], ['#f3c452', [[0, -88], [-58, 0], [0, 0]]], ['#2f8a96', [[58, 0], [0, 86], [0, 0]]], ['#f4ead6', [[-58, 0], [0, 86], [0, 0]]]]) {
    g.fillStyle = c;
    g.beginPath();
    for (const q of p) g.lineTo(...q);
    g.fill();
  }
  g.restore();
  const v = g.createRadialGradient(600, 400, 340, 600, 400, 780);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(10,30,44,.36)');
  g.fillStyle = v;
  g.fillRect(0, 0, 1200, 800);
  g.restore();
}
