/** Words lettered on the ground: the opening, each part's title and what goes with the name. */
import { clamp, fromPicture, seekTo, smoothstep, toPicture } from '@recherish/engine';
import { wordsBuilt } from '@recherish/table';
import type { ActPlan, Favorite, TitlePlan } from '@recherish/themes';
import { isSown } from '../real.ts';
import { box, inkOn, overshoot, show, style } from './draw.ts';
import { shaded } from './evening.ts';
import { inCapitals, lettersOf } from './letters.ts';
import { brushedLetter } from './made/brushed.ts';
import { Lettered, type Set as Lettering, setLetters } from './made/lettered.ts';
import { clayLetter } from './made/pressed.ts';
import { paintedWords } from './made/real.ts';
import { inSteps } from './runners.ts';
import { type Drawn, partOver, type Stage } from './stage.ts';

/** How wide a title's letters run, as a share of their height. */
export const WIDE = {
  block: 0.71,
  serif: 0.53,
  hand: 0.43,
  round: 0.52,
  fine: 0.46,
} as const;

/**
 * Letters set wide apart have this much more between them, and stand on a circle: this big at least, in
 * ems, and for long words so many times as large as they are wide, so that no end hangs too low.
 */
const APART = 0.17;
const BEND = 14;
const FLAT = 2.2;
/** The small line under such a title, as postcards.css sets it: how large it is, and how wide its letters run. */
const UNDER = { most: 70, share: 0.62, wide: 0.43 };
/** The deeper the line over it hangs, the farther down it stands: by this much of that depth. */
const CLEAR = 1 / 3;

/** On a circle this big, where something stands that is `x` from the middle of its line. */
function onBend(x: number, bend: number): { x: number; drop: number; turn: number } {
  const turn = x / bend;
  return { x, drop: bend * (1 - Math.cos(turn)), turn };
}

/**
 * A title on a bend: where each letter of its lines stands, in its own ems, and each word of the small line
 * under it, in that line's ems. That line takes the same bend, so it is as far from the title at its ends as
 * in the middle; set straight, it runs into the letters that hang down on either side. Words that can't be
 * taken apart lie flat, and what is under them does too.
 */
export function bent(lines: readonly string[], face: keyof typeof WIDE, size: number, sub = '') {
  const each = WIDE[face] + APART;
  const small = Math.min(UNDER.most, UNDER.share * size);
  const across = lines.map((l) => lettersOf(l).length);
  const below = lettersOf(sub).length;
  const longest = Math.max(Math.max(...across) * each, (below * UNDER.wide * small) / size);
  const bend = Math.max(BEND, longest * FLAT);
  const flat = below < 2 || Math.max(...across) < 2;
  const letters = across.map((n) =>
    Array.from({ length: n }, (_, i) => onBend((i - (n - 1) / 2) * each, bend)),
  );
  const lower = ((letters.at(-1)?.at(-1)?.drop ?? 0) * CLEAR * size) / small;
  let at = 0;
  return {
    letters,
    under: sub.split(' ').map((word) => {
      const n = lettersOf(word).length;
      const x = (at + (n - below) / 2) * UNDER.wide;
      at += n + 1;
      if (flat) return { x, drop: 0, turn: 0 };
      const on = onBend(x, (bend * size) / small);
      return { ...on, drop: on.drop + lower };
    }),
  };
}

/**
 * Where a title's letters are on its ground, line by line and the small one last: a line through the middle
 * of each, and how high it is with the room it wants to itself. For ground that leaves that room free.
 */
