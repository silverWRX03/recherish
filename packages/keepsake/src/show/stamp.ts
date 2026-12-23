/**
 * Dates, stamped by hand: beside each part's name, and one big one at the end. The ink never takes
 * evenly on paper. Words are real letters, so they are right as soon as their face is there.
 */
import { clamp, rng } from '@recherish/engine';
import type { StampPlan } from '@recherish/themes';
import { big, show, style, svg } from './draw.ts';
import { canvas } from './mapPaint.ts';
import type { Drawn, SceneBuild, Stage, TurnBuild } from './stage.ts';

const INK = '#27354e';
const FACE = '"Plus Jakarta Sans Variable", sans-serif';
/** Seconds from up in the air to pressed on the paper. */
const DOWN = 0.13;
/** How far its waves reach to the left of the middle, and the ring to the right, in rings. */
const LEFT = 2.42;
const ROUND = 1.14;

/** Worn ink is painted once, for all the stamps of a story. */
const worn = new WeakMap<Stage, string>();
function inkOf(stage: Stage): string {
  const had = worn.get(stage);
  if (had) return had;
  const made = speckle(stage.seed);
  worn.set(stage, made);
  return made;
}

/** A part's date, a moment after the camera has got there. */
export const partStamp: TurnBuild = (stage, { chapter }) => {
  const id = `k-${stage.keepsake.project.chapters[chapter]?.id}`;
  const plan = stage.plan.stamps?.find((s) => s.stop === id && !s.last);
  return plan ? press(stage, plan, 0.35) : { draw: () => undefined };
};

/** The one big stamp, once all of the map is seen. */
export const lastStamp: SceneBuild = (stage) => {
  const plan = stage.plan.stamps?.find((s) => s.last);
  return plan ? press(stage, plan, 0.9) : { draw: () => undefined };
};

function press(stage: Stage, plan: StampPlan, after: number): Drawn {
  const { r } = plan;
  const left = plan.last ? ROUND : LEFT;
  const at = {
    x: plan.x - left * r,
    y: plan.y - ROUND * r,
    w: (left + ROUND) * r,
    h: 2 * ROUND * r,
  };
  // The big one is only ever seen from far away.
  const k = plan.last ? 3 : 1;
  const e = big(stage.under, 'show-stamp', at, k, {
    'transform-origin': `${((left * r) / k).toFixed(1)}px ${((ROUND * r) / k).toFixed(1)}px`,
    'mask-image': `url(${inkOf(stage)})`,
    'mask-size': `${((r * 3.1) / k).toFixed(0)}px`,
    'mask-position': `${Math.round(rng(stage.seed, `stamp:${plan.id}`).range(0, r * 3))}px 0`,
  });
  const s = svg(
    'svg',
    {
      width: '100%',
      height: '100%',
      viewBox: `${-left} ${-ROUND} ${left + ROUND} ${2 * ROUND}`,
    },
    e,
  );
  paint(s, plan);
  // It is built small, and grows about its own middle.
  const grown = (1 - 1 / k) * r;
  const move = `translate(${(left * grown).toFixed(1)}px,${(ROUND * grown).toFixed(1)}px)`;
  const falls = stage.arrival(plan.stop) + after;
  return {
    draw({ t }) {
      const down = clamp((t - falls) / DOWN, 0, 1);
      show(e, down > 0);
      style(e, 'opacity', (down * 0.84).toFixed(3));
      const size = k * (1 + 0.55 * (1 - down) ** 2);
      style(e, 'transform', `${move} rotate(${plan.deg.toFixed(2)}deg) scale(${size.toFixed(4)})`);
    },
  };
}

