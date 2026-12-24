/**
 * An opening: the map lies folded, its cover up, and opens. The cover lifts off, the lower flap drops,
 * and the rest is pulled out sideways, panel by panel, until all of it lies flat.
 */
import { clamp, rng, smoothstep } from '@recherish/engine';
import { box, show, style } from './draw.ts';
import { eyeOver, type Fold, foldOf, pinned, spread, weave } from './map.ts';
import { bumps, canvas } from './mapPaint.ts';
import type { OpeningBuild, Stage } from './stage.ts';
import { clear } from './textures.ts';

/** Off and on again softly: nought at both ends. */
const eased = (k: number) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);

/**
 * How far the map is open, 0..1: its cover lifted, its lower flap dropped, the rest pulled out. It begins
 * when the camera `leaves` the folded map, and takes `long`: until the camera sees all of it.
 */
export function openAt(t: number, leaves: number, long: number) {
  // Three moves, each begun before the last is over.
  const between = (a: number, b: number) => eased(clamp((t - a) / (b - a), 0, 1));
  return {
    lifted: between(leaves - 0.9, leaves + long * 0.05),
    dropped: between(leaves - 0.2, leaves + long * 0.26),
    pulled: between(leaves + long * 0.18, leaves + long * 0.86),
  };
}

/**
 * Whether the inside of a leaf is seen, or its back. The eye is `up` over its hinge and `aside` of it, to
 * where the inside leans once it is turned. Worked out here, as the way most of the TV video is drawn takes
 * no notice of `backface-visibility`, and laid the outside of the cover over the open map.
 */
export function insideSeen(deg: number, aside: number, up: number): boolean {
  const rad = (deg * Math.PI) / 180;
  return aside * Math.sin(rad) + up * Math.cos(rad) > 0;
}

export const unfolds: OpeningBuild = (stage) => {
  const fold = foldOf(stage.plan);
  if (!fold?.sheet.folded) return { draw: () => undefined };
  const { sheet, k, panel, cols } = fold;
  const middle = Math.floor(sheet.rows / 2);
  const leaves = stage.leaving('k-open');
  const long = stage.arrival('k-spread') - leaves;

  // What is seen of the two flaps while they are closed: they lie over the car, which waits inside.
  const flaps = pinned(stage.over, sheet, k);
  const eye = eyeOver(sheet, k);
  const flap = (row: number, face: HTMLElement) => {
    const e = box('show-flap', flaps, {
      left: `${sheet.cover * panel.w}px`,
      top: `${row * panel.h}px`,
      width: `${panel.w}px`,
      height: `${panel.h}px`,
      'transform-origin': row < middle ? '50% 100%' : '50% 0',
    });
    face.classList.add('show-under');
    e.append(face);
    const tone = box('show-tone show-under', e);
    const inside = first.panels[row] as HTMLElement;
    inside.style.transformOrigin = row < middle ? '50% 100%' : '50% 0';
    const aside = Math.max(row, middle) * panel.h - eye.y;
    return {
      tone,
      turn(deg: number, up: number, how: string, flat: boolean) {
        style(e, 'transform', how);
        style(inside, 'transform', flat ? 'none' : how);
        const seen = insideSeen(deg, aside, eye.z - up);
        show(inside, seen);
        show(face, !seen);
        show(tone, !seen);
      },
    };
  };
  const first = cols[sheet.cover] as Fold['cols'][number];
  const text = flap(middle + 1, legend(panel, stage.seed));
  const cover = flap(middle - 1, front(stage, fold));

  // The blanket up close, for as long as the picture is close to it.
  const around = sheet.h * 0.66;
  const near = weave(stage.seed);
  const cloth = box('show-big show-weave', stage.under, {
    left: `${sheet.x + (sheet.cover + 0.5) * panel.w * k - around}px`,
    top: `${sheet.y + sheet.h / 2 - around * 0.6}px`,
    width: `${(around * 2) / 3}px`,
    height: `${(around * 1.2) / 3}px`,
    transform: 'scale(3)',
    background: `url(${near.toDataURL()}) 0 0/${near.width / 2}px`,
  });
  // Under the map, over the blanket.
  fold.shadow.before(cloth);

  return {
    draw({ t }) {
      const { lifted, dropped, pulled } = openAt(t, leaves, long);
      const open = pulled >= 1;
      const turnUp = -179.6 * (1 - lifted);
      const turnDown = 179.2 * (1 - dropped);
      const up = (1 - lifted) * panel.h * 0.02;
      show(flaps, dropped < 1 || lifted < 1);
      const lift = `translateZ(${up.toFixed(1)}px) rotateX(${turnUp.toFixed(2)}deg)`;
      cover.turn(turnUp, up, lift, lifted >= 1);
      text.turn(turnDown, 0, `rotateX(${turnDown.toFixed(2)}deg)`, dropped >= 1);
      // Turned from the light, a flap goes darker.
      const shade = (deg: number) => (Math.sin((Math.abs(deg) * Math.PI) / 180) * 0.34).toFixed(3);
      style(cover.tone, 'opacity', shade(turnUp));
      style(text.tone, 'opacity', shade(turnDown));

      // The others stand on edge, between the first and wherever the last has been pulled to.
      const a = (1 - pulled) * 90;
      const rad = (a * Math.PI) / 180;
      const [wide, deep] = [panel.w * Math.cos(rad), panel.w * Math.sin(rad)];
      cols.forEach((c, i) => {
        const away = Math.abs(i - sheet.cover);
        if (!away) return;
        const falls = away % 2 === 1;
        const right = i > sheet.cover;
        show(c.e, a < 89.5);
        const x = sheet.cover * panel.w + (right ? panel.w + (away - 1) * wide : -away * wide);
        const [z, turned] = falls === right ? [0, a] : [-deep, -a];
        style(
          c.e,
          'transform',
          open
            ? `translate(${(i * panel.w).toFixed(2)}px,0)`
            : `translate3d(${x.toFixed(1)}px,0,${z.toFixed(1)}px) rotateY(${turned.toFixed(2)}deg)`,
        );
        const seen = open || insideSeen(turned, eye.x - x, eye.z - z);
        for (const p of c.panels) show(p, seen);
        style(c.tone, 'opacity', (Math.sin(rad) * (falls ? 0.62 : 0.2)).toFixed(3));
      });
      const row = sheet.h / sheet.rows;
      const x0 = sheet.cover * (panel.w - wide) * k;
      spread(
        fold,
        x0,
        sheet.w - (sheet.cols - 1 - sheet.cover) * (panel.w - wide) * k,
        row * middle * (1 - lifted),
        sheet.h - row * (sheet.rows - middle - 1) * (1 - dropped),
      );
      const close = 1 - smoothstep(leaves, leaves + long * 0.6, t);
      show(cloth, close > 0);
      style(cloth, 'opacity', close.toFixed(3));
    },
  };
};

