/** Words lettered on the ground: the opening, each part's title and what goes with the name. */
import { clamp, smoothstep } from '@recherish/engine';
import type { ActPlan, Favorite, TitlePlan } from '@recherish/themes';
import { box, inkOn, overshoot, show, style } from './draw.ts';
import { shaded } from './evening.ts';
import { inCapitals, lettersOf } from './letters.ts';
import type { Drawn, OpeningBuild, Stage } from './stage.ts';

/** How wide a title's letters run, as a share of their height. */
export const WIDE = {
  block: 0.71,
  serif: 0.53,
  hand: 0.43,
  round: 0.64,
  fine: 0.46,
} as const;

/**
 * Letters set wide apart have this much more between them, and stand on a circle: this big at least, in
 * ems, and for long words so many times as large as they are wide, so that no end hangs too low.
 */
const APART = 0.17;
const BEND = 14;
const FLAT = 2.2;

type Enters = Favorite['titles']['enters'];

interface Title {
  e: HTMLElement;
  /** Its colors by day, and the one color of all words at dusk. */
  inks: { ink: string; accent: string; dusk: string } | null;
  lines: HTMLElement[];
  letters: HTMLElement[];
  /** Where each letter stands when it has come, for a line on a bend. */
  stands: string[];
  sub: HTMLElement | null;
  at: number;
  goes: number;
  enters: Enters;
}

export function buildTitles(stage: Stage): Drawn {
  const all = stage.plan.titles.map((t) => buildTitle(stage, t));
  const beat = stage.keepsake.theme.motion.beat ?? 0.3;
  return {
    draw({ t, reveal }) {
      for (const q of all) {
        drawTitle(q, t, beat);
        if (!q.inks) continue;
        // In a few steps: every one of them is lettered anew.
        const share = `${Math.round(reveal * 12) * (100 / 12)}%`;
        for (const [name, day] of [
          ['--ink', q.inks.ink],
          ['--accent', q.inks.accent],
        ] as const) {
          style(
            q.e,
            name,
            reveal > 0 ? `color-mix(in srgb, ${q.inks.dusk} ${share}, ${day})` : day,
          );
        }
      }
    },
  };
}

function buildTitle(stage: Stage, title: TitlePlan): Title {
  const { titles, ground } = stage.fav(stage.plan.acts[title.act] as ActPlan);
  // Set apart and bent is for what is lettered beside a part; the other words are read as they are.
  const enters = titles.enters === 'spaced' && title.kind !== 'part' ? 'letters' : titles.enters;
  const spaced = enters === 'spaced';
  const set = spaced
    ? ' show-title--spaced'
    : titles.enters === 'spaced'
      ? ' show-title--upright'
      : '';
  const e = box(
    `show-title show-title--${titles.face} show-title--${title.kind}${set}`,
    stage.under,
    {
      left: `${title.x}px`,
      top: `${title.y}px`,
      'font-size': `${title.size}px`,
      '--ink': titles.color,
      '--accent': titles.accent,
      '--on-accent': inkOn(titles.accent),
      '--shade': titles.shadow,
    },
  );
  e.style.transform = `translate(-50%,-50%) rotate(${title.rotationDeg}deg) translateZ(0)`;
  const lines: HTMLElement[] = [];
  const letters: HTMLElement[] = [];
  const stands: string[] = [];
  const longest = Math.max(...title.lines.map((l) => lettersOf(l).length));
  const bend = Math.max(BEND, longest * (WIDE[titles.face] + APART) * FLAT);
  for (const line of title.lines) {
    const b = document.createElement('b');
    // Hebrew and Arabic run from the right.
    b.dir = 'auto';
    const words = (titles.face === 'block' ? inCapitals(line) : line).split(' ');
    const across = lettersOf(line).length;
    let at = 0;
    for (const word of words) {
      if (b.childNodes.length) {
        b.append(' ');
        at++;
      }
      const w = document.createElement('span');
      for (const ch of lettersOf(word)) {
        const i = document.createElement('i');
        i.textContent = ch;
        w.append(i);
        letters.push(i);
        if (spaced) {
          const x = (at - (across - 1) / 2) * (WIDE[titles.face] + APART);
          const turn = x / bend;
          const drop = bend * (1 - Math.cos(turn));
          stands.push(`translateY(${drop.toFixed(4)}em) rotate(${turn.toFixed(4)}rad)`);
        }
        at++;
      }
      b.append(w);
    }
    e.append(b);
    lines.push(b);
  }
  let sub: HTMLElement | null = null;
  if (title.sub) {
    sub = document.createElement('em');
    sub.textContent = title.sub;
    e.append(sub);
  }
  const at =
    title.kind === 'opening'
      ? -9
      : title.kind === 'part'
        ? stage.arrival(title.stop) - 0.8
        : stage.revealAt - 1.3;
  const goes = title.kind === 'opening' ? stage.leaving(title.stop) : Number.POSITIVE_INFINITY;
  const words = ground.dusk?.words ?? shaded(stage, title.act)?.words;
  const inks = words ? { ink: titles.color, accent: titles.accent, dusk: words } : null;
  return { e, inks, lines, letters, stands, sub, at, goes, enters };
}