/** One stamp, about its middle: its ring is 1 across to the middle. */
function paint(s: SVGSVGElement, plan: StampPlan): void {
  const g = svg('g', { fill: 'none', stroke: INK, 'stroke-width': 0.034 }, s);
  svg('circle', { r: 1 }, g);
  svg('circle', { r: 0.6 }, g);
  const id = `stamp-${plan.id.replace(/[^\w-]/g, '_')}`;
  const words = svg(
    'g',
    { fill: INK, 'font-family': FACE, 'font-weight': 800, 'text-anchor': 'middle' },
    s,
  );

  // Round the ring: over the top, and the right way up along the foot.
  const defs = svg('defs', {}, s);
  const around = (text: string, top: boolean) => {
    const size = Math.min(0.19, 2 / (text.length * 0.86));
    const rad = top ? 0.8 - size * 0.36 : 0.8 + size * 0.36;
    const name = `${id}-${top ? 'top' : 'foot'}`;
    svg('path', { id: name, d: `M${-rad},0 A${rad},${rad} 0 0 ${top ? 1 : 0} ${rad},0` }, defs);
    const line = svg('text', { 'font-size': size, 'letter-spacing': size * 0.2 }, words);
    const along = svg('textPath', { href: `#${name}`, startOffset: '50%' }, line);
    along.textContent = text;
    return (text.length * size * 0.86) / rad;
  };
  const top = plan.top ? around(plan.top, true) : 0;
  const foot = plan.foot ? around(plan.foot, false) : 0;
  // Small marks where nothing is written.
  const marks = 28;
  for (let i = 0; i < marks; i++) {
    const a = ((i + 0.5) / marks) * Math.PI * 2;
    // From straight up, and from straight down.
    const up = Math.abs(((a + Math.PI) % (Math.PI * 2)) - Math.PI);
    if ((top && up < top / 2 + 0.24) || (foot && Math.PI - up < foot / 2 + 0.24)) continue;
    svg(
      'circle',
      { r: 0.024, cx: Math.sin(a) * 0.8, cy: -Math.cos(a) * 0.8, fill: INK, stroke: 'none' },
      g,
    );
  }

  const say = (text: string, size: number, y: number) => {
    svg(
      'text',
      { 'font-size': size, y, 'letter-spacing': size > 0.3 ? -size * 0.02 : size * 0.06 },
      words,
    ).textContent = text;
  };
  // As large as the inner ring has room for.
  const main = Math.min(0.58, 1.0 / (plan.main.length * 0.62));
  if (plan.over) {
    say(plan.over, 0.2, -0.22);
    say(plan.main, main, main * 0.36 + 0.1);
  } else if (plan.under) {
    say(plan.main, main, main * 0.36 - 0.09);
    say(plan.under, Math.min(0.2, 0.86 / (plan.under.length * 0.72)), 0.37);
  } else say(plan.main, main, main * 0.36);

  if (plan.last) return;
  // The waves that cancel a stamp.
  for (let k = -2; k <= 2; k++) {
    const y = k * 0.27;
    let d = '';
    for (let x = 0; x <= 1.26; x += 0.045) {
      d += `${d ? 'L' : 'M'}${(-1.1 - x).toFixed(3)},${(y + Math.sin(x / 0.12) * 0.05).toFixed(3)}`;
    }
    svg('path', { d, 'stroke-linecap': 'round' }, g);
  }
}

/** Where the ink didn't take. White is ink; it repeats, so that no two stamps are worn alike. */
function speckle(seed: number): string {
  const r = rng(seed, 'stamp:ink');
  const n = 480;
  return canvas(n, n, (g) => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, n, n);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 950; i++) {
      g.globalAlpha = r.next() * 0.6;
      const [x, y] = [r.next() * n, r.next() * n];
      const [w, h, turn] = [0.7 + r.next() ** 5 * 13, 0.7 + r.next() ** 4 * 5, r.next() * 3];
      for (const dx of [-n, 0, n]) {
        for (const dy of [-n, 0, n]) {
          if (Math.abs(x + dx - n / 2) > n / 2 + 14 || Math.abs(y + dy - n / 2) > n / 2 + 14)
            continue;
          g.beginPath();
          g.ellipse(x + dx, y + dy, w, h, turn, 0, 7);
          g.fill();
        }
      }
    }
  }).toDataURL();
}