export function standsAt(
  { lines, sub, size, x, y, rotationDeg }: TitlePlan,
  { face, enters }: Favorite['titles'],
): { through: [number, number][]; high: number }[] {
  // As postcards.css sets them: how high a line is, and the small one under it.
  const LINE = 1.24 * size;
  const small = Math.min(UNDER.most, UNDER.share * size);
  const gap = Math.max(0, 30 - 0.13 * size) + 12;
  const spaced = enters === 'spaced';
  const places = bent(lines, face, size, sub);
  const top = -(lines.length * LINE + (sub ? gap + 1.2 * small : 0)) / 2;
  const turn = (rotationDeg * Math.PI) / 180;
  const at = (dx: number, dy: number): [number, number] => [
    x + dx * Math.cos(turn) - dy * Math.sin(turn),
    y + dx * Math.sin(turn) + dy * Math.cos(turn),
  ];
  /** Words that can't be taken apart lie flat, and are about as wide as others with so many letters. */
  const whole = (text: string, each: number, y: number) => {
    const half = Math.max(0.1, (([...text].length - 1) / 2) * each);
    return [at(-half, y), at(half, y)];
  };
  const each = spaced ? 1 : WIDE[face] / (WIDE[face] + APART);
  const out = places.letters.map((row, n) => {
    const middle = top + (n + 0.5) * LINE;
    return {
      through:
        row.length < 2
          ? whole(lines[n] as string, WIDE[face] * size, middle)
          : row.map((l) => at(l.x * each * size, middle + (spaced ? l.drop * size : 0))),
      high: size * 1.2,
    };
  });
  if (!sub) return out;
  const under = top + lines.length * LINE + gap + 0.6 * small;
  const words = sub.split(' ').flatMap((word, n) => {
    const { x: mid, drop, turn: leans } = places.under[n] as (typeof places.under)[number];
    const half = ((lettersOf(word).length - 1) / 2) * UNDER.wide;
    return [-half, half].map((d) =>
      at((mid + d) * small, under + (spaced ? (drop + d * Math.sin(leans)) * small : 0)),
    );
  });
  const apart = lettersOf(sub).length > 1;
  return [
    ...out,
    { through: apart ? words : whole(sub, UNDER.wide * small, under), high: small * 1.6 },
  ];
}

/**
 * How much of the small line under a part's title is seen as the camera pulls back at the end. All seen at
 * once it would be a few dots high, and there isn't the room to letter it larger, so it goes on the way.
 */
const readable = (reveal: number) => 1 - smoothstep(0.08, 0.5, reveal);

/**
 * How far the camera is on its way to the last view, 0..1, by how much smaller it shows the world: a title
 * that grows by this loses the same share of what the photos lose at every moment, and seems to shrink less
 * than they do instead of moving by itself.
 */
function pullingBack({
  timeline,
  revealFrom,
  revealAt,
}: Stage): (t: number, zoom: number) => number {
  const from = seekTo(timeline, revealFrom).camera.zoom;
  const far = Math.log(from / seekTo(timeline, revealAt).camera.zoom);
  return (t, zoom) => (t <= revealFrom || far <= 0 ? 0 : clamp(Math.log(from / zoom) / far, 0, 1));
}

const standing = ({ drop, turn }: { drop: number; turn: number }) =>
  `translateY(${drop.toFixed(4)}em) rotate(${turn.toFixed(4)}rad)`;

type Enters = Favorite['titles']['enters'];

interface Title {
  e: HTMLElement;
  /** Its words, built `k` times smaller than they are and enlarged again by `e`. */
  built: HTMLElement;
  k: number;
  /** For words painted on grass: how large the blades in them are, with the words built so much smaller. */
  blades: ((k: number) => string) | null;
  x: number;
  y: number;
  deg: number;
  /** How much larger it is in the last view. */
  grows: TitlePlan['grows'];
  /** Its colors by day, and the one color of all words at dusk. */
  inks: { ink: string; accent: string; dusk: string } | null;
  lines: HTMLElement[];
  letters: HTMLElement[];
  /** Where each letter stands when it has come, for a line on a bend. */
  stands: string[];
  sub: HTMLElement | null;
  /** What it is written on, for one on a card. */
  card: HTMLElement | null;
  at: number;
  /** When each line lands, and when the next would. */
  lands: number[];
  goes: number;
  enters: Enters;
  /** So large beside its photos that a held one would show half a word: it goes while one is held. */
  makesWay: boolean;
  /** Painted, or made of clay: its words and the small line under them, once they are ready. */
  made: Words | null;
}