/** Their age in the first picture, in the letters of the titles: a stand-in for figures that are drawn. */
export const plainNumber: OpeningBuild = (stage, { until }) => {
  const { number } = stage.plan.opening;
  if (!number) return { draw() {} };
  const { titles } = stage.fav(stage.plan.acts[0] as ActPlan);
  const e = box(`show-title show-title--${titles.face} show-title--opening`, stage.under, {
    left: `${number.x}px`,
    top: `${number.y}px`,
    'font-size': `${number.height * 1.25}px`,
    '--ink': titles.accent,
    '--accent': titles.accent,
    '--shade': titles.shadow,
  });
  e.style.transform = `translate(-50%,-50%) rotate(${number.rotationDeg}deg) translateZ(0)`;
  const b = document.createElement('b');
  b.textContent = number.text;
  e.append(b);
  return {
    draw({ t }) {
      show(e, t < until + 1.4);
      style(e, 'opacity', (1 - smoothstep(until, until + 1.3, t)).toFixed(3));
    },
  };
};

function drawTitle(q: Title, t: number, beat: number) {
  const on = t > q.at && t < q.goes + 1.4;
  show(q.e, on);
  if (!on) return;
  style(q.e, 'opacity', (1 - smoothstep(q.goes, q.goes + 1.3, t)).toFixed(3));
  const rise = (k: number) => `translateY(${((1 - overshoot(k)) * 0.35).toFixed(4)}em)`;
  let whole = 0.9;
  if (q.enters === 'lines') {
    // One line after another, on the beat.
    q.lines.forEach((e, n) => {
      const k = clamp((t - q.at - n * beat) / 0.4, 0, 1);
      style(e, 'opacity', Math.min(1, k * 3).toFixed(3));
      style(
        e,
        'transform',
        k >= 1 ? 'none' : `${rise(k)} scale(${(1.25 - overshoot(k) * 0.25).toFixed(4)})`,
      );
    });
    whole = q.lines.length * beat;
  } else if (q.enters === 'slowly') {
    q.lines.forEach((e, n) => {
      const k = smoothstep(0, 1, (t - q.at - n * 0.35) / 1.8);
      style(e, 'opacity', k.toFixed(3));
      style(e, 'transform', k >= 1 ? 'none' : `translateY(${((1 - k) * 0.12).toFixed(4)}em)`);
    });
    whole = 1.4;
  } else if (q.enters === 'spaced') {
    q.letters.forEach((e, n) => {
      style(e, 'opacity', smoothstep(0, 1, (t - q.at) / 0.9).toFixed(3));
      style(e, 'transform', q.stands[n] as string);
    });
  } else {
    const spread = Math.min(0.045, 0.9 / Math.max(q.letters.length, 1));
    q.letters.forEach((e, n) => {
      const k = clamp((t - q.at - n * spread) / 0.5, 0, 1);
      style(e, 'opacity', k.toFixed(3));
      style(e, 'transform', k >= 1 ? 'none' : rise(k));
    });
  }
  if (q.sub) style(q.sub, 'opacity', clamp((t - q.at - whole) / 0.6, 0, 1).toFixed(3));
}