/** The outside of the folded map: hills, one road over them, and the first words of the story. */
function front(stage: Stage, { sheet, panel }: Fold): HTMLElement {
  const act = stage.plan.acts[0];
  const fav = act && stage.fav(act);
  const inks = fav?.colors ?? [];
  const ink = (i: number) => inks[Math.min(i, inks.length - 1)] ?? '#24505c';
  const [sky, first, second, third, last] = [ink(0), ink(1), ink(2), ink(3), ink(4)];
  const W = 1500;
  const H = (W * panel.h) / panel.w;
  const q = 1150 / W;
  const face = box('show-cover', stage.over, { '--ink': last });
  face.append(
    canvas(W * q, H * q, (g) => {
      g.scale(q, q);
      const r = rng(stage.seed, 'map:cover');
      g.fillStyle = '#f0e2bd';
      g.fillRect(0, 0, W, H);
      g.save();
      g.beginPath();
      g.rect(90, 90, W - 180, H - 180);
      g.clip();
      g.fillStyle = sky;
      g.fillRect(0, 0, W, H);
      const sun = g.createRadialGradient(1010, H * 0.525, 200, 1010, H * 0.525, 900);
      sun.addColorStop(0, 'rgba(255,246,214,.5)');
      sun.addColorStop(1, 'rgba(255,246,214,0)');
      g.fillStyle = sun;
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#fff0c4';
      g.beginPath();
      g.arc(1010, H * 0.525, 270, 0, 7);
      g.fill();
      const hill = (y: number, high: number, color: string) => {
        const n = bumps(r);
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(0, H);
        for (let x = 0; x <= W; x += 12) g.lineTo(x, y - n(x / 330, 3) * high);
        g.lineTo(W, H);
        g.fill();
      };
      hill(H * 0.69, 420, first);
      hill(H * 0.747, 330, second);
      hill(H * 0.818, 300, third);
      hill(H * 0.893, 230, last);
      road(g, H, 22, '#7e2a22');
      road(g, H, 0, '#d6432f');
      g.restore();
      rubbed(g, W, H, r);
    }),
  );
  const words = box('show-cover-words', face);
  const longest = Math.max(...sheet.words.map((w) => w.length), 1);
  // As large as the cover has room for, over the sun.
  const size = Math.min(206, 1180 / (longest * 0.6), 640 / sheet.words.length);
  style(words, 'font-size', `${((size * panel.w) / W).toFixed(2)}px`);
  for (const line of sheet.words) {
    const b = document.createElement('b');
    b.dir = 'auto';
    b.textContent = line;
    words.append(b);
  }
  if (sheet.when) {
    const em = document.createElement('em');
    em.textContent = sheet.when;
    style(em, 'font-size', `${((84 * panel.w) / W).toFixed(2)}px`);
    words.append(em);
  }
  return face;
}

