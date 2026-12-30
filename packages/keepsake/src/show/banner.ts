/**
 * What the front rows hold up at the end: a long strip of cloth with the name on it, or with the words somebody wrote
 * for this keepsake. Never words of ours.
 */
import { clamp, rng, smoothstep } from '@recherish/engine';
import { type Favorite, type FavoritePicture, nameOf, ownWords } from '@recherish/themes';
import { box, layer, show, style } from './draw.ts';
import { inCapitals } from './letters.ts';
import { brushedLetter } from './made/brushed.ts';
import { rgbOf } from './made/coats.ts';
import { Lettered, setLetters } from './made/lettered.ts';
import { painting } from './made/picture.ts';
import { clayLetter } from './made/pressed.ts';
import { teamOf } from './made/real.ts';
import { drawPicture } from './runner.ts';
import { inSteps } from './runners.ts';
import type { Drawn, Stage } from './stage.ts';
import { WIDE } from './titles.ts';

/** Dots to one of the world's units: it is only ever seen from where the whole name is. */
const DOTS = 0.42;
const CLOTH = '#f3ecdc';
const RAISED = 0.8;

const light = (color: string) => {
  const [r, g, b] = rgbOf(color);
  return 0.299 * r + 0.587 * g + 0.114 * b;
};

/** Its two colors: the team's, or what the favorite is lettered in, as long as they can be read on pale cloth. */
function colorsOf(fav: Favorite): [words: string, stripes: string] {
  const all = [...teamOf(fav), fav.titles.accent, ...fav.line.strokes.map((s) => s.color)].map(
    (c) => c.slice(0, 7),
  );
  const words = all.find((c) => light(c) < 120) ?? '#2a3044';
  return [words, all.find((c) => c !== words && light(c) < 215) ?? words];
}

/** The cloth: held at its upper edge every so often, where it hangs between it sags a little. */
function cloth(wide: number, high: number, stripes: string, seed: number): FavoritePicture {
  const r = rng(seed, 'your-name:banner');
  const n = Math.max(3, Math.round(wide / 330));
  const each = wide / n;
  const edge = (y: number, way: 1 | -1, sag: number) => {
    const all: string[] = [];
    for (let i = 0; i < n; i++) {
      const from = way > 0 ? i : n - i;
      const deep = sag * r.range(0.6, 1.3);
      all.push(
        `Q${(each * (from + way / 2)).toFixed(0)},${(y + deep).toFixed(0)} ${(each * (from + way)).toFixed(0)},${y}`,
      );
    }
    return all.join('');
  };
  const shapes: FavoritePicture['shapes'] = [
    { d: `M0,0${edge(0, 1, 20)}L${wide},${high}${edge(high, -1, 26)}Z`, fill: CLOTH },
  ];
  // It is painted by hand, with a broad brush along both its edges.
  for (const y of [high * 0.13, high * 0.9])
    shapes.push({
      d: `M${wide * 0.012},${y + r.range(-4, 4)}Q${wide / 2},${y + 20 + r.range(-5, 5)} ${wide * 0.988},${y + r.range(-4, 4)}`,
      stroke: stripes,
      width: high * 0.075,
      apart: true,
    });
  const skins = ['#8a5a3c', '#e8b893', '#c98f62', '#f0c8a6', '#6f4630'];
  for (let i = 0; i <= n; i++) {
    const x = clamp(i * each + r.range(-14, 14), 16, wide - 16);
    shapes.push({
      d: `M${x - 13},2L${x + 13},2`,
      stroke: skins[r.int(0, skins.length - 1)] as string,
      width: 34,
      apart: true,
    });
  }
  return { box: [0, -30, wide, high + 70], blends: {}, shapes };
}

/** What it says, and how large that can be. */
function saying(stage: Stage, fav: Favorite, high: number, most: number) {
  const { project } = stage.keepsake;
  const words = ownWords(project) ?? nameOf(project);
  const { face } = fav.titles;
  const text = face === 'block' ? inCapitals(words) : words;
  // Letters of a hand are set larger, as they are in titles.
  const own = WIDE[face] * (face === 'hand' ? 1.24 : 1);
  const size = Math.min(high * 0.62, (most - high) / (Math.max(3, [...text].length) * own));
  return { text, face, size, wide: Math.max(3, [...text].length) * own * size + high * 0.9 };
}

/** Held up by whoever sits in the front rows: `y` is where those begin, and `x` the middle of what is seen. */
export function buildBanner(
  stage: Stage,
  fav: Favorite,
  { x, y, high, most, at }: { x: number; y: number; high: number; most: number; at: number },
): Drawn {
  const { text, face, size, wide } = saying(stage, fav, high, most);
  const made = stage.madeOf(fav);
  const [words, stripes] = colorsOf(fav);
  const picture = cloth(wide, high, stripes, stage.seed);
  const e = box(`show-banner show-title--${face}`, stage.under, {
    width: `${(wide * DOTS).toFixed(0)}px`,
    height: `${(high * DOTS).toFixed(0)}px`,
    'font-size': `${(size * DOTS).toFixed(1)}px`,
    '--ink': words,
    '--shade': 'transparent',
  });
  const b = document.createElement('b');
  b.dir = 'auto';
  b.textContent = text;
  const base = `translate(${(x - wide / 2).toFixed(0)}px,${(y - high).toFixed(0)}px) scale(${1 / DOTS})`;
  let ready: (() => void) | null = null;
  if (made === 'clay' || made === 'watercolor') {
    ready = stage.ahead.add(
      at,
      (function* () {
        const { canvas, x: left, y: top } = yield* painting(picture, made, DOTS, 1);
        const [set] = setLetters([b]).map((q) => ({ ...q, color: words }));
        const letters = new Lettered(set ? [set] : [], {
          q: 1.5,
          made: made === 'clay' ? clayLetter : brushedLetter('#00000000'),
          seed: stage.seed,
          there: true,
        });
        yield* letters.make();
        return () => {
          canvas.className = 'show-cloth';
          canvas.style.transform = `translate(${(left * DOTS).toFixed(1)}px,${(top * DOTS).toFixed(1)}px)`;
          b.style.visibility = 'hidden';
          e.prepend(canvas);
          e.append(letters.e);
          letters.draw(1, 1);
        };
      })(),
    );
  } else {
    const g = layer(e, 'show-cloth');
    g.setAttribute('transform', `scale(${DOTS})`);
    drawPicture(g, picture, 'banner');
  }
  e.append(b);
  return {
    draw({ t }) {
      const near = t > at - 0.5;
      show(e, near);
      if (!near) return;
      ready?.();
      ready = null;
      const now = made === 'clay' ? inSteps(t) : t;
      // Lifted by all of them at once: it unrolls toward the back, over their heads.
      const up = smoothstep(at, at + RAISED, now);
      style(e, 'opacity', up > 0 ? '1' : '0');
      style(
        e,
        'transform',
        `${base} translateY(${((1 - up) * 100).toFixed(1)}%) scaleY(${(0.02 + 0.98 * up).toFixed(4)})`,
      );
    },
  };
}
