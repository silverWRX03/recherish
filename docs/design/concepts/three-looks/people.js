// Scenes from the first sample (one-line), drawn again here.
const SCENES = {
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
});