/** One road, all the way up and over. */
function road(g: CanvasRenderingContext2D, H: number, edge: number, color: string) {
  const right: [number, number][] = [];
  g.fillStyle = color;
  g.beginPath();
  for (let k = 0; k <= 80; k++) {
    const t = k / 80;
    const x = 760 + Math.sin(t * 9.4) * 470 * (1 - t) ** 1.25 + t * 190;
    const y = H * (1.022 + (0.619 - 1.022) * t ** 0.72);
    const wide = 150 + (7 - 150) * t ** 0.62 + edge * (1 - t);
    g.lineTo(x - wide, y);
    right.push([x + wide, y]);
  }
  for (const [x, y] of right.reverse()) g.lineTo(x, y);
  g.fill();
}

/** A cover that has been in and out of the glove box: pale along its edges, and at its corners. */
function rubbed(g: CanvasRenderingContext2D, W: number, H: number, r: ReturnType<typeof rng>) {
  for (let i = 0; i < 520; i++) {
    const side = Math.floor(r.next() * 4);
    const t = r.next();
    const d = r.next() ** 2 * 26;
    g.fillStyle = clear('#faf4e2', 0.35 + r.next() * 0.5);
    const flat = side < 2;
    const x = flat ? t * W : side === 2 ? d : W - d;
    const y = flat ? (side ? d : H - d) : t * H;
    const [long, thin] = [10 + r.next() * 40, 4 + r.next() * 9];
    g.fillRect(x - 8, y - 5, flat ? long : thin, flat ? thin : long);
  }
  const s = g.createLinearGradient(0, 0, W, 0);
  s.addColorStop(0, 'rgba(255,255,240,.2)');
  s.addColorStop(0.5, 'rgba(255,255,240,0)');
  s.addColorStop(1, 'rgba(50,30,20,.16)');
  g.fillStyle = s;
  g.fillRect(0, 0, W, H);
}

/** The back of the lower flap: what the signs mean, too small to read. */
function legend(panel: Fold['panel'], seed: number): HTMLElement {
  const W = 600;
  const H = (W * panel.h) / panel.w;
  const r = rng(seed, 'map:legend');
  return canvas(W, H, (g) => {
    g.fillStyle = '#e9ddbd';
    g.fillRect(0, 0, W, H);
    g.lineWidth = 3;
    g.lineCap = 'round';
    const signs = ['#d6432f', '#8c6a44', '#4f8088', '#7c5a40', '#6f8f5a'];
    for (let y = 84, n = 0; y < H - 70; y += 26, n++) {
      const heading = n % 9 === 0;
      if (n % 9 === 8) continue;
      g.strokeStyle = heading ? 'rgba(47,58,61,.6)' : 'rgba(60,110,116,.42)';
      g.lineWidth = heading ? 7 : 3;
      if (!heading) {
        g.fillStyle = signs[Math.floor(r.next() * signs.length)] as string;
        g.globalAlpha = 0.65;
        g.beginPath();
        g.arc(70, y, 6, 0, 7);
        g.fill();
        g.globalAlpha = 1;
      }
      const from = heading ? 62 : 98;
      g.beginPath();
      g.moveTo(from, y);
      g.lineTo(from + (W - 160) * (heading ? 0.36 : r.range(0.5, 1)), y);
      g.stroke();
    }
    const s = g.createLinearGradient(0, 0, W, 0);
    s.addColorStop(0, 'rgba(255,255,240,.16)');
    s.addColorStop(1, 'rgba(50,30,20,.12)');
    g.fillStyle = s;
    g.fillRect(0, 0, W, H);
  });
}