/** Words that are made of something, and how long they take to come. */
interface Words {
  takes: number;
  /** Each letter is set down by hand, a dozen moves a second. */
  inSteps: boolean;
  words: Lettered;
  sub?: Lettered;
  /** Has as much of them made as is needed now, if their turn hasn't come yet. */
  ready: (enough: () => boolean) => void;
  subReady?: (enough: () => boolean) => void;
}

export function buildTitles(stage: Stage): Drawn {
  const all = stage.plan.titles.map((t) => buildTitle(stage, t));
  const pulled = pullingBack(stage);
  // The browser lays them out only once if all are measured before anything is laid into one of them.
  const making = all.map((q, i) => makeWords(stage, q, stage.plan.titles[i] as TitlePlan));
  for (const lay of making) lay?.();
  return {
    draw({ t, reveal, resting, camera, lens, size, down }) {
      // `size` is at the foot of the window, and the ground there is nearer than where a title lies.
      const foot = fromPicture(camera, camera.zoom, lens, 0, down);
      const far = size / toPicture(camera, camera.zoom, lens, foot.x, foot.y).scale;
      const back = pulled(t, camera.zoom);
      for (const q of all) {
        drawTitle(q, t, resting, reveal);
        const near = toPicture(camera, camera.zoom, lens, q.x, q.y).scale;
        const larger = q.grows ? q.grows.by ** back : 1;
        build(q, wordsBuilt(far * near * larger), larger);
        if (q.made) drawWords(q, q.made, t, far * near * larger);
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

/** Built `k` times smaller, and enlarged again: up close they are as they are. And `larger` than planned. */
function build(q: Title, k: number, larger: number) {
  const { by, x, y } = q.grows ?? { by: 1, x: 0, y: 0 };
  const gone = larger === 1 ? 0 : (larger - 1) / (by - 1);
  const aside = gone ? ` translate(${(x * gone).toFixed(2)}px,${(y * gone).toFixed(2)}px)` : '';
  const size = k * larger === 1 ? '' : ` scale(${(k * larger).toFixed(4)})`;
  const turned = `translate(-50%,-50%) rotate(${q.deg}deg)${aside}${size} translateZ(0)`;
  style(q.e, 'transform', turned);
  if (k === q.k) return;
  q.k = k;
  q.built.style.zoom = k === 1 ? '' : (1 / k).toFixed(5);
  if (q.blades) q.e.style.maskSize = q.blades(k);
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
  const own = title.part === undefined ? undefined : titles.parts;
  const on = title.kind === 'part' ? titles.card : undefined;
  const [ink, accent] = on
    ? [on.ink, on.accent]
    : (own?.[(title.part as number) % own.length] ?? [titles.color, titles.accent]);
  // The last words are read when the sun has gone: they stand in front of the dark, like the name's light.
  const last = title.kind === 'years' || title.kind === 'name';
  const e = box(
    `show-title show-title--${titles.face} show-title--${title.kind}${set}${title.beside ? ' show-title--beside' : ''}${on ? ' show-title--card' : ''}`,
    last && stage.keepsake.theme.motion.ending === 'dusk' ? stage.over : stage.under,
    {
      left: `${title.x}px`,
      top: `${title.y}px`,
      'font-size': `${title.size}px`,
      '--ink': ink,
      '--accent': accent,
      '--on-accent': inkOn(accent),
      '--shade': titles.shadow,
    },
  );
  e.style.transform = `translate(-50%,-50%) rotate(${title.rotationDeg}deg) translateZ(0)`;
  const built = document.createElement('div');
  e.append(built);
  const card = on ? box('show-card', built, { '--card': on.paper }) : null;
  const its = stage.fav(stage.plan.acts[title.act] as ActPlan);
  const paint = stage.madeOf(its) === 'real' && isSown(its) ? paintedWords(stage, its) : null;
  if (paint) {
    e.style.maskImage = paint.image;
    e.style.maskSize = paint.sizeAt(1);
    e.style.setProperty('--shade', 'transparent');
    // Letters that lean reach out of their box, and would be cut off there.
    e.style.padding = '0.1em 0.25em';
  }
  const lines: HTMLElement[] = [];
  const letters: HTMLElement[] = [];
  const stands: string[] = [];
  const places = spaced ? bent(title.lines, titles.face, title.size, title.sub) : null;
  for (const [n, line] of title.lines.entries()) {
    const b = document.createElement('b');
    // Hebrew and Arabic run from the right.
    b.dir = 'auto';
    const words = (titles.face === 'block' ? inCapitals(line) : line).split(' ');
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
        if (places) stands.push(standing(places.letters[n]?.[at] ?? { drop: 0, turn: 0 }));
        at++;
      }
      b.append(w);
    }
    built.append(b);
    lines.push(b);
  }
  let sub: HTMLElement | null = null;
  if (title.sub) {
    sub = document.createElement('em');
    if (places) {
      for (const [n, word] of title.sub.split(' ').entries()) {
        const w = document.createElement('span');
        w.textContent = word;
        w.style.transform = standing(places.under[n] as { drop: number; turn: number });
        sub.append(n ? ' ' : '', w);
      }
    } else sub.textContent = title.sub;
    built.append(sub);
  }
  // Beside their age in figures the words come after the last of them.
  const { number } = stage.plan.opening;
  const beat = stage.keepsake.theme.motion.beat ?? 0.3;
  const at =
    title.kind === 'opening'
      ? number
        ? (stage.figuresLand(number.text.length).at(-1) as number)
        : enters === 'slowly'
          ? 0.7 // with the light
          : -9
      : title.kind === 'part'
        ? stage.arrival(title.stop) - 0.8
        : stage.revealAt - 1.3;
  // With the lights down the name stands by itself, so the title of a part goes with its part. Then none
  // looks in at the edge of the next one either, cut in half.
  const alone = stage.keepsake.theme.motion.ending === 'lights-down';
  const goes =
    title.kind === 'opening'
      ? stage.leaving(title.stop)
      : title.kind === 'part' && alone
        ? partOver(stage, stage.arrival(title.stop))
        : Number.POSITIVE_INFINITY;
  const words = ground.dusk?.words ?? shaded(stage, title.act)?.words;
  const inks = words && !on ? { ink, accent, dusk: words } : null;
  return {
    e,
    built,
    k: 1,
    blades: paint?.sizeAt ?? null,
    x: title.x,
    y: title.y,
    deg: title.rotationDeg,
    grows: title.grows,
    inks,
    lines,
    letters,
    stands,
    sub,
    card,
    at,
    lands: [at, ...stage.strikes(at + beat, lines.length, beat)],
    goes,
    enters,
    makesWay: title.beside === true || (alone && title.kind === 'part'),
    made: null,
  };
}

/** Dots to each one that is seen of them: enough for a large screen, too. */
const FINER = 1.5;
/** No title is made of more dots than this. */
const MOST_DOTS = 2.6e6;

/**
 * Has the words made of what the story is made of there: after all are laid out, as the browser says where each is.
 * Gives back what lays them into the title.
 */
function makeWords(stage: Stage, q: Title, title: TitlePlan): (() => void) | undefined {
  const fav = stage.fav(stage.plan.acts[title.act] as ActPlan);
  const { face, shadow } = fav.titles;
  const made = stage.madeOf(fav);
  if ((made !== 'watercolor' && made !== 'clay') || q.enters !== 'letters') return undefined;
  if (face !== 'block' && face !== 'serif' && face !== 'hand') return undefined;
  const { zoom } = seekTo(stage.timeline, Math.max(0, Math.min(q.at + 1, q.goes))).camera;
  const [wide, high] = [q.e.offsetWidth, q.e.offsetHeight];
  const sharp = Math.min(
    clamp(
      zoom * FINER * (title.kind === 'years' || title.kind === 'name' ? (title.grows?.by ?? 1) : 1),
      0.3,
      2.4,
    ),
    Math.sqrt(MOST_DOTS / Math.max(1, wide * high)),
  );
  const letters = setLetters(q.letters);
  const under: Lettering[] = [];
  if (q.sub) {
    const [words] = setLetters([q.sub]);
    if (words) {
      if (face === 'block') under.push(boxOf(q.sub, words, titlesAccent(q)));
      under.push(words);
    }
  }
  const seed = stage.seed + Math.round(title.x);
  const there = q.at < -3;
  const pressed = made === 'clay';
  const making = { seed, there, pressed };
  const words = new Lettered(letters, {
    ...making,
    q: sharp,
    made: pressed ? clayLetter : brushedLetter(shadow),
  });
  const sub = under.length
    ? new Lettered(under, {
        ...making,
        q: sharp * 1.15,
        made: pressed ? clayLetter : brushedLetter('#00000000'),
        overlap: 1.3,
      })
    : undefined;
  const takes = clamp(0.5 + q.letters.length * 0.07, 0.9, 2);
  const work = function* (all: Lettered) {
    yield* all.make();
    return () => undefined;
  };
  const all: Words = {
    takes,
    inSteps: pressed,
    words,
    ready: stage.ahead.add(q.at, work(words)),
    ...(sub ? { sub, subReady: stage.ahead.add(q.at + takes * 0.75, work(sub)) } : {}),
  };
  return () => {
    q.built.append(words.e);
    if (sub) q.built.append(sub.e);
    q.made = all;
    q.e.classList.add('show-title--made');
  };
}

const titlesAccent = (q: Title) => q.e.style.getPropertyValue('--accent');

/** What the small line of a title in capitals lies on: one stroke of a broad brush, leaning as the letters do. */
const boxOf = (sub: HTMLElement, words: Lettering, color: string): Lettering => ({
  ...words,
  text: '',
  box: Math.tan((10 * Math.PI) / 180),
  x: sub.offsetLeft,
  y: sub.offsetTop + sub.offsetHeight,
  wide: sub.offsetWidth,
  high: sub.offsetHeight,
  color,
});

function drawWords(q: Title, made: Words, t: number, size: number): void {
  if (t <= q.at || t >= q.goes + 1.4) return;
  // Whatever is moved by hand stands still in between, twelve times a second.
  const now = made.inSteps ? inSteps(t) : t;
  const k = clamp((now - q.at) / made.takes, 0, 1);
  made.ready(() => made.words.has(k));
  made.words.draw(k, size);
  if (!made.sub || !q.sub) return;
  const { sub } = made;
  const own = clamp((now - q.at - made.takes * 0.75) / 0.9, 0, 1);
  made.subReady?.(() => sub.has(own));
  sub.draw(own, size);
  style(sub.e, 'opacity', q.sub.style.opacity);
}

function drawTitle(q: Title, t: number, resting: number, reveal: number) {
  const seen = q.makesWay ? 1 - smoothstep(0.1, 0.8, resting) : 1;
  const on = t > q.at && t < q.goes + 1.4 && seen > 0;
  show(q.e, on);
  if (!on) return;
  style(q.e, 'opacity', (seen * (1 - smoothstep(q.goes, q.goes + 1.3, t))).toFixed(3));
  if (q.card) {
    const k = smoothstep(0, 0.5, t - q.at);
    style(q.card, 'opacity', k.toFixed(3));
  }
  const rise = (k: number) => `translateY(${((1 - overshoot(k)) * 0.35).toFixed(4)}em)`;
  let whole = 0.9;
  if (q.enters === 'lines') {
    // One line after another, on the beat.
    q.lines.forEach((e, n) => {
      const k = clamp((t - (q.lands[n] as number)) / 0.4, 0, 1);
      style(e, 'opacity', Math.min(1, k * 3).toFixed(3));
      style(
        e,
        'transform',
        k >= 1 ? 'none' : `${rise(k)} scale(${(1.25 - overshoot(k) * 0.25).toFixed(4)})`,
      );
    });
    whole = (q.lands[q.lines.length] as number) - q.at;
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
  if (q.sub) {
    const come = clamp((t - q.at - whole) / 0.6, 0, 1);
    // Gone from a card, it would leave a hole there.
    style(q.sub, 'opacity', (come * (q.card ? 1 : readable(reveal))).toFixed(3));
  }
}
