/**
 * The keepsake as one line (Decided #23): the line comes out of the opening, writes their name and
 * runs to the finish, and each part of the life is set down beside the stretch of it that was drawn
 * in its time. Photos never lie on the line, on each other or on a title. Pure and seeded, like every
 * layout: the same box always gives the same keepsake (invariant 1).
 */
import {
  type Bounds,
  baseSize,
  type Cubic,
  clamp,
  fitPoints,
  fitPose,
  type InTurns,
  type Lean,
  type LineCourse,
  layLine,
  moviePart,
  placementBounds,
  placements,
  type Rng,
  rng,
  type Size,
  STAGE,
  splineThrough,
  unionBounds,
} from '@recherish/engine';
import type { Chapter, Group, Node, Pose, Project, Stop, Transform } from '@recherish/schema';
import { ageUnder } from './ages.ts';
import { type BesidePlan, besideFirst } from './beside.ts';
import { type Box, boundsOf, boxesTouch, corners, GAP, Ground, Solid, turned } from './boxes.ts';
import { yearsUnder } from './classYear.ts';
import { alike } from './dress.ts';
import type { Favorite } from './favorite.ts';
import type { Theme } from './format.ts';
import { roomToGrow } from './grow.ts';
import { GROWING, GROWN, type Growing, growingUpIn } from './growing.ts';
import type { Keepsake } from './layout.ts';
import { type MadeOf, madeFrom, ofALook } from './madeOf.ts';
import { type Meeting, meeting, threadsFor } from './meeting.ts';
import { penName, revealWord, shortName } from './name.ts';
import { type Laid, layNest, type Nest, nestsFor, type Thing, thingsOf } from './nests.ts';
import { writeNumber } from './numerals.ts';
import { openingWords } from './opening.ts';
import { type Part, takenFor, yearsTold } from './parts.ts';
import { repainted } from './repainted.ts';
import { type PenLetter, type PenMark, type PenWord, writeWord } from './script.ts';
import {
  dateStamp,
  daysOf,
  ontoMap,
  type SheetPlan,
  STAMP,
  type StampPlan,
  type StampWords,
} from './trip.ts';

/** A stretch of the line, and of the ground, that one favorite draws. */
export interface ActPlan {
  /** Which of the plan's favorites. */
  favorite: number;
  /** Its stretch of the line, in world units along it. */
  from: number;
  to: number;
  /** Where its ground begins and ends; null at the outer edges. */
  left: number | null;
  right: number | null;
}

/** The stretch of one part of the life, when parts have colors of their own: some of an act, or all of it. */
export interface Stretch extends ActPlan {
  /** Which act it is in. */
  act: number;
  /** Whose turn it is among the colors. */
  part: number;
}

export interface TitlePlan {
  id: string;
  act: number;
  kind: 'opening' | 'part' | 'years' | 'name';
  lines: string[];
  sub?: string;
  /** Its middle. */
  x: number;
  y: number;
  /** Letter height, in world units. */
  size: number;
  rotationDeg: number;
  /** It is written as the camera comes to this stop. */
  stop: string;
  /** Whose turn it is among the colors: that of the ground it stands on. */
  part?: number;
  /** It stands beside its photos, set from the left. */
  beside?: true;
  /** How many times as large its letters are in the last view, and how far they move then, along and down. */
  grows?: { by: number; x: number; y: number };
}

export interface DrawingPlan {
  act: number;
  name: string;
  x: number;
  y: number;
  size: number;
  rotationDeg: number;
  stop: string;
  /** Seconds after the first drawing at that stop. */
  after: number;
  /** There are photos inside, so it keeps still. */
  still?: boolean;
}

/** One of their things with photos inside: where it lies, and the little world in it. */
export interface NestPlan {
  act: number;
  /** Which stretch of the ground it lies on. */
  stretch: number;
  kind: Thing['kind'];
  /** Which of the sheet's pictures or drawings it is. */
  name?: string;
  /** Its middle, and how large one of its own units is. */
  x: number;
  y: number;
  unit: number;
  rotationDeg: number;
  /** The middle of the little world, how large it is in its own units, and how small in the world. */
  inside: { x: number; y: number; w: number; h: number; scale: number };
  photos: string[];
  /** The stop at which it is there, so many seconds after the camera; and the one from which it goes in. */
  stop: string;
  after: number;
  from: string;
}

/** A number standing in the first picture: its middle, and how high it is from edge to edge. */
export interface NumberAt {
  text: string;
  x: number;
  y: number;
  height: number;
  rotationDeg: number;
}

/** Everything the player needs besides the photos, as plain data: it goes into the keepsake folder. */
export interface LinePlan {
  favorites: Favorite[];
  /** What each favorite is made of, by its id, when it isn't paper. */
  madeOf?: Readonly<Record<string, MadeOf>>;
  start: readonly [number, number];
  curves: Cubic[];
  /** Dots, crossbars and accents, each drawn once the line has reached `at`. */
  marks: { start: readonly [number, number]; curves: Cubic[]; at: number }[];
  /** How big the writing is: 1 is a small letter 980 high. */
  scale: number;
  /** How many people it is for, when the line is threads. */
  threads?: 1 | 2;
  /** Where threads that came from apart have met, along the line, and how far apart they set out. */
  meets?: { s: number; apart: number };
  /** How much of the line is there before anything moves. */
  ready: number;
  /** Where along the line the runner waits at the start. */
  home: number;
  acts: ActPlan[];
  /** One for each part of the life, when a favorite gives parts their own colors. */
  stretches?: Stretch[];
  /** Where along the line the name itself lies; none when no line can write it. */
  name?: readonly [number, number];
  /** From this far along the line the camera no longer goes with the runner: it is pulling back. */
  alone?: number;
  /** World units across the picture while the camera goes with the runner. */
  follow: number;
  lean: { deg: number; far: number; near: number };
  /** Where along the line the runner waits at each stop. */
  rests: [string, number][];
  /** The view at each stop, framed here. */
  framing: [string, Pose][];
  /** When each photo comes down: seconds from the camera's arrival at a stop. */
  lands: [string, { stop: string; after: number }][];
  /** What is written under a photo: the name, and the age or year. */
  feet: [string, { name: string; when: string }][];
  titles: TitlePlan[];
  drawings: DrawingPlan[];
  /** Things with photos inside. */
  nests?: NestPlan[];
  /** Where the line leaves the opening picture, and which way that picture stands. */
  opening: {
    x: number;
    y: number;
    rotationDeg: number;
    scale: number;
    /** How old they are, in figures. */
    number?: NumberAt;
    /** What lies round it. */
    beside?: BesidePlan[];
  };
  finish: { x: number; y: number };
  /** The edge of the ground's own markings. */
  field: Bounds;
  /** The last stop before everything is seen, and the one where it is. */
  endStop: string;
  revealStop: string;
  /** The last view is of the name only: the photos round it would be cut off, so they go out with the light. */
  nameOnly?: true;
  /** A quiet look: no crowd, no confetti. */
  quiet: boolean;
  /** The map it all lies on. */
  sheet?: SheetPlan;
  /** Dates, stamped by hand. */
  stamps?: StampPlan[];
}

/** Height of a small letter at scale 1, in world units. */
const X_HEIGHT = 980;
/** Room kept clear either side of the line's middle, at scale 1. */
const CLEAR = 135;
/** A marker is broader than chalk, and all of a map is seen for long at the end. */
const ON_MAP = 230;
/** A line wider than that needs more. */
const clearOf = (favs: readonly Favorite[]) =>
  Math.max(CLEAR, ...favs.flatMap((f) => f.line.strokes.map((s) => s.width * 0.56)));
/** How close to anything a title comes that is larger in the last view, and how far out past all of it. */
const CLOSE = 34;
const OUT = 120;
/** Room under a framed photo for its strip, as a share of its width. */
export const FOOT = 0.115;
/** How high the line ends, at scale 1. */
const END_Y = -640;
export const leanOf = (fav: Favorite): LinePlan['lean'] => ({
  deg: fav.move.lean,
  far: 0.17,
  near: 0.5,
});
/** Letter height of a part's title. */
const TITLE = 172;
/** Beside a date stamp it is larger, so that it is read first. */
const STAMPED = 224;
/** What stands under a title, as a share of it, once that is more than its usual size. */
const SUB = 0.24;
/** How wide a title's letters run, as a share of their height. */
const ADVANCE = { block: 0.71, serif: 0.53, hand: 0.43, round: 0.52, fine: 0.46 } as const;
/** Figures run wider than letters in a face with many round ones. */
const FIGURE: Partial<Record<keyof typeof ADVANCE, number>> = { round: 0.6 };
/** And how much more when they are set wide apart. */
const APART = 0.17;

/** How wide one letter and one figure run. */
interface Run {
  letter: number;
  figure: number;
}
const runOf = (face: keyof typeof ADVANCE, more = 0): Run => ({
  letter: ADVANCE[face] + more,
  figure: (FIGURE[face] ?? ADVANCE[face]) + more,
});

/** How wide a sheet's letters run beside a part. */
const advanceOf = ({ titles }: Favorite): Run =>
  runOf(titles.face, titles.enters === 'spaced' ? APART : 0);

/**
 * How wide words run, as a share of their height. Chinese, Japanese, Korean and little pictures are
 * square, and letters our own faces don't have come in a wider one.
 */
function runs(text: string, face: keyof typeof ADVANCE | Run): number {
  const each = typeof face === 'string' ? runOf(face) : face;
  let wide = 0;
  for (const c of text) {
    if (/\p{M}|\u200d|\ufe0f/u.test(c)) continue;
    if (/[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}\p{Extended_Pictographic}]/u.test(c))
      wide += 1.08;
    else if (/\p{L}/u.test(c) && !/\p{sc=Latin}/u.test(c)) wide += 0.8;
    else wide += /[0-9]/.test(c) ? each.figure : each.letter;
  }
  return wide;
}

const runsIn = (face: keyof typeof ADVANCE) => (text: string) => runs(text, face);

/** Words as large as they fit in `room`, on more than one line (up to `most`) if that makes them larger. */
function lettered(
  text: string,
  face: keyof typeof ADVANCE | Run,
  room: number,
  size: number,
  most: number,
): { lines: string[]; size: number } {
  const words = text.split(/\s+/);
  let best = { lines: [text], size: 0 };
  for (let count = 1; count <= Math.min(most, words.length); count++) {
    // The most even way to break them.
    let least = Number.POSITIVE_INFINITY;
    let lines: string[] = [];
    const go = (from: number, done: string[], longest: number) => {
      if (longest >= least) return;
      if (done.length === count) {
        least = longest;
        lines = done;
        return;
      }
      const left = count - done.length - 1;
      for (let to = left ? from + 1 : words.length; to <= words.length - left; to++) {
        const line = words.slice(from, to).join(' ');
        go(to, [...done, line], Math.max(longest, runs(line, face)));
      }
    };
    go(0, [], 0);
    const fits = Math.min(size, room / Math.max(least, 0.1));
    if (fits > best.size * 1.15) best = { lines, size: fits };
  }
  return best;
}

/** The keepsake drawn as one line, a little at a time. Null when nothing that they love was chosen. */
export function* lineLayout(
  story: Project,
  theme: Theme,
  parts: readonly Part[],
  favoriteFor: (chapter: Chapter) => Favorite | undefined,
  /** The box as it is, with the birthdays that the story may show no other time. */
  box: Project = story,
): InTurns<Keepsake | null> {
  const told = parts.filter((p) => p.prints.length > 0);
  if (!told.length) return null;
  const chosen = told.map((p) => favoriteFor(p.chapter));
  const first = chosen.find((f) => f !== undefined);
  if (!first) return null;
  const favs = chosen.map((f) => f ?? first);

  const visited = new Map<string, Stop>();
  const groupStop = new Map<string, Stop>();
  for (const s of story.camera.stops) {
    if (s.target.kind === 'node') visited.set(s.target.nodeId, s);
    if (s.target.kind === 'group') groupStop.set(s.target.groupId, s);
  }
  const sizes = sizesOf(story);
  const roomIn = (part: number) => {
    const fav = favs[part] as Favorite;
    return { of: fav.id, things: thingsOf(fav) };
  };
  const nests = nestsFor(story, told, roomIn, visited);
  const sets = told.map((part, i) =>
    setOf(part, i, favs[i] as Favorite, visited, sizes, story, nests[i] as Nest[]),
  );
  sets.forEach((set, i) => {
    const fav = favs[i] as Favorite;
    if (theme.motion.chapterTurn !== 'stamp' || fav.ground.surface !== 'map') return;
    set.stamp = dateStamp(story, set.part.prints, set.part.chapter.title);
    if (!set.part.chapter.subtitle?.trim()) set.title.sub = daysOf(story, set.part.prints);
    relay(set, fav, i);
  });
  // The story ends on its last photo, on its own beside the finish.
  const lastSet = sets[sets.length - 1] as PhotoSet;
  const closing = lastSet.heroes.length > 1 ? (lastSet.heroes.pop() as Item) : undefined;
  if (closing) relay(lastSet, favs[favs.length - 1] as Favorite, told.length - 1);

  // The writing grows with the box, so a tall pile of photos never makes the name small in the last
  // view; but no more than it has to, or the photos would look lost beside it.
  // On a map there is country round everything: once the name is half as wide as the view, the photos
  // had better be larger beside it.
  const onMap = favs.every((f) => f.ground.surface === 'map');
  const worth = (q: Pick<Placed, 'share' | 'scale' | 'tight'>) =>
    (onMap ? Math.min(q.share, 0.5) / q.scale ** 0.35 : q.share / q.scale ** 0.5) *
    (1 - q.tight * 0.6);
  yield;
  let best: Placed | null = null;
  let asBest: (() => void)[] = [];
  // With photos all round a name that shines, it may be written smaller, so that they can be seen there.
  const smaller = onMap
    ? [0.6, 0.7, 0.8, 0.9]
    : theme.motion.ending === 'dusk'
      ? [0.5, 0.62, 0.8]
      : [];
  for (const scale of [...smaller, 1, 1.15, 1.32, 1.52, 1.75, 2, 2.3, 2.65]) {
    const so: number | null = best && worth(best);
    const placed: Placed | null = yield* place(story, theme, sets, favs, scale, {
      goesOn: (share, tight) => so === null || worth({ share, scale, tight }) > so,
    });
    yield;
    if (!placed) continue;
    best = placed;
    asBest = sets.map(asLaid);
  }
  // The sets again as the chosen size has them: how wide the last one tried had laid them says who gets which
  // letters, and mostly those are the same.
  const last = yield* place(story, theme, sets, favs, (best as Placed).scale, {
    was: best as Placed,
  });
  if (last === best) for (const again of asBest) again();
  else best = last;
  yield;
  return yield* finish(
    story,
    theme,
    told,
    sets,
    best as Placed,
    closing,
    visited,
    groupStop,
    sizes,
    box,
  );
}

// ---- One part of the life, laid out by itself ------------------------------------------------------

interface Item {
  node: Node;
  base: Size;
  scale: number;
  /** Its middle, from the middle of its set; filled in by `relay`. */
  x: number;
  y: number;
  deg: number;
  /** It is a thing with photos inside, and `node` is the first of them. */
  nest?: Laid & Nest;
}

/** A part's title, its big photos and movies, and the rest of its photos, about (0, 0). */
interface PhotoSet {
  part: Part;
  /** Photos and movies the camera goes to. */
  heroes: Item[];
  /** Shown beside them so a part with one or two big photos doesn't look bare. */
  company: Item[];
  others: Item[];
  title: {
    text: string;
    lines: string[];
    sub: string;
    size: number;
    x: number;
    y: number;
    w: number;
    h: number;
    beside: boolean;
  };
  /** Its date, stamped to the left of the title and inside the title's box. */
  stamp?: StampWords | undefined;
  /** The box around everything, and around what the camera shows first. */
  all: Bounds;
  front: Bounds;
  /** Above the line or under it. */
  up: boolean;
  turn: number;
}

function sizesOf(story: Project): (n: Node) => Size {
  const assets = new Map(story.assets.map((a) => [a.id, a]));
  return (n) => baseSize(n, n.kind === 'note' ? undefined : assets.get(n.assetId));
}

const HERO = 1.56;
const COMPANY = 1.2;

function setOf(
  part: Part,
  index: number,
  fav: Favorite,
  visited: ReadonlyMap<string, Stop>,
  sizes: (n: Node) => Size,
  story: Project,
  nests: readonly Nest[] = [],
): PhotoSet {
  const item = (node: Node, scale: number): Item => ({
    node,
    base: sizes(node),
    scale,
    x: 0,
    y: 0,
    deg: 0,
  });
  const nested = (nest: Nest): Item => {
    const laid = layNest(nest, sizes, (base) => footOf(fav, base), HERO);
    const { size: base } = laid;
    return {
      node: nest.photos[0] as Node,
      base,
      scale: 1,
      x: 0,
      y: 0,
      deg: 0,
      nest: { ...laid, ...nest },
    };
  };
  const inside = new Map(nests.flatMap((q) => q.photos.map((n) => [n.id, q])));
  // A thing takes the place of the first photo in it.
  const heroes = part.prints.filter(
    (n) => visited.has(n.id) && (inside.get(n.id)?.photos[0] ?? n) === n,
  );
  const rest = part.prints.filter((n) => !visited.has(n.id));
  const wanted = Math.max(0, 3 - heroes.length);
  const step = rest.length / Math.max(wanted, 1);
  const company = rest.filter((_, i) =>
    Array.from({ length: wanted }, (_v, k) => Math.floor((k + 0.5) * step)).includes(i),
  );
  const others = rest.filter((n) => !company.includes(n));
  const small = others.length > 48 ? 0.58 : others.length > 24 ? 0.7 : 0.84;
  const set: PhotoSet = {
    part,
    heroes: heroes.map((n) => {
      const nest = inside.get(n.id);
      return nest ? nested(nest) : item(n, HERO);
    }),
    company: company.map((n) => item(n, COMPANY)),
    others: others.map((n) => item(n, small)),
    title: {
      text: part.chapter.title,
      lines: [],
      sub: '',
      size: TITLE,
      x: 0,
      y: 0,
      w: 0,
      h: 0,
      beside: false,
    },
    all: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
    front: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
    up: true,
    turn: 0,
  };
  set.title.sub = subtitleOf(part.chapter, story, fav, index);
  relay(set, fav, index);
  return set;
}

function subtitleOf(chapter: Chapter, story: Project, fav: Favorite, index: number): string {
  const own = chapter.subtitle?.trim();
  const years = [chapter.startDate?.slice(0, 4), chapter.endDate?.slice(0, 4)].filter(Boolean);
  const span = years.length === 2 && years[0] !== years[1] ? years.join(' – ') : (years[0] ?? '');
  const told = story.chapters.length > 1 ? fav.titles.lead.replace('{n}', String(index + 1)) : '';
  // "The 1980s" has said it already.
  const under = own || (/\d{4}/.test(chapter.title) ? '' : span);
  return under ? `${told}${under}` : told.replace(/[\s·]+$/, '');
}

/** The strip under a framed photo takes room too. */
export function footOf(fav: Favorite, base: Size): number {
  return fav.prints.frame === 'plain' ? 0 : Math.round(Math.max(base.width, 240) * FOOT);
}

/** The same under one of a set; there is none under a thing. */
const footUnder = (fav: Favorite, i: Item): number => (i.nest ? 0 : footOf(fav, i.base) * i.scale);

/** Lays a set out in rows: its title, the big photos under it, and the others on the outside. */
function relay(set: PhotoSet, fav: Favorite, index: number, room = 2600): void {
  const r = rng(0x5e7, `set:${set.part.key}:${index}`);
  const byDate = new Map(set.part.prints.map((n, i) => [n.id, i]));
  const front = [...set.heroes, ...set.company].sort(
    (a, b) => (byDate.get(a.node.id) ?? 0) - (byDate.get(b.node.id) ?? 0),
  );
  const across = Math.min(Math.max(Math.floor(room / 640), room < 1800 ? 2 : 3), 6);
  const each = Math.ceil(front.length / Math.max(1, Math.ceil(front.length / across)));
  const t = set.title;
  // Beside a stamp a title stands over its photos.
  const aside = fav.titles.beside && !set.stamp ? besideThem(t, front, fav, room) : null;
  t.beside = aside !== null;
  const rows = aside?.rows ?? rowsOf(front, each);
  const width = Math.max(
    ...rows.map((row) => rowWidth(row, GAP)),
    aside ? 0 : set.stamp ? 1850 : 1300,
  );
  if (!aside) {
    // The title, no wider than its photos. One too long to be read across a room goes on more lines.
    const face = advanceOf(fav);
    const inked = set.stamp ? STAMP : { w: 0, h: 0 };
    const largest = set.stamp ? STAMPED : TITLE;
    const on = (lines: number) => lettered(t.text, face, width * 0.94 - inked.w, largest, lines);
    const one = on(1);
    const two = set.stamp && one.size < largest * 0.55 ? on(2) : one;
    Object.assign(t, sizeOf(t, face, two.size < largest * 0.55 ? on(3) : two));
    if (fav.titles.enters === 'spaced') {
      // On a bend the lines need more room between them, and the ends hang lower than the middle.
      t.w = Math.max(...t.lines.map((l) => runs(l, face) * t.size), t.sub.length * 30 + 60);
      t.h = t.lines.length * t.size * 1.24 + t.w * 0.057 + (t.sub ? 92 : 0);
    }
    t.w += inked.w;
    t.h = Math.max(t.h, inked.h);
    if (fav.titles.card) Object.assign(t, cardOf(t));
  }

  let y = 0;
  t.x = aside ? -(width + ASIDE + t.w) / 2 : 0;
  t.y = aside ? Math.max(t.h, aside.high) / 2 : t.h / 2;
  y = aside ? Math.max(0, (t.h - aside.high) / 2) : t.h + 70;
  const top = -10;
  let frontBottom = y;
  for (const row of rows) {
    const h = Math.max(...row.map((i) => i.base.height * i.scale + footUnder(fav, i)));
    let x = -rowWidth(row, GAP) / 2;
    for (const i of row) {
      const w = i.base.width * i.scale;
      const foot = footUnder(fav, i);
      i.x = x + w / 2;
      i.y = y + h / 2 - foot / 2 + r.range(-22, 22);
      i.deg = r.range(2, 5) * (r.next() < 0.5 ? -1 : 1);
      x += w + GAP;
    }
    y += h + GAP;
    frontBottom = Math.max(y - GAP, aside ? t.h : 0);
  }
  // The rest of its photos: rows on the side away from the line.
  const area = set.others.reduce(
    (sum, i) =>
      sum + (i.base.width * i.scale + 40) * ((i.base.height + footOf(fav, i.base)) * i.scale + 40),
    0,
  );
  const outside = rowsBy(set.others, Math.min(Math.max(Math.sqrt(area) * 1.9, width), room));
  let away = set.up ? top - 90 : frontBottom + GAP;
  for (const row of outside) {
    const h = Math.max(...row.map((i) => (i.base.height + footOf(fav, i.base)) * i.scale));
    let x = -rowWidth(row, 40) / 2;
    const middle = set.up ? away - h / 2 : away + h / 2;
    for (const i of row) {
      const w = i.base.width * i.scale;
      i.x = x + w / 2;
      i.y = middle - (footOf(fav, i.base) * i.scale) / 2 + r.range(-10, 10);
      i.deg = r.range(-3.2, 3.2);
      x += w + 40;
    }
    away += set.up ? -(h + 40) : h + 40;
  }
  // Settle it all about its own middle.
  const boxes = (items: Item[]) => items.map((i) => boundsOf(photoBox(i, fav)));
  const title: Bounds = {
    minX: t.x - t.w / 2,
    maxX: t.x + t.w / 2,
    minY: t.y - t.h / 2,
    maxY: t.y + t.h / 2,
  };
  const all = unionBounds([title, ...boxes(front), ...boxes(set.others)]) as Bounds;
  const cx = (all.minX + all.maxX) / 2;
  const cy = (all.minY + all.maxY) / 2;
  for (const i of [...front, ...set.others]) {
    i.x -= cx;
    i.y -= cy;
  }
  t.x -= cx;
  t.y -= cy;
  set.all = moved(all, -cx, -cy);
  set.front = unionBounds([moved(title, -cx, -cy), ...boxes(front)]) as Bounds;
}

/** Keeps how a set is laid out now. What comes back lays it out so again. */
function asLaid(set: PhotoSet): () => void {
  const { all, front, up, turn } = set;
  const title = { ...set.title };
  const items = [...set.heroes, ...set.company, ...set.others].map(
    (i) => [i, i.x, i.y, i.deg] as const,
  );
  return () => {
    Object.assign(set, { all, front, up, turn, title });
    for (const [i, x, y, deg] of items) Object.assign(i, { x, y, deg });
  };
}

/** What a card leaves free round the words on it, both sides together, for each unit of their size (show.css). */
const CARD = { x: 1, y: 0.74 } as const;
const cardOf = ({ w, h, size }: { w: number; h: number; size: number }) => ({
  w: w + size * CARD.x,
  h: h + size * CARD.y,
});

/** Between a title and the photos it stands beside. */
const ASIDE = 130;

/** Its lines, and the room they and the years under them take. */
function sizeOf(
  t: Pick<PhotoSet['title'], 'sub'>,
  face: Run,
  { lines, size }: { lines: string[]; size: number },
): { lines: string[]; size: number; w: number; h: number } {
  // What is under a big title is bigger too (show.css).
  const under = Math.max(1, (size * SUB) / 50);
  return {
    lines,
    size,
    w: Math.max(...lines.map((l) => runs(l, face) * size), (t.sub.length * 30 + 60) * under),
    h: lines.length * size * 1.02 + (t.sub ? (under > 1 ? 112 : 92) * under : 0),
  };
}

/**
 * A title large beside its photos, one word under another. However the photos lie, some way of breaking
 * them into rows fills the picture best with both. Null when there is no room for it.
 */
function besideThem(
  t: PhotoSet['title'],
  front: Item[],
  fav: Favorite,
  room: number,
): { rows: Item[][]; high: number } | null {
  const face = advanceOf(fav);
  const { size } = fav.titles;
  let best: { rows: Item[][]; high: number; title: ReturnType<typeof sizeOf> } | null = null;
  let score = 0;
  for (let each = 1; each <= Math.max(front.length, 1); each++) {
    const rows = rowsOf(front, each);
    const wide = Math.max(...rows.map((row) => rowWidth(row, GAP)));
    const high = rows.reduce(
      (sum, row) =>
        sum + Math.max(...row.map((i) => i.base.height * i.scale + footUnder(fav, i))) + GAP,
      -GAP,
    );
    const column = Math.min(room - wide - ASIDE, Math.max(wide * 0.95, 900), 1500);
    if (column < 520) continue;
    // No higher than the photos, or they would look lost beside it.
    let title = sizeOf(t, face, lettered(t.text, face, column, TITLE * size, 4));
    const most = Math.max(high, 620);
    if (title.h > most) {
      title = sizeOf(t, face, { lines: title.lines, size: title.size * (most / title.h) });
    }
    const fits = Math.min(1920 / (wide + ASIDE + title.w), 1080 / Math.max(high, title.h));
    // Photos as large as they can be, and words that can be read from the other end of the room.
    const worth = fits * Math.min(title.size / TITLE, size) ** 0.6;
    if (worth <= score || title.size < TITLE * 0.8) continue;
    score = worth;
    best = { rows, high, title };
  }
  if (!best) return null;
  Object.assign(t, best.title);
  return best;
}

function rowsOf(items: Item[], each: number): Item[][] {
  const rows: Item[][] = [];
  for (let i = 0; i < items.length; i += each) rows.push(items.slice(i, i + each));
  return rows.length ? rows : [[]];
}

function rowsBy(items: Item[], width: number): Item[][] {
  const rows: Item[][] = [];
  let row: Item[] = [];
  for (const i of items) {
    if (row.length && rowWidth([...row, i], 40) > width) {
      rows.push(row);
      row = [];
    }
    row.push(i);
  }
  if (row.length) rows.push(row);
  return rows;
}

function rowWidth(row: readonly Item[], gap: number): number {
  return row.reduce((s, i) => s + i.base.width * i.scale, 0) + gap * Math.max(0, row.length - 1);
}

/** A photo with its strip, as a turned box in its set. */
function photoBox(i: Item, fav: Favorite): Box {
  const foot = footUnder(fav, i);
  const a = (i.deg * Math.PI) / 180;
  return {
    x: i.x - (Math.sin(a) * foot) / 2,
    y: i.y + (Math.cos(a) * foot) / 2,
    w: i.base.width * i.scale,
    h: i.base.height * i.scale + foot,
    deg: i.deg,
  };
}

/** How a photo rises off the page while it is held: a little bigger, and up (as `.print-lift` does). */
const RAISED = { grow: 1.035, up: 6 };
/** What holds a photo down reaches past its edge: above it, and all round, in the photo's own units. */
const HELD_BY = {
  card: [0, 0],
  instant: [26, 0],
  album: [0, 6],
  pinned: [0, 6],
  plain: [0, 0],
} as const;

/** What is seen of a photo while it is held, with everything on it, so that none of it is cut off. */
function heldBox(b: Box, item: Item, fav: Favorite): Box {
  const k = item.scale;
  const [above, round] = item.node.kind === 'note' ? [0, 0] : HELD_BY[fav.prints.frame];
  // It grows about the photo's own middle, which is above the middle of photo and strip together.
  const down = (footOf(fav, item.base) / 2) * (RAISED.grow - 1) - RAISED.up - above / 2;
  const a = (b.deg * Math.PI) / 180;
  return {
    x: b.x - Math.sin(a) * down * k,
    y: b.y + Math.cos(a) * down * k,
    w: b.w * RAISED.grow + round * 2 * k,
    h: b.h * RAISED.grow + (above + round * 2) * k,
    deg: b.deg,
  };
}

// ---- What lies about it ------------------------------------------------------------------------------

const moved = (b: Bounds, dx: number, dy: number): Bounds => ({
  minX: b.minX + dx,
  maxX: b.maxX + dx,
  minY: b.minY + dy,
  maxY: b.maxY + dy,
});

// ---- The line, and the sets beside it ----------------------------------------------------------------

interface Placed {
  /** How much of the last view the name fills, 0..1. */
  share: number;
  /** How far the tightest ground falls short of the room its photos need, 0..1. */
  tight: number;
  /** How many letters each run of parts with the same favorite has. */
  shares: readonly number[];
  scale: number;
  word: PenWord;
  /** Whether the line wrote the name whole; if not, it is lettered under it. */
  written: boolean;
  /** It couldn't write any of it, and runs on in waves. */
  waves: boolean;
  start: readonly [number, number];
  curves: Cubic[];
  course: LineCourse;
  marks: LinePlan['marks'];
  ready: number;
  home: number;
  meets?: Meeting['meets'];
  leaves: { x: number; y: number; deg: number };
  acts: ActPlan[];
  /** The favorite that draws each act. */
  drawnBy: Favorite[];
  /** The ground and the line in stretches: the acts again, or one for each part in its own colors. */
  stretches: Stretch[];
  /** Which stretch each set is in. */
  stretchOf: number[];
  /** Where each set lies. */
  spots: { x: number; y: number }[];
  rests: number[];
  ground: Ground;
  /** Which of its boxes is the first of the photos'. */
  photosFrom: number;
  open: Pose;
  openTitle: { lines: string[]; x: number; y: number; size: number; deg: number };
  number: NumberAt | undefined;
  beside: BesidePlan[];
  wordEnd: number;
  /** Where along the line the name begins. */
  wordFrom: number;
  /** For a name that ends the story standing by itself: the words close under it, and how far it reaches. */
  alone: { captions: Caption[]; name: Bounds; all: Bounds; boxes: Box[] } | undefined;
}

/** Words close under the name, by their middle. */
interface Caption {
  id: 'name' | 'years';
  text: string;
  x: number;
  y: number;
  size: number;
}

/** Whether parts have colors of their own: then each has its own stretch of ground and line. */
const inParts = (fav: Favorite) =>
  (fav.ground.parts?.length ?? 0) > 1 || (fav.line.parts?.length ?? 0) > 1;

/** Whether the line ends by itself soon after the name: it leads to no finish. */
const endsFree = (fav: Favorite) => fav.line.free || fav.line.material === 'strands';
/** How far past the last letter such a line ends, and how much it climbs, at scale 1. */
const FREE_END = { x: 700, y: -300 };

/** What is known already of a size that is tried. */
interface Known {
  /** Whether it can still be chosen, when the name fills this much of the last view and the ground is so tight. */
  goesOn?: (share: number, tight: number) => boolean;
  /** How it was laid at this size before. It is that again if the letters are shared out as they were. */
  was?: Placed;
}

/** Lays it all out at this size. Null when `known` says that it won't be chosen anyway. */
function* place(
  story: Project,
  theme: Theme,
  sets: PhotoSet[],
  favs: readonly Favorite[],
  scale: number,
  known: Known = {},
): InTurns<Placed | null> {
  const name = penName(story);
  const own = name && writeWord(name.text, X_HEIGHT * scale);
  // A name we can't write in one stroke: the line runs on in waves, and the name is lettered under it.
  const word = own ?? waves(sets.length, scale);
  const firstFav = favs[0] as Favorite;

  // Out of the opening and into the first letter.
  const picture = firstFav.opening.picture
    ? firstFav.pictures[firstFav.opening.picture]
    : undefined;
  const heading = firstFav.opening.heading;
  // Threads come from outside the picture instead, with the first words between them.
  const way =
    firstFav.line.material === 'strands' && !picture
      ? meeting(word, {
          threads: threadsFor(story),
          meets: firstFav.line.meets ?? { at: 0.8, apart: 0 },
          lines: openingWords(story, firstFav),
          runs: runsIn(firstFav.titles.face),
          scale,
        })
      : undefined;
  const leaves = picture
    ? { x: -1600, y: -1550 * scale, deg: heading }
    : { x: way ? way.left - 420 : -2430, y: -760 * scale, deg: heading };
  const a = (heading * Math.PI) / 180;
  const ready = way ? 0 : firstFav.opening.ready * stoodOnSize(firstFav, scale);
  const start = way?.start ?? [leaves.x - Math.cos(a) * ready, leaves.y - Math.sin(a) * ready];
  const lead =
    way?.lead ??
    splineThrough([
      { x: leaves.x, y: leaves.y, ...(picture ? { dir: heading } : {}) },
      { x: word.start[0], y: word.start[1], dir: word.startDir },
    ]);
  const before: Cubic[] = [...(ready > 0 ? [straight(start, [leaves.x, leaves.y])] : []), ...lead];

  // Sharing the letters out: each run of parts with the same favorite in the same colors gets a few in a row, or each part
  // when it has colors of its own.
  const runs: Together[] = [];
  const oneRun = (a: Favorite, b: Favorite) => alike(a, b) && !inParts(a);
  sets.forEach((_, i) => {
    const f = favs[i] as Favorite;
    const last = runs[runs.length - 1];
    if (last && oneRun(last.favorite, f)) last.sets.push(i);
    else runs.push({ favorite: f, sets: [i] });
  });
  const whole = word.letters.filter((l) => l.char.trim());
  // Whoever left a part to the look, or has another team in it, finds just that there, however short the name is. A box
  // with a favorite for the whole story is from before, and stays as it was.
  const hands = runs.filter((r, i) => !i || !alike((runs[i - 1] as Together).favorite, r.favorite));
  const letters = story.theme.favoriteId
    ? whole
    : inPieces(whole, word.curves, hands.length, X_HEIGHT * scale);
  // More runs than letters: the part with the fewest photos goes in with the one beside it. Parts the same one draws
  // do that first, or somebody's soccer would be gone while there is a letter for each color of the party.
  const photosOf = (r: Together) =>
    r.sets.reduce((s, i) => s + (sets[i] as PhotoSet).part.prints.length, 0);
  while (runs.length > Math.max(letters.length, 1)) {
    const goesWith = (r: Together, q: Together | undefined) => q && alike(q.favorite, r.favorite);
    const same = runs.filter((r, i) => goesWith(r, runs[i - 1]) || goesWith(r, runs[i + 1]));
    // Then what was left open between two that were chosen; the story still begins and ends as the look's.
    const open = runs.filter((r, i) => ofALook(r.favorite.id) && i > 0 && i < runs.length - 1);
    const from = [same, open, runs].find((some) => some.length) as Together[];
    const few = from.reduce((a, b) => (photosOf(b) < photosOf(a) ? b : a));
    const at = runs.indexOf(few);
    const next = at === 0 || (same.length > 0 && !goesWith(few, runs[at - 1]));
    const into = runs[next ? at + 1 : at - 1] as Together;
    into.sets = [...into.sets, ...few.sets].sort((a, b) => a - b);
    runs.splice(at, 1);
    const [before, after] = [runs[at - 1], runs[at]];
    if (before && after && oneRun(before.favorite, after.favorite)) {
      before.sets.push(...after.sets);
      runs.splice(at, 1);
    }
  }
  const { shares, tight } = shareOut(
    letters.map((l) => l.right),
    // Parts lie above and below by turns, so a ground needs the room of its fuller side.
    runs.map((r) =>
      Math.max(
        ...[0, 1].map((side) =>
          r.sets
            .filter((i) => i % 2 === side)
            .reduce((s, i) => s + widthOf(sets[i] as PhotoSet) + 220, 0),
        ),
      ),
    ),
    leaves.x + 340,
    word.width + 1500,
  );

  if (known.was?.shares.every((n, i) => n === shares[i])) return known.was;

  const upTo = [...before, ...word.curves];
  const rough = layLine(start, upTo, 12, 1260 * scale);
  const endOf = (curve: number) => rough.ends[before.length + curve] as number;
  const right = word.width;
  const acts: ActPlan[] = [];
  const drawnBy: Favorite[] = [];
  const stretches: Stretch[] = [];
  let used = 0;
  runs.forEach((run, i) => {
    used += shares[i] as number;
    const last = letters[used - 1];
    const to = i === runs.length - 1 || !last ? Number.POSITIVE_INFINITY : endOf(last.to);
    const prev = stretches[stretches.length - 1];
    const span = {
      from: prev ? prev.to : 0,
      to,
      left: prev ? prev.right : null,
      right: to === Number.POSITIVE_INFINITY ? null : rough.at(to).x,
    };
    // Whoever draws one part after another does so in one go, whatever colors the look gives its parts. In another team's
    // colors it is somebody else.
    const latest = drawnBy[drawnBy.length - 1];
    if (latest && alike(latest, run.favorite)) {
      Object.assign(acts[acts.length - 1] as ActPlan, { to: span.to, right: span.right });
    } else {
      acts.push({ favorite: drawnBy.length, ...span });
      drawnBy.push(run.favorite);
    }
    const act = acts.length - 1;
    stretches.push({ favorite: act, ...span, act, part: i });
  });

  const onMap = favs.every((f) => f.ground.surface === 'map');
  const ground = new Ground(Math.max(onMap ? ON_MAP : 0, clearOf(favs)) * scale);
  for (let i = 0; i < rough.points.length; i += 8) {
    ground.points.push([rough.points[i] as number, rough.points[i + 1] as number]);
  }
  // All along them: the back of a 6 is one long stroke, and a title stood across it.
  for (const m of word.marks) ground.points.push(...alongMark(m));
  if (way) ground.points.push(...way.points);
  // The way out to the finish is kept free, and so is the opening picture.
  const out = word.curves[word.curves.length - 1] as Cubic;
  const high = Math.min(out[5], END_Y * scale) - 170 * scale;
  const low = Math.max(out[5], END_Y * scale) + (word.endDir > 8 ? 330 : 190) * scale;
  const free = endsFree(favs[favs.length - 1] as Favorite);
  const kept = free ? FREE_END.x * scale + 300 : 8000;
  ground.boxes.push({
    x: right + 120 + kept / 2,
    y: (high + low) / 2,
    w: kept,
    h: low - high,
    deg: 0,
  });
  if (picture) {
    // With what lies over the line on it, which may reach further.
    const cover = firstFav.pictures[firstFav.opening.cover ?? '']?.box ?? picture.box;
    const [minX, minY] = [0, 1].map((i) => Math.min(picture.box[i] as number, cover[i] as number));
    const [maxX, maxY] = [0, 1].map((i) =>
      Math.max(...[picture.box, cover].map((b) => (b[i] as number) + (b[i + 2] as number))),
    );
    const [bx, by] = [minX as number, minY as number];
    const [bw, bh] = [(maxX as number) - bx, (maxY as number) - by];
    const k = stoodOnSize(firstFav, scale);
    ground.boxes.push(
      turned(
        { x: (bx + bw / 2) * k, y: (by + bh / 2) * k, w: bw * 0.86 * k, h: bh * k, deg: 0 },
        leaves.x,
        leaves.y,
        heading + 90,
      ),
    );
  }

  yield;
  // Words between threads are gone when the photos come, and lie outside the last view.
  const opened = way
    ? { ...way, boxes: [], number: undefined }
    : openingView(story, firstFav, leaves, start, picture !== undefined, ground, scale);
  ground.boxes.push(...opened.boxes);
  const hold = { x: start[0], y: start[1] };
  const beside = way
    ? { things: [], boxes: [] }
    : besideFirst(firstFav, {
        pose: opened.pose,
        lean: leanOf(firstFav),
        from: hold,
        taken: [...opened.boxes, standingAt(firstFav, scale, hold, opened.pose.rotationDeg)],
        scale: standsTall(firstFav, scale) > 0 ? scale ** 0.6 : 1,
        free: (b, gap) => ground.free([b], gap),
      });
  ground.boxes.push(...beside.boxes);
  const shines = theme.motion.ending === 'dusk';
  const alone =
    (theme.motion.ending === 'lights-down' || shines) && own
      ? byItself(story, favs[favs.length - 1] as Favorite, name?.whole === true, ground, {
          from: word.start[0],
          to: right + (free ? FREE_END.x * scale : 0),
          scale,
          shines,
        })
      : undefined;
  if (alone) ground.boxes.push(...alone.boxes);
  // A name that shines at the end is read at once: photos hang above it and under it, never between letters.
  if (alone && shines) ground.boxes.push(alone.letters);
  // Half a letter is narrow, and whoever draws the other half waits by the seam all the while: nothing goes under them.
  if (letters.length > whole.length)
    for (const act of acts.slice(1)) {
      const waits = drawnBy[act.favorite] as Favorite;
      const [at, h] = [rough.at(act.from), rough.heading(act.from)];
      const beside = stepAside(waits, scale);
      ground.boxes.push(
        standingAt(waits, scale, { x: at.x - h.y * beside, y: at.y + h.x * beside }, 0),
      );
    }
  const photosFrom = ground.boxes.length;

  // The last view takes in all there is: with each part it can only get wider, and the name smaller in it.
  let everything = unionBounds([
    { minX: leaves.x, maxX: right + 2600, minY: -2350 * scale, maxY: 400 },
    ...ground.boxes.slice(1).map(boundsOf),
  ]) as Bounds;
  const share = () =>
    right /
    Math.max(
      everything.maxX - everything.minX,
      ((everything.maxY - everything.minY + 700) * STAGE.width) / STAGE.height,
    );
  const goesOn = () => known.goesOn?.(share(), tight) ?? true;

  yield;
  // Sets in order from left to right, above and below by turns.
  const spots: { x: number; y: number }[] = [];
  for (const [k, run] of runs.entries()) {
    const act = stretches[k] as Stretch;
    const lo = act.left ?? leaves.x + (picture ? 260 : 420);
    const hi = act.right ?? right + 1500;
    // Parts lie above and below by turns, so each has the room of its own side.
    const sideOf = (i: number) => run.sets.filter((q) => q % 2 === i % 2).length;
    for (const [j, i] of run.sets.entries()) {
      const set = sets[i] as PhotoSet;
      const room = Math.min(Math.max((hi - lo) / sideOf(i) - 160, 1300), 6000);
      // Not this size then. How wide its parts are is asked by the next one all the same.
      if (!goesOn()) {
        relay(set, run.favorite, i, room);
        continue;
      }
      const lay = (up: boolean) => {
        set.up = up;
        relay(set, run.favorite, i, room);
        const n = run.sets.length;
        const w = widthOf(set);
        const usual = lo + ((j + 0.5) / n) * (hi - lo);
        const ideal = n === 1 ? usual : Math.min(Math.max(usual, lo + w / 2), hi - w / 2);
        set.turn = (up ? -1 : 1) * (4.5 + ((i * 37) % 4)) * (j % 3 === 2 ? -1 : 1);
        return settle(set, run.favorite, ideal, ground, scale, act);
      };
      const usual = i % 2 === 0;
      let found = lay(usual);
      if (alone && !shines) {
        // A name by itself is as large at the end as the photos round it allow: they lie where they push
        // the last view apart least.
        const wide = (boxes: readonly Box[]) => {
          const b = unionBounds([
            alone.all,
            ...ground.boxes.slice(photosFrom).map(boundsOf),
            ...boxes.map(boundsOf),
          ]) as Bounds;
          return Math.max(b.maxX - b.minX, ((b.maxY - b.minY) * STAGE.width) / STAGE.height);
        };
        const other = lay(!usual);
        found = wide(other.boxes) < wide(found.boxes) * 0.96 ? other : lay(usual);
      }
      ground.boxes.push(...found.boxes);
      everything = unionBounds([everything, ...found.boxes.map(boundsOf)]) as Bounds;
      spots.push({ x: found.x, y: found.y });
      yield;
    }
  }
  if (!goesOn()) return null;

  // The runner waits for each part at the end of a stroke close by.
  const rests: number[] = [];
  runs.forEach((run, k) => {
    const act = stretches[k] as Stretch;
    const from = Math.max(act.from, k === 0 ? (rough.ends[before.length - 1] as number) * 0.55 : 0);
    const to = Math.min(act.to, rough.length);
    const last = to - (act.right === null ? 0 : 900);
    const strokes = rough.ends.filter((e) => e > from + 700 && e < last);
    const waits = standing(run.favorite, scale);
    run.sets.forEach((i, j) => {
      const set = sets[i] as PhotoSet;
      const spot = spots[i] as { x: number; y: number };
      const figure = new Solid(waits, set.turn - 1.5);
      const floor = rests[rests.length - 1] ?? from;
      const share =
        from + ((j + 1) / (run.sets.length + (act.right === null ? 0 : 0.35))) * (to - from);
      let choice = share;
      let score = Number.POSITIVE_INFINITY;
      let next = 0;
      for (let e = floor + 1300; e < last; e += 90) {
        // As near the photos as the line comes, at the end of a stroke if there is one.
        while ((strokes[next] as number) - e < -45) next++;
        const end = (strokes[next] as number) - e <= 45 ? strokes[next] : undefined;
        const p = rough.at(end ?? e);
        const near = Math.hypot(p.x - (spot.x + 420), (p.y - spot.y) * 0.8);
        const plain = near + Math.abs(e - share) * 0.13 + (end === undefined ? 170 : 0);
        if (plain >= score) continue;
        // But never in front of a face or a word, when there is any other place to stand.
        figure.put(p.x, p.y);
        const hides = covered(figure, ground.under(figure, photosFrom));
        const cost = plain + (hides > 0 ? 600 + hides * 3000 : 0);
        if (cost < score) {
          score = cost;
          choice = end ?? e;
        }
      }
      rests.push(Math.max(choice, floor + 300));
    });
  });

  return {
    share: share(),
    tight,
    shares,
    scale,
    word,
    written: own !== null && name?.whole === true,
    waves: own === null,
    start,
    curves: upTo,
    course: rough,
    marks: word.marks.map((m) => ({ start: m.start, curves: m.curves, at: endOf(m.after) })),
    ready,
    home: way?.home ?? ready * firstFav.opening.waitsAt,
    ...(way && way.meets.apart > 0 ? { meets: way.meets } : {}),
    leaves,
    acts,
    drawnBy,
    stretches,
    stretchOf: sets.map((_, i) => runs.findIndex((r) => r.sets.includes(i))),
    spots,
    rests,
    ground,
    photosFrom,
    open: opened.pose,
    openTitle: opened.title,
    number: opened.number,
    beside: beside.things,
    wordEnd: right,
    wordFrom: rough.ends[before.length - 1] as number,
    alone,
  };
}

/** How much of the last picture the name fills when it stands by itself, across or from top to bottom. */
const ALONE = { across: 0.7, high: 0.6 };
/** The camera steps back this far at most to have the photos in the last picture with it. */
const STEP_BACK = 0.72;

/**
 * The name standing by itself at the end, whatever lies round it, and what is written close under its
 * right side, where the last letters leave room. `ground` has the name on it as points.
 */
function byItself(
  story: Project,
  fav: Favorite,
  whole: boolean,
  ground: Ground,
  at: { from: number; to: number; scale: number; shines: boolean },
): { captions: Caption[]; name: Bounds; all: Bounds; boxes: Box[]; letters: Box } {
  const edge = clearOf([fav]) * at.scale;
  const points = ground.points.filter(([x]) => x >= at.from - edge * 4 && x <= at.to);
  const ys = points.map((p) => p[1]);
  const box: Bounds = {
    minX: Math.min(at.from, ...points.map((p) => p[0])) - edge,
    maxX: at.to + edge,
    minY: Math.min(...ys) - edge,
    maxY: Math.max(...ys) + edge,
  };
  const wide = Math.max(
    (box.maxX - box.minX) / ALONE.across,
    ((box.maxY - box.minY) / ALONE.high) * (STAGE.width / STAGE.height),
  );
  const { face } = fav.titles;
  const captions: Caption[] = [];
  const boxes: Box[] = [];
  let all = box;
  for (const [id, text, share] of [
    ['name', whole ? '' : revealWord(story).trim(), 0.052],
    // With photos all round, the years are no larger than a photo is.
    ['years', yearsUnder(story) ?? '', at.shines ? 0.04 : 0.062],
  ] as const) {
    if (!text) continue;
    const size = Math.min(wide * share, (wide * 0.62) / runs(text, face));
    const w = runs(text, face) * size;
    const x = Math.max(box.maxX - w / 2, box.minX + w / 2);
    // Under the letters it stands beneath, not under a tail further along.
    const over = points.filter((p) => Math.abs(p[0] - x) < w / 2 + edge).map((p) => p[1]);
    const top = captions.length ? all.maxY : Math.max(...over, 0) + edge;
    const y = top + size * 0.75;
    captions.push({ id, text, x, y, size });
    // With air round it: no photo comes close.
    boxes.push({ x, y, w: w + size * 2.4, h: size * 2.2, deg: 0 });
    const mine = { minX: x - w / 2, maxX: x + w / 2, minY: top, maxY: y + size * 0.6 };
    all = unionBounds([all, mine]) as Bounds;
  }
  // The letters stand on 0; what hangs under it, such as the loop of a J, keeps its own room.
  const letters: Box = {
    x: (box.minX + box.maxX) / 2,
    y: box.minY / 2,
    w: box.maxX - box.minX,
    h: -box.minY,
    deg: 0,
  };
  return { captions, name: box, all, boxes, letters };
}

/**
 * The view of a name by itself, with all that goes with it, such as the words under it. The photos round it
 * are in the picture too, all of them and whole, or none of them is: `nameOnly`.
 */
function aloneView(
  name: Bounds,
  all: Bounds,
  photos: readonly [number, number][],
  lean: Lean,
): { pose: Pose; nameOnly: boolean } {
  const points = (b: Bounds): [number, number][] => [
    [b.minX, b.minY],
    [b.maxX, b.minY],
    [b.minX, b.maxY],
    [b.maxX, b.maxY],
  ];
  // Taller by so much, it may fill as much of the picture from top to bottom as it does across.
  const more = ((ALONE.across / ALONE.high - 1) * (name.maxY - name.minY)) / 2;
  const tall = { ...name, minY: name.minY - more, maxY: name.maxY + more };
  const near = fitPoints(points(tall), STAGE, ALONE.across, 0, lean);
  const whole = fitPoints(points(all), STAGE, 0.9, 0, lean);
  const back = Math.min(1, near.zoom / whole.zoom);
  const pose = back < 1 ? fitPoints(points(all), STAGE, 0.9 * back, 0, lean) : whole;
  // Balloons come to lie along the bottom of the picture, or paper does: a little more room there.
  const foot = Math.max(all.maxY, ...photos.map((q) => q[1]));
  const head = Math.min(all.minY, ...photos.map((q) => q[1]));
  const everything = [
    ...points(all),
    ...photos,
    [(all.minX + all.maxX) / 2, foot + (foot - head) * 0.07] as [number, number],
  ];
  const wide = fitPoints(everything, STAGE, 0.9, 0, lean);
  if (wide.zoom < pose.zoom * STEP_BACK) return { pose, nameOnly: true };
  // No closer than the name by itself would be.
  const less = Math.min(1, pose.zoom / wide.zoom);
  return {
    pose: less < 1 ? fitPoints(everything, STAGE, 0.9 * less, 0, lean) : wide,
    nameOnly: false,
  };
}

const widthOf = (s: PhotoSet) => s.all.maxX - s.all.minX;

/** Points all along a mark: a dot, a crossbar, the back of a 6. */
function alongMark({ start, curves }: PenMark): [number, number][] {
  const out: [number, number][] = [[start[0], start[1]]];
  let [x, y] = start;
  for (const [ax, ay, bx, by, ex, ey] of curves) {
    for (let i = 1; i <= 8; i++) {
      const [u, v] = [i / 8, 1 - i / 8];
      const [p, q, r, s] = [v ** 3, 3 * v * v * u, 3 * v * u * u, u ** 3];
      out.push([p * x + q * ax + r * bx + s * ex, p * y + q * ay + r * by + s * ey]);
    }
    [x, y] = [ex, ey];
  }
  return out;
}

const straight = (a: readonly [number, number], b: readonly [number, number]): Cubic => [
  a[0] + (b[0] - a[0]) / 3,
  a[1] + (b[1] - a[1]) / 3,
  a[0] + ((b[0] - a[0]) * 2) / 3,
  a[1] + ((b[1] - a[1]) * 2) / 3,
  b[0],
  b[1],
];

/** Parts of the life one after the other that are drawn in one go, and which ones. */
interface Together {
  favorite: Favorite;
  sets: number[];
}

/** A letter is cut only where its two pieces lie beside each other: less of its width than this is on the other's side. */
const OVER = 0.4;
/** And only where either piece is about as wide as an l, which has just enough room for a title: in heights of an x. */
const PIECE = 0.45;

/**
 * The letters as they are shared out. A name shorter than all who draw it has some of them cut in two, the ones that
 * come apart best first: between the humps of an m. Where none does any more, there are fewer than `wanted`.
 */
function inPieces(
  letters: readonly PenLetter[],
  curves: readonly Cubic[],
  wanted: number,
  high: number,
): readonly PenLetter[] {
  const out = [...letters];
  /** From where to where these curves go, near enough: by their ends and the points that pull them. */
  const spread = (from: number, to: number) => {
    const xs = curves.slice(from, to + 1).flatMap((c) => [c[0], c[2], c[4]]);
    return [Math.min(...xs), Math.max(...xs)] as const;
  };
  const wideOf = (l: PenLetter) => spread(l.from, l.to)[1] - spread(l.from, l.to)[0];
  while (out.length < wanted) {
    const widest = Math.max(...out.map(wideOf));
    let best: { at: number; curve: number; x: number; cost: number } | undefined;
    for (const [at, l] of out.entries()) {
      const [left, right] = spread(l.from, l.to);
      const wide = right - left;
      for (let curve = l.from; curve < l.to; curve++) {
        const x = (curves[curve] as Cubic)[4];
        const over = Math.max(0, spread(l.from, curve)[1] - spread(curve + 1, l.to)[0]) / wide;
        // Its ground goes from where the letter before it ends to where it ends itself.
        const less = Math.min(x - (out[at - 1]?.right ?? left), l.right - x);
        if (less < PIECE * high || over > OVER) continue;
        // A wide letter rather than a narrow one, and through its middle.
        const cost = over + Math.abs(x - (left + right) / 2) / wide - wide / widest;
        if (!best || cost < best.cost) best = { at, curve, x, cost };
      }
    }
    if (!best) break;
    const { at, curve, x } = best;
    const l = out[at] as PenLetter;
    out.splice(at, 1, { ...l, to: curve, right: x }, { ...l, from: curve + 1, left: x });
  }
  return out;
}

/**
 * Shares the letters out in order, at least one each, so that every ground has the room its photos
 * need and none has far more than its share. `rights` is where each letter ends.
 */
function shareOut(
  rights: readonly number[],
  needs: readonly number[],
  leftEdge: number,
  rightEdge: number,
): { shares: number[]; tight: number } {
  const all = needs.reduce((s, n) => s + n, 0) || 1;
  let best: number[] = [];
  let least = Number.POSITIVE_INFINITY;
  let tight = 0;
  const go = (
    run: number,
    given: number,
    from: number,
    cost: number,
    short: number,
    out: number[],
  ) => {
    if (cost >= least) return;
    if (run === needs.length) {
      least = cost;
      best = out;
      tight = short;
      return;
    }
    const need = needs[run] as number;
    const last = run === needs.length - 1;
    const most = rights.length - (needs.length - 1 - run);
    for (
      let upTo = last ? Math.max(rights.length, given) : given + 1;
      upTo <= Math.max(most, given);
      upTo++
    ) {
      const to = last ? rightEdge : (rights[upTo - 1] as number);
      const lacks = Math.max(0, 1 - (to - from) / Math.max(need, 1));
      const even = (to - from) / (rightEdge - leftEdge) - need / all;
      const more = lacks ** 2 * 8 + even ** 2;
      go(run + 1, upTo, to, cost + more, Math.max(short, lacks), [...out, upTo - given]);
    }
  };
  go(0, 0, leftEdge, 0, 0, []);
  return { shares: best, tight };
}

/** The nearest free place for a set, and what lies there then: close to the line, near where it belongs. */
function settle(
  set: PhotoSet,
  fav: Favorite,
  ideal: number,
  ground: Ground,
  scale: number,
  act: ActPlan,
): { x: number; y: number; boxes: Box[] } {
  const t = set.title;
  const boxes: Box[] = [
    { x: t.x, y: t.y, w: t.w, h: t.h, deg: 0 },
    ...[...set.heroes, ...set.company, ...set.others].map((i) => photoBox(i, fav)),
  ];
  const solids = boxes.map((b) => new Solid(b, set.turn));
  const half = widthOf(set) / 2;
  let best = { x: ideal, y: set.up ? -9000 : 9000 };
  let score = Number.POSITIVE_INFINITY;
  for (const dx of [0, -180, 180, -360, 360, -560, 560, -800, 800, -1100, 1100, -1600, 1600]) {
    const x = ideal + dx;
    // It keeps to its own ground as well as it can.
    const left = Math.max(0, (act.left ?? Number.NEGATIVE_INFINITY) + 60 - (x - half));
    const right = Math.max(0, x + half - ((act.right ?? Number.POSITIVE_INFINITY) - 60));
    // Of words on the left of their photos more is lost across two colors than of a photo.
    const over = t.beside ? left * 3 + right * 0.6 : left + right;
    // From close to the letters outwards, until nothing is in the way.
    const h = set.all.maxY - set.all.minY;
    const from = set.up ? -X_HEIGHT * 0.9 * scale - h / 2 : 200 * scale + h / 2;
    for (let k = 0; k < 160; k++) {
      const y = from + (set.up ? -1 : 1) * k * 45;
      const cost = k * 45 + Math.abs(dx) * 0.55 + over * 3;
      if (cost >= score) break;
      if (!ground.hasRoom(solids, x, y)) continue;
      best = { x, y };
      score = cost;
      break;
    }
  }
  return { ...best, boxes: boxes.map((b) => turned(b, best.x, best.y, set.turn)) };
}

/** Long easy waves, for a name that can't be written in one stroke. */
function waves(count: number, scale: number): PenWord {
  const n = Math.max(4, count * 2);
  const k = X_HEIGHT * scale;
  const pts = Array.from({ length: n + 1 }, (_, i) => ({
    x: i * 1150 * scale,
    y: i % 2 ? -k * 0.15 : -k * 1.15,
    dir: 0,
  }));
  const curves = splineThrough(pts);
  return {
    start: [pts[0]?.x ?? 0, pts[0]?.y ?? 0],
    startDir: 0,
    endDir: 0,
    curves,
    marks: [],
    letters: curves.map((_, i) => ({
      char: '~',
      from: i,
      to: i,
      left: i * 1150 * scale,
      right: (i + 1) * 1150 * scale,
    })),
    width: n * 1150 * scale,
  };
}

// ---- The first view ------------------------------------------------------------------------------------

const ONES = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** 18 is "Eighteen", 42 "Forty-two". */
export function numberWord(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 99) return String(n);
  const w =
    n < 20 ? (ONES[n] as string) : `${TENS[Math.floor(n / 10)]}${n % 10 ? `-${ONES[n % 10]}` : ''}`;
  return w[0]?.toUpperCase() + w.slice(1);
}

/** How far one that leans, such as a pencil, reaches from its tip: to the right, and up. */
function leansOut(fav: Favorite, scale: number): { right: number; up: number } {
  const { shape, size } = fav.runner;
  if (shape.kind !== 'thing' || shape.turns !== 'leans') return { right: 0, up: 0 };
  const [left, top, w, h] = (fav.pictures[shape.picture] as Favorite['pictures'][string]).box;
  const k = (size * scale ** 0.6) / Math.max(w, h);
  const a = (shape.lean * Math.PI) / 180;
  const far = [
    [left, top],
    [left + w, top],
    [left + w, top + h],
    [left, top + h],
  ].map(([x, y]) => {
    const [dx, dy] = [(x as number) - shape.tip[0], (y as number) - shape.tip[1]];
    return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)] as const;
  });
  return {
    right: Math.max(0, ...far.map((q) => q[0])) * k,
    up: Math.max(0, ...far.map((q) => -q[1])) * k,
  };
}

/** How far the runner reaches from the line: up, for one drawn standing, or behind it. A big story is
 * drawn heavier, and the runner grows with it. */
function standsTall(fav: Favorite, scale: number): number {
  const { shape, size } = fav.runner;
  if (shape.kind !== 'thing' || shape.turns === 'leans') return 0;
  const [left, top, w, h] = (fav.pictures[shape.picture] as Favorite['pictures'][string]).box;
  const reach = shape.turns === 'points' ? shape.tip[0] - left : shape.tip[1] - top;
  return (reach * size * scale ** 0.6 * 1.15) / Math.max(w, h);
}

/** How far beside the line whoever draws next waits for it, seen the way it goes: on its left. */
export const stepAside = ({ runner }: Favorite, scale: number): number =>
  -(runner.size * 0.62 + 130) * scale ** 0.6;

/** So much of the line somebody with joints needs before the end, such as to gallop up to the last fence. */
function runUpOf(fav: Favorite, scale: number): number {
  const { shape, size } = fav.runner;
  if (shape.kind !== 'thing' || !shape.person?.runUp) return 0;
  const [, , w, h] = (fav.pictures[shape.picture] as Favorite['pictures'][string]).box;
  return (shape.person.runUp * size * scale ** 0.6) / Math.max(w, h);
}

/**
 * The room the runner takes as it waits at a place on the line. Whoever stands does so upright on the
 * picture, and a part is looked at with the camera turned as the part is.
 */
const standingAt = (fav: Favorite, scale: number, at: { x: number; y: number }, turn: number) =>
  turned(standing(fav, scale), at.x, at.y, turn - 1.5);

/** The same about that place, and not turned yet. */
function standing(fav: Favorite, scale: number): Box {
  const { shape, size } = fav.runner;
  const big = shape.kind === 'none' ? 0 : size * scale ** 0.6;
  let b: Bounds = { minX: -big / 2, maxX: big / 2, minY: -big / 2, maxY: big / 2 };
  if (shape.kind === 'thing') {
    const [left, top, w, h] = (fav.pictures[shape.picture] as Favorite['pictures'][string]).box;
    const k = big / Math.max(w, h);
    const a = shape.turns === 'leans' ? (shape.lean * Math.PI) / 180 : 0;
    const far = [
      [left, top],
      [left + w, top],
      [left + w, top + h],
      [left, top + h],
    ].map(([x, y]) => {
      const [dx, dy] = [(x as number) - shape.tip[0], (y as number) - shape.tip[1]];
      return [
        (dx * Math.cos(a) - dy * Math.sin(a)) * k,
        (dx * Math.sin(a) + dy * Math.cos(a)) * k * 1.15,
      ] as const;
    });
    const xs = far.map((q) => q[0]);
    const ys = far.map((q) => q[1]);
    // It may look either way.
    const side = shape.turns === 'leans' ? 0 : Math.max(-Math.min(...xs), Math.max(...xs));
    b = {
      minX: side ? -side : Math.min(...xs),
      maxX: side || Math.max(...xs),
      minY: Math.min(...ys),
      maxY: Math.max(...ys),
    };
  }
  return {
    x: (b.minX + b.maxX) / 2,
    y: (b.minY + b.maxY) / 2,
    w: b.maxX - b.minX,
    h: b.maxY - b.minY,
    deg: 0,
  };
}

/** How much of a figure lies over the boxes it touches, 0..1: it is thinner than the box around it. */
function covered({ x, y, w, h, deg }: Solid, near: readonly Solid[]): number {
  if (!near.length) return 0;
  let over = 0;
  for (const across of [-0.32, 0, 0.32]) {
    for (let up = -0.47; up < 0.48; up += 0.094) {
      const q = turned({ x: across * w, y: up * h, w: 0, h: 0, deg: 0 }, x, y, deg);
      if (near.some((b) => b.near(q.x, q.y, 12))) over++;
    }
  }
  return over / 33;
}

/**
 * How large the opening's picture is drawn: what someone stands on grows as they do, and one with its own
 * view as the line does, so that the line fits it in a big story too.
 */
function stoodOnSize(fav: Favorite, scale: number): number {
  if (fav.opening.view) return scale ** 0.6;
  return fav.opening.ready === 0 && standsTall(fav, scale) > 0 ? scale ** 0.6 : 1;
}

function openingView(
  story: Project,
  fav: Favorite,
  leaves: { x: number; y: number },
  start: readonly [number, number],
  pictured: boolean,
  ground: Ground,
  scale: number,
): { pose: Pose; title: Placed['openTitle']; boxes: Box[]; number?: NumberAt } {
  const lines = openingWords(story, fav);
  const years = yearsTold(story) ?? 0;
  if (fav.opening.kind === 'numbers') {
    return numbersView(years > 0 ? String(years) : '', lines, fav, leaves, ground);
  }
  const reach = standsTall(fav, scale);
  // With a picture the view lies along it, close on the strings; without one, or with one that someone
  // only stands on, it is the runner that is framed.
  // Leaning a little, it leaves the corner where the words go open.
  const picture = pictured && (fav.opening.ready > 0 || reach === 0);
  const over = fav.opening.side === 'over';
  const deg = picture ? fav.opening.heading + (over ? -13 : 13) : -6;
  // Someone who stands tall is seen whole, so the view opens out and sits higher.
  const tall = picture ? 0 : reach;
  const { view } = fav.opening;
  const k = stoodOnSize(fav, scale);
  const wide = picture ? (view?.wide ?? 2050) * k : 1760 + Math.max(0, tall - 280) * 1.7;
  const half = (wide * STAGE.height) / STAGE.width / 2;
  const a = (deg * Math.PI) / 180;
  const at = (x: number, y: number, from: { x: number; y: number }) => ({
    x: from.x + x * Math.cos(a) - y * Math.sin(a),
    y: from.y + x * Math.sin(a) + y * Math.cos(a),
  });
  const up = (fav.opening.heading * Math.PI) / 180;
  const waits = fav.opening.ready * k * fav.opening.waitsAt;
  const hold = picture
    ? { x: start[0] + Math.cos(up) * waits, y: start[1] + Math.sin(up) * waits }
    : { x: leaves.x, y: leaves.y };
  const longest = Math.max(1, ...lines.map((l) => l.length));
  // The words grow with the view, as far as the room under the runner lets them.
  const grow = wide / (picture ? 2050 : 1760);
  const room = 2 * half - Math.max(half - 215, tall + 60);
  const size = Math.min(
    (picture ? 180 : 205) * grow,
    (1040 * grow) / (longest * ADVANCE[fav.titles.face]),
    picture ? 180 * grow : (room - 235) / Math.max(lines.length, 1),
  );
  const w = longest * ADVANCE[fav.titles.face] * size;
  const h = lines.length * size;
  // What stands or lies there already, from where the runner waits: words never run over it.
  const taken: Bounds[] = [];
  const stoodOn = pictured && !picture && fav.opening.picture;
  if (stoodOn) {
    const [bx, by, bw, bh] = (fav.pictures[stoodOn] as Favorite['pictures'][string]).box;
    taken.push(
      boundsOf(
        turned(
          { x: (bx + bw / 2) * k, y: (by + bh / 2) * k, w: bw * k, h: bh * k, deg: 0 },
          0,
          0,
          fav.opening.heading + 90 - deg,
        ),
      ),
    );
  }
  const leaning = leansOut(fav, scale);
  if (!picture && leaning.right > 0) {
    taken.push({ minX: 0, maxX: leaning.right, minY: -leaning.up, maxY: 0 });
  }
  // The words go under the line, or over it when it runs down that way.
  const views = (picture ? [over ? -1 : 1] : [1, -1]).map((side) => {
    const low = Math.max(-215 * side, tall + 60 - half);
    // A picture that says what is in the middle of the view is seen just so.
    const middle = !picture
      ? at((430 * wide) / 1760, -low, hold)
      : view
        ? {
            x: leaves.x - (view.at[0] * Math.sin(up) + view.at[1] * Math.cos(up)) * k,
            y: leaves.y + (view.at[0] * Math.cos(up) - view.at[1] * Math.sin(up)) * k,
          }
        : at(616 * grow, -34 * grow * side, hold);
    // Short words are written large, so they sit nearer the middle to stay on the picture whole.
    const down = Math.min(330 * grow, half - 110 * grow - h / 2);
    if (picture) {
      const spot = at(330 * grow, down * side, middle);
      return { middle, spot, size, box: { x: spot.x, y: spot.y, w, h, deg } };
    }
    // Beside what is there, and no wider than the picture has room for.
    const x = (430 * wide) / 1760;
    // Beside a circle or a mat they go low in the corner, clear of the line as it leaves.
    // Not at the very foot of it, where the tail of a "g" would touch the edge.
    const middling = Math.min(room / 2 + 30, room - 115 - h / 2);
    const y = stoodOn && side > 0 ? half - low - 80 * grow - h / 2 : middling * side;
    // Capitals side by side run a little narrower than the room allowed for them.
    const across = fav.titles.face === 'block' ? w * 0.87 : w;
    let left = x + 205 * grow - across / 2;
    for (const o of taken) {
      if (y - h / 2 < o.maxY + 30 && y + h / 2 > o.minY - 30 && left < o.maxX) left = o.maxX + 55;
    }
    // Clear of the edge, too: many TVs cut a little off all round, and wide letters need the room.
    const fits = Math.min(1, (x + wide / 2 - 105 * grow - left) / (across * 1.05));
    const spot = at(left + (across * fits) / 2, y, hold);
    return {
      middle,
      spot,
      size: size * fits,
      box: { x: spot.x, y: spot.y, w: w * fits, h: h * fits, deg },
    };
  });
  // On the picture they stand on, they are always seen whole: that view looks down, not up.
  const chosen = ((stoodOn ? undefined : views.find((v) => ground.free([v.box], 20))) ??
    views[0]) as (typeof views)[number];
  const { middle, spot, box } = chosen;
  return {
    pose: { x: middle.x, y: middle.y, zoom: STAGE.width / wide, rotationDeg: deg },
    title: { lines, x: spot.x, y: spot.y, size: chosen.size, deg },
    boxes: [box],
  };
}

/** A foil figure, for one 1 high: half as wide as the foil is, and the room between two of them. */
const FOIL = { girth: 0.128, apart: 0.295 };

/** How wide a number runs, for one 1 high. */
function figures(text: string): number {
  const { girth, apart } = FOIL;
  return (writeNumber(text, 1 - girth * 2, apart)?.width ?? 0) + girth * 2;
}

/**
 * The first view with their age in it: large figures, the words beside them, and the line leaving below.
 * When nobody knows how old they are, the words fill it by themselves.
 */
function numbersView(
  text: string,
  lines: string[],
  fav: Favorite,
  leaves: { x: number; y: number },
  ground: Ground,
): ReturnType<typeof openingView> {
  const wide = 1760;
  const high = (wide * STAGE.height) / STAGE.width;
  const room = wide * 0.84;
  const beside = text ? wide * 0.05 : 0;
  const longest = Math.max(...lines.map((l) => runs(l, fav.titles.face)), 0.1);
  const tall = Math.min(high * 0.68, (room * 0.56) / Math.max(figures(text), 0.1));
  const across = text ? figures(text) * tall : 0;
  const size = Math.min(
    text ? 205 : 330,
    (text ? room - across - beside : room * 0.8) / longest,
    (tall * 0.8) / Math.max(lines.length, 1),
  );
  const w = longest * size;
  const left = -(across + beside + w) / 2;
  const views = [0.02, 0.24, 0.47].map((x) => {
    // The line sets off under the words or, when it climbs through them, from further to the right.
    const middle = { x: leaves.x - x * wide, y: leaves.y - high * 0.42 };
    const y = middle.y - high * 0.06;
    const number: Box = { x: middle.x + left + across / 2, y, w: across, h: tall, deg: 0 };
    const at = middle.x + left + across + beside + w / 2;
    const words: Box = { x: at, y, w, h: lines.length * size, deg: 0 };
    return { middle, number, words };
  });
  const chosen = (views.find((v) => ground.free(text ? [v.number, v.words] : [v.words], 20)) ??
    views[views.length - 1]) as (typeof views)[number];
  const { middle, number, words } = chosen;
  return {
    pose: { ...middle, zoom: STAGE.width / wide, rotationDeg: 0 },
    title: { lines, x: words.x, y: words.y, size, deg: 0 },
    ...(text ? { number: { text, x: number.x, y: number.y, height: tall, rotationDeg: 0 } } : {}),
    boxes: text ? [number, words] : [words],
  };
}

// ---- Putting it all together ----------------------------------------------------------------------------

function* finish(
  story: Project,
  theme: Theme,
  told: readonly Part[],
  sets: readonly PhotoSet[],
  p: Placed,
  closing: Item | undefined,
  visited: ReadonlyMap<string, Stop>,
  groupStop: ReadonlyMap<string, Stop>,
  sizes: (n: Node) => Size,
  box: Project,
): InTurns<Keepsake> {
  const assets = new Map(story.assets.map((a) => [a.id, a]));
  const quiet = theme.world.light === 'soft';
  const favorites = p.drawnBy;
  const stretches = p.stretches.map((q) => ({ ...q }));
  const stretchOf = (setIndex: number) => stretches[p.stretchOf[setIndex] as number] as Stretch;
  const actOf = (setIndex: number) => stretchOf(setIndex).act;
  const favs = sets.map((_, i) => favorites[actOf(i)] as Favorite);
  const acts = p.acts.map((a) => ({ ...a }));
  const lastFav = favorites[favorites.length - 1] as Favorite;

  const lean = leanOf(favs[0] as Favorite);
  // Every photo's place in the world.
  const places = new Map<string, Transform>();
  const lands: LinePlan['lands'] = [];
  const titles: TitlePlan[] = [];
  const stamps: StampPlan[] = [];
  const framing: LinePlan['framing'] = [];
  const rests: LinePlan['rests'] = [];
  const stops: Stop[] = [];
  const stopChapters = new Map<string, string>();
  const hold = (sec: number) => sec * theme.motion.hold;
  const flight = (sec: number) => sec * theme.motion.flight;
  const stop = (
    id: string,
    pose: Pose,
    s: number,
    holdSec: number,
    transitionSec: number,
    target?: Stop['target'],
    easing: Stop['easing'] = 'gentle',
  ) => {
    stops.push({ id, target: target ?? { kind: 'pose', pose }, holdSec, transitionSec, easing });
    framing.push([id, pose]);
    rests.push([id, s]);
  };

  stop('k-open', p.open, p.home, hold(3.4), 0);
  if (p.openTitle.lines.length) {
    titles.push({
      id: 'opening',
      act: 0,
      kind: 'opening',
      lines: p.openTitle.lines,
      x: p.openTitle.x,
      y: p.openTitle.y,
      size: p.openTitle.size,
      rotationDeg: p.openTitle.deg,
      stop: 'k-open',
    });
  }

  const photoStop = (
    item: Item,
    box: Box,
    s: number,
    n: number,
    fav: Favorite,
    /** Seconds on the way, when it isn't as long as usual. */
    way?: number,
  ) => {
    const own = visited.get(item.node.id);
    // The whole photo, never cropped: now close, now with room around it.
    const close = [0.92, 0.83, 0.945, 0.87][n % 4] as number;
    const seen = heldBox(box, item, fav);
    const zoom = Math.min((STAGE.height * close) / seen.h, (STAGE.width * close) / seen.w);
    stop(
      `k-${item.node.id}`,
      { x: seen.x, y: seen.y, zoom, rotationDeg: box.deg },
      s,
      hold(own?.holdSec ?? 3.4),
      flight(way ?? Math.max((own?.transitionSec ?? 1.6) * 0.86, 1.25)),
      { kind: 'node', nodeId: item.node.id },
      own?.easing ?? 'gentle',
    );
  };

  const nests: NestPlan[] = [];
  /** Drawings with photos inside: they lie among the photos, and not in the gaps around them. */
  const nestDrawings: DrawingPlan[] = [];
  /** From when each is there, by its first photo. */
  const comesAfter = new Map<string, number>();
  /** Up to a thing, into it, from photo to photo in there, and out again once. Gives all its stops. */
  const goInside = (
    nest: Laid & Nest,
    box: Box,
    s: number,
    set: number,
    fav: Favorite,
    there: string,
  ): string[] => {
    const a = (box.deg * Math.PI) / 180;
    const x = box.x + Math.cos(a) * nest.at.x - Math.sin(a) * nest.at.y;
    const y = box.y + Math.sin(a) * nest.at.x + Math.cos(a) * nest.at.y;
    const first = nest.photos[0]?.id as string;
    const ids = [`k-to-${first}`, ...nest.photos.map((n) => `k-${n.id}`), `k-from-${first}`];
    const whole = Math.min(STAGE.height / box.h, STAGE.width / box.w);
    // The thing itself, with what is in it in the middle: from there the camera goes straight in.
    const view: Pose = {
      x: box.x + (x - box.x) * 0.5,
      y: box.y + (y - box.y) * 0.5,
      zoom: whole * 0.74,
      rotationDeg: box.deg,
    };
    stop(ids[0] as string, view, s, hold(0.6), flight(1.6));
    nest.photos.forEach((node, n) => {
      const q = nest.laid[n] as (typeof nest.laid)[number];
      const base = sizes(node);
      const scale = q.scale * nest.scale;
      const deg = box.deg + q.deg;
      const at = {
        x: x + (Math.cos(a) * q.x - Math.sin(a) * q.y) * nest.scale,
        y: y + (Math.sin(a) * q.x + Math.cos(a) * q.y) * nest.scale,
      };
      places.set(node.id, { ...at, scale, rotationDeg: deg });
      lands.push([node.id, { stop: there, after: -20 }]);
      const item: Item = { node, base, scale, x: at.x, y: at.y, deg };
      photoStop(item, photoBox(item, fav), s, set + n, fav, n ? undefined : 3);
    });
    stop(ids[ids.length - 1] as string, view, s, hold(0.8), flight(2.8));
    nests.push({
      act: actOf(set),
      stretch: p.stretchOf[set] as number,
      kind: nest.thing.kind,
      ...(nest.thing.name ? { name: nest.thing.name } : {}),
      x: box.x,
      y: box.y,
      unit: nest.unit,
      rotationDeg: box.deg,
      inside: { x, y, w: nest.w, h: nest.h, scale: nest.scale },
      photos: nest.photos.map((n) => n.id),
      stop: there,
      after: comesAfter.get(first) ?? 0,
      from: ids[0] as string,
    });
    return ids;
  };

  // Growing up in seconds, just before the quiet last part; in a story of one part, at its end.
  let growing: ReturnType<Growing['at']> | undefined;
  let grownAt: Box | undefined;
  const growUp = (after: number) => {
    const fav = favs[after] as Favorite;
    const scale = GROWN * p.scale ** 0.4;
    const grown = growingUpIn(box, scale, (base) => footOf(fav, base));
    if (!grown) return;
    const from = p.rests[after] as number;
    const to = p.rests[after + 1] ?? p.course.length;
    const place = roomFor(grown, p, after, fav, from, to);
    growing = grown.at(place);
    grownAt = { x: place.x, y: place.y, w: grown.width, h: grown.height, deg: place.rotationDeg };
    const seen = { minX: -grown.width / 2, maxX: grown.width / 2 };
    const front = { ...seen, minY: -grown.height / 2, maxY: grown.height / 2 };
    const view = viewOf(front, place, place.rotationDeg, 0.9, lean);
    stop(growing.plan.stop, view, place.rest, 3, flight(2.4), undefined, 'drift');
    stopChapters.set(growing.plan.stop, (sets[after] as PhotoSet).part.chapter.id);
  };

  sets.forEach((set, i) => {
    if (i > 0 && i === sets.length - 1) growUp(i - 1);
    const fav = favs[i] as Favorite;
    const spot = p.spots[i] as { x: number; y: number };
    const s = p.rests[i] as number;
    const id = `k-${set.part.chapter.id}`;
    stopChapters.set(id, set.part.chapter.id);
    const shown = [...set.heroes, ...set.company];
    const byDate = new Map(set.part.prints.map((n, k) => [n.id, k]));
    const lay = (item: Item, after: number) => {
      if (item.nest) {
        const { thing } = item.nest;
        comesAfter.set(item.nest.photos[0]?.id as string, after);
        if (thing.kind !== 'drawing') return;
        const { x, y, deg } = turned(photoBox(item, fav), spot.x, spot.y, set.turn);
        const size = item.base.width;
        const name = thing.name as string;
        nestDrawings.push({
          act: actOf(i),
          name,
          x,
          y,
          size,
          rotationDeg: deg,
          stop: id,
          after,
          still: true,
        });
        return;
      }
      const b = turned(
        { x: item.x, y: item.y, w: 0, h: 0, deg: item.deg },
        spot.x,
        spot.y,
        set.turn,
      );
      places.set(item.node.id, { x: b.x, y: b.y, scale: item.scale, rotationDeg: b.deg });
      lands.push([item.node.id, { stop: id, after }]);
    };
    [...shown]
      .sort((a, b) => (byDate.get(a.node.id) ?? 0) - (byDate.get(b.node.id) ?? 0))
      .forEach((item, k) => {
        lay(item, -1.05 + k * 0.2);
      });
    set.others.forEach((item, k) => {
      lay(item, -1.5 + (k / Math.max(set.others.length, 1)) * 1.7);
    });

    const own = groupStop.get(set.part.chapter.groupId);
    // On a map whoever draws the line is seen beside every part, with the way it came.
    const front =
      fav.ground.surface === 'map'
        ? withRunner(set.front, spot, set.turn, p.course.at(s), fav.runner.size * p.scale ** 0.6)
        : set.front;
    const view = viewOf(front, spot, set.turn, 0.9, lean);
    stop(
      id,
      view,
      s,
      hold(Math.min(own?.holdSec ?? 3.2, 2.3)),
      flight(own?.transitionSec ?? 2.6),
      undefined,
      'gentle',
    );
    const inked = set.stamp ? STAMP.w : 0;
    const t = turned(
      { x: set.title.x + inked / 2, y: set.title.y, w: 0, h: 0, deg: 0 },
      spot.x,
      spot.y,
      set.turn,
    );
    if (set.stamp) {
      const left = set.title.x - set.title.w / 2 + STAMP.w - STAMP.r * 1.2;
      const at = turned({ x: left, y: set.title.y, w: 0, h: 0, deg: -8 }, spot.x, spot.y, set.turn);
      const { x, y, deg } = at;
      stamps.push({
        ...set.stamp,
        id,
        act: actOf(i),
        stop: id,
        x,
        y,
        deg,
        r: STAMP.r,
        last: false,
      });
    }
    titles.push({
      id: `title:${set.part.chapter.id}`,
      act: actOf(i),
      kind: 'part',
      lines: set.title.lines,
      ...(set.title.sub ? { sub: set.title.sub } : {}),
      x: t.x,
      y: t.y,
      size: set.title.size,
      rotationDeg: set.turn,
      stop: id,
      part: stretchOf(i).part,
      ...(set.title.beside ? { beside: true } : {}),
    });
    set.heroes.forEach((item, n) => {
      const at = turned(photoBox(item, fav), spot.x, spot.y, set.turn);
      if (item.nest) {
        for (const q of goInside(item.nest, at, s, i, fav, id))
          stopChapters.set(q, set.part.chapter.id);
        return;
      }
      photoStop(item, at, s, i + n, fav);
      stopChapters.set(`k-${item.node.id}`, set.part.chapter.id);
    });
    // A part with many more photos: step back and see them all.
    if (set.others.length >= 6) {
      const all = `k-all-${set.part.chapter.id}`;
      stop(all, viewOf(set.all, spot, set.turn, 0.94, lean), s, hold(1.9), flight(1.7));
      stopChapters.set(all, set.part.chapter.id);
    }
  });

  if (sets.length === 1) growUp(0);
  yield;

  // The last photo, then the finish.
  const r = rng(story.seed, 'line');
  const lastChapter = (told[told.length - 1] as Part).chapter;
  const farRight = Math.max(
    p.wordEnd + 900,
    ...p.ground.boxes.slice(1).map((b) => boundsOf(b).maxX),
  );
  const wordStop = p.curves[p.curves.length - 1] as Cubic;
  const free = endsFree(lastFav);
  // With nothing there to look at, the line runs out while the camera pulls back.
  const bare = lastFav.finish.kind === 'none' && lastFav.runner.shape.kind === 'none';
  let endX = Math.max(p.wordEnd + 2250, farRight + 760);
  let closed: Box | undefined;
  const endY = free ? wordStop[5] + FREE_END.y * p.scale : END_Y * p.scale;
  if (closing) {
    closing.scale = 740 / 360;
    closing.x = 0;
    closing.y = 0;
    closing.deg = -2.5;
    const box = photoBox(closing, lastFav);
    let x = p.wordEnd + 820;
    const y = 180 * p.scale + clearOf([lastFav]) * p.scale + box.h / 2 + 90;
    while (!p.ground.free([{ ...box, x: box.x + x, y: box.y + y }]) && x < p.wordEnd + 14000)
      x += 120;
    const at = { ...box, x: box.x + x, y: box.y + y };
    p.ground.boxes.push(at);
    closed = at;
    places.set(closing.node.id, { x, y, scale: closing.scale, rotationDeg: closing.deg });
    endX = Math.max(endX, x + box.w / 2 + 620);
    // Where the camera flies straight to it, it is there before the camera sets off.
    const after = bare && theme.motion.ending === 'lights-down' ? -3 : -1.6;
    lands.push([closing.node.id, { stop: `k-${closing.node.id}`, after }]);
  }
  if (free) endX = p.wordEnd + FREE_END.x * p.scale;
  const tail = splineThrough([
    { x: wordStop[4], y: wordStop[5], dir: p.word.endDir },
    { x: endX, y: endY, dir: 0 },
  ]);
  const curves = [...p.curves, ...tail];
  const course = layLine(p.start, curves, 12, 1260 * p.scale);
  for (const q of [acts, stretches]) (q[q.length - 1] as ActPlan).to = course.length;
  if (closing) {
    const box = p.ground.boxes[p.ground.boxes.length - 1] as Box;
    const from = p.course.length;
    let s = from + (course.length - from) * 0.4;
    for (let q = from; q < course.length - 700; q += 40) {
      if (course.at(q).x >= box.x) {
        s = q;
        break;
      }
      s = q;
    }
    const runUp = runUpOf(lastFav, p.scale);
    // Whoever needs it waits further back, but not where they waited at the part before.
    if (runUp) s = Math.min(s, Math.max(course.length - runUp, (p.rests.at(-1) ?? 0) + 300));
    photoStop(closing, box, s, 0, lastFav);
    stopChapters.set(`k-${closing.node.id}`, lastChapter.id);
    const holdLast = stops[stops.length - 1] as Stop;
    holdLast.holdSec += 0.8;
  }
  // One who stands tall is seen whole, right up to the arms in the air.
  const tallest = standsTall(lastFav, p.scale);
  // So is a flag: a finish that reaches further up than down.
  const [, top, , high] = lastFav.pictures[lastFav.finish.picture ?? '']?.box ?? [0, 0, 0, 0];
  const flag = -top > (top + high) * 1.2 ? -top * p.scale ** 0.6 : 0;
  const zoom = STAGE.width / (1780 * Math.max(1, p.scale * 0.9));
  if (!bare) {
    stop(
      'k-end',
      {
        x: endX - 370,
        y: endY - Math.max(0, (tallest - 330) * 0.6, flag - (STAGE.height * 0.56) / zoom),
        zoom,
        rotationDeg: 5,
      },
      course.length,
      hold(1.7),
      flight(2.2),
    );
    stopChapters.set('k-end', lastChapter.id);
  }
  const endStop = (stops[stops.length - 1] as Stop).id;
  const setsOff = (rests[rests.length - 1] as LinePlan['rests'][number])[1];

  // Small drawings in the gaps beside each part, but never inside the letters.
  p.ground.boxes.push({
    x: p.wordEnd / 2,
    y: (-X_HEIGHT * p.scale) / 2,
    w: p.wordEnd,
    h: X_HEIGHT * p.scale,
    deg: 0,
  });
  // They keep off the finish too, and off whoever stands there with their arms in the air.
  const goal = finishBoxes(lastFav, endX, endY, p.scale ** 0.6, tallest);
  // Whoever waits beside a part is gone in the last view, and so isn't among what lies there then.
  const atLast = [...p.ground.boxes, ...goal];
  const kept = [...goal];
  // And off whoever waits beside a part.
  sets.forEach((set, i) => {
    kept.push(standingAt(favs[i] as Favorite, p.scale, course.at(p.rests[i] as number), set.turn));
  });
  p.ground.boxes.push(...kept);
  const drawings: DrawingPlan[] = [];
  for (const [i, set] of sets.entries()) {
    yield;
    const fav = favs[i] as Favorite;
    drawings.push(
      ...drawingsFor(
        set,
        p.spots[i] as { x: number; y: number },
        fav,
        stretchOf(i),
        i,
        p.ground,
        r,
      ),
    );
  }
  yield;
  // In the last view the parts' titles are larger, and a drawing in the way of that stands a little aside.
  const larger =
    theme.motion.ending === 'lights-down'
      ? null
      : growAtLast(titles, drawings, p, atLast, !story.theme.favoriteId);
  if (larger) {
    const views = new Map(framing);
    const near = sets.map((set, i): [string, Near] => [
      `k-${set.part.chapter.id}`,
      {
        set,
        spot: p.spots[i] as { x: number; y: number },
        own: stretchOf(i),
        view: views.get(`k-${set.part.chapter.id}`) as Pose,
      },
    ]);
    yield;
    yield* standAside(drawings, larger, new Map(near), p.ground, rng(story.seed, 'aside'));
  }
  yield;
  drawings.push(...nestDrawings);
  // How far the page reaches past the finish has a rule of its own, below.
  for (const b of kept) p.ground.boxes.splice(p.ground.boxes.indexOf(b), 1);

  // The years under the finished name, and the name itself when the line couldn't write it.
  const soFar = unionBounds([
    ...p.ground.boxes.slice(1).map(boundsOf),
    { minX: p.leaves.x - 300, minY: -2350 * p.scale, maxX: endX + 200, maxY: 400 },
  ]) as Bounds;
  const middle = (soFar.minX + soFar.maxX) / 2;
  let foot = soFar.maxY + 240;
  // The last words stand on one ground, never across a seam: at dusk an act is all one color.
  const lying = acts.flatMap((a, act) =>
    favorites[act]?.ground.dusk ? [{ ...a, act }] : stretches.filter((q) => q.act === act),
  );
  const grounds = lying.map((a) => {
    const from = Math.max(a.left ?? soFar.minX, soFar.minX);
    const to = Math.min(a.right ?? soFar.maxX, soFar.maxX);
    return { act: a.act, from, to, off: Math.max(from + 1850 - middle, middle - (to - 1850), 0) };
  });
  const own = grounds.reduce((a, b) => (b.off < a.off ? b : a));
  const wordsAt =
    own.to - own.from < 3700
      ? (own.from + own.to) / 2
      : clamp(middle, own.from + 1850, own.to - 1850);
  const last = { act: own.act, x: wordsAt, rotationDeg: 0, stop: 'k-all' };
  const { face } = (favorites[own.act] as Favorite).titles;
  let reach = 1500;
  const { alone } = p;
  if (alone) {
    const act = acts.length - 1;
    for (const { id, text, ...at } of alone.captions) {
      titles.push({ act, id, kind: id, lines: [text], ...at, rotationDeg: 0, stop: 'k-all' });
    }
    foot = soFar.maxY;
  } else if (!p.written) {
    // As large as its ground has room for, on two or three lines when that makes it larger. Under a
    // first name that the line did write, it is the smaller of the two.
    const room = Math.max(own.to - own.from - 900, 2600);
    const t = lettered(revealWord(story).trim(), face, room, p.waves ? 900 : 560, 3);
    titles.push({
      ...last,
      id: 'name',
      kind: 'name',
      ...t,
      y: foot + 70 + (t.lines.length * t.size) / 2,
    });
    foot += 340 + t.lines.length * t.size;
    reach = Math.max(reach, ...t.lines.map((l) => (runs(l, face) * t.size) / 2 + 100));
  }
  // A bookish dash is a hair's breadth, and is lost across a room.
  const when = yearsUnder(story);
  const years = face === 'serif' ? when?.replace('–', 'to') : when;
  if (years && !alone) {
    const letters = years.length * ADVANCE[face] * 1.35;
    const size = Math.min(520, Math.max((own.to - own.from) * 0.8, 1200) / letters);
    titles.push({ ...last, id: 'years', kind: 'years', lines: [years], y: foot + 260, size });
    foot += 620;
  }

  const content: Bounds = { ...soFar, maxY: foot };
  // How far a finish that lies on the ground reaches past the end of the line.
  const lies = lastFav.finish.inside ? lastFav.pictures[lastFav.finish.picture ?? ''] : undefined;
  const past = lies ? (lies.box[0] + lies.box[2]) * p.scale ** 0.6 : 0;
  // A goal stands on the line at the end of its field, and a hoop hangs five feet and a quarter inside that.
  const { kind: ends } = lastFav.finish;
  const behind =
    ends === 'goal' || ends === 'hoop' ? (ends === 'goal' ? -140 : 400) * p.scale ** 0.6 : null;
  // Someone who runs on through it has ground to stop on.
  const { shape } = lastFav.runner;
  const on = shape.kind === 'thing' && shape.turns === 'faces' ? tallest * 0.55 : 0;
  const field: Bounds = {
    minX: Math.min(content.minX - 420, p.leaves.x - 620),
    maxX: endX + (behind ?? (past > 0 ? past + 180 : on - 250)),
    minY: content.minY - 420,
    maxY: content.maxY + 320,
  };
  // Everything there is, by its own corners: the last view comes as close as it can.
  const seenAtLast: [number, number][] = [
    ...p.ground.boxes.slice(free ? p.photosFrom : 1).flatMap((b) => corners(b)),
    ...(alone?.boxes ?? []).flatMap((b) => corners(b)),
    ...(larger ?? []).flatMap((b) => corners(b)),
    [last.x - reach, foot],
    [last.x + reach, foot],
  ];
  if (!free) {
    // What it all leads to, whole: balloons or a flag reach well past the end of the line.
    const end = finishBoxes(lastFav, endX, endY, p.scale ** 0.6, tallest);
    seenAtLast.push(
      ...end.flatMap((b) => corners(b)),
      [endX + Math.max(260, past), endY - 300 * p.scale],
      [endX + Math.max(260, past), endY + 300 * p.scale],
      [p.leaves.x - 160, p.leaves.y],
    );
  }
  // Of a line that leads to no finish only the name counts: its ends may run out of the picture.
  const shownFrom = free ? Math.floor(p.wordFrom / course.step / 20) * 40 : 0;
  const shownTo = free ? (p.course.length / course.step) * 2 : course.points.length;
  for (let i = shownFrom; i < shownTo; i += 40) {
    seenAtLast.push([course.points[i] as number, course.points[i + 1] as number]);
  }
  // When the lights go down on the name, the last view is of the name: written, or else lettered.
  const lettering = titles.find((q) => q.id === 'name');
  let lastView = { pose: fitPoints(seenAtLast, STAGE, 0.94, 0, lean), nameOnly: false };
  const photos = () => [
    ...sets.flatMap((set, i) => {
      const { x, y } = p.spots[i] as { x: number; y: number };
      return [...set.heroes, ...set.company, ...set.others].flatMap((item) =>
        corners(turned(photoBox(item, favs[i] as Favorite), x, y, set.turn)),
      );
    }),
    ...(closed ? corners(closed) : []),
    ...(grownAt ? corners(grownAt) : []),
  ];
  if (alone && theme.motion.ending === 'lights-down')
    lastView = aloneView(alone.name, alone.all, photos(), lean);
  else if (theme.motion.ending === 'lights-down' && lettering) {
    const { x, y, size, lines } = lettering;
    // A short one still has some of its photos round it.
    const half = Math.max(...lines.map((l) => runs(l, face) * size), 3600) / 2;
    const high = (lines.length * size) / 2;
    const name = { minX: x - half, maxX: x + half, minY: y - high, maxY: y + high };
    lastView = aloneView(name, { ...name, maxY: foot }, photos(), lean);
  }
  stop('k-all', lastView.pose, course.length, hold(7.5), flight(5), undefined, 'drift');

  // The keepsake's own copy of the box: every photo where the line put it.
  const groups: Group[] = [
    { id: 'root', parentId: null, transform: { x: 0, y: 0, scale: 1, rotationDeg: 0 } },
    ...told.map(
      (part): Group => ({
        id: part.chapter.groupId,
        parentId: 'root',
        transform: { x: 0, y: 0, scale: 1, rotationDeg: 0 },
      }),
    ),
    ...(growing
      ? [{ id: GROWING, parentId: 'root', transform: { x: 0, y: 0, scale: 1, rotationDeg: 0 } }]
      : []),
  ];
  const chapters = new Set(told.map((q) => q.chapter.id));
  const nodes: Node[] = told.flatMap((part) =>
    part.prints.flatMap((n): Node[] => {
      const transform = places.get(n.id);
      if (!transform) return [];
      const { pinned: _onTheTable, ...print } = n;
      const placed: Node = {
        ...print,
        groupId: part.chapter.groupId,
        chapterId: part.chapter.id,
        transform,
      };
      return [
        placed.kind === 'video'
          ? {
              ...placed,
              videoPart: moviePart(placed, assets.get(placed.assetId), theme.motion.moviePart),
            }
          : placed,
      ];
    }),
  );
  if (growing) nodes.push(...growing.nodes);
  const laid: Project = {
    ...story,
    groups,
    chapters: story.chapters.filter((c) => chapters.has(c.id)),
    nodes,
    camera: { stops, ending: 'gentle_settle', endingSec: 0 },
  };
  void sizes;
  const made = madeFrom(favorites, story.theme);
  const plan: LinePlan = {
    favorites: favorites.map((f) => {
      const own = made[f.id];
      return own ? repainted(f, own) : f;
    }),
    ...(Object.keys(made).length ? { madeOf: made } : {}),
    start: p.start,
    curves,
    marks: p.marks,
    scale: p.scale,
    ...(favorites.some((f) => f.line.material === 'strands') ? { threads: threadsFor(story) } : {}),
    ...(p.meets ? { meets: p.meets } : {}),
    ready: p.ready,
    home: p.home,
    acts,
    ...(favorites.some(inParts) ? { stretches } : {}),
    ...(p.waves ? {} : { name: [p.wordFrom, p.course.length] as const }),
    ...(bare ? { alone: setsOff } : {}),
    follow: 3060 * p.scale ** 0.8,
    lean,
    rests,
    framing,
    lands,
    feet: feetOf(story, nodes),
    titles,
    ...(stamps.length ? { stamps } : {}),
    drawings,
    ...(nests.length ? { nests } : {}),
    opening: {
      x: p.leaves.x,
      y: p.leaves.y,
      rotationDeg: p.leaves.deg + 90,
      scale: stoodOnSize(p.drawnBy[0] as Favorite, p.scale),
      ...(p.number ? { number: p.number } : {}),
      ...(p.beside.length ? { beside: p.beside } : {}),
    },
    finish: { x: endX, y: endY },
    field,
    endStop,
    revealStop: 'k-all',
    ...(lastView.nameOnly ? { nameOnly: true as const } : {}),
    quiet,
  };
  if (favorites.some((f) => f.ground.surface === 'map')) {
    const tail = course.points.length / 2;
    const { hold: h, flight: f, chapterTurn } = theme.motion;
    ontoMap(story, plan, stops, { stamped: chapterTurn === 'stamp', hold: h, flight: f }, (box) => {
      if (!p.ground.free([box])) return false;
      const near = box.w / 2 + 200 * p.scale;
      for (let i = 0; i < tail; i += 8) {
        const [dx, dy] = [
          box.x - (course.points[i * 2] ?? 0),
          box.y - (course.points[i * 2 + 1] ?? 0),
        ];
        if (dx * dx + dy * dy < near * near) return false;
      }
      return true;
    });
  }
  return {
    theme,
    project: laid,
    words: [],
    bounds: unionBounds([content, ...[...placements(laid).values()].map(placementBounds)]),
    stopChapters,
    spelled: false,
    ...(growing ? { growing: growing.plan } : {}),
    line: plan,
  };
}

/**
 * Free ground for the birthdays, close to the line between two parts, above it or under it, and where along
 * the line the runner waits meanwhile: never in front of them.
 */
function roomFor(
  grown: Growing,
  p: Placed,
  after: number,
  fav: Favorite,
  from: number,
  to: number,
): { x: number; y: number; rotationDeg: number; rest: number } {
  const [a, b] = [p.spots[after], p.spots[after + 1] ?? { x: p.wordEnd, y: 0 }] as {
    x: number;
    y: number;
  }[];
  const ideal = ((a as { x: number }).x + (b as { x: number }).x) / 2;
  const act = p.stretches[p.stretchOf[after] as number] as Stretch;
  const half = grown.width / 2;
  const box = (x: number, y: number, deg: number): Box => ({
    x,
    y,
    w: grown.width + 60,
    h: grown.height + 60,
    deg,
  });
  let best = { x: ideal, y: 9000, rotationDeg: 3 };
  let least = Number.POSITIVE_INFINITY;
  for (const up of [true, false]) {
    const deg = up ? -3 : 3;
    const near = up
      ? -X_HEIGHT * 0.9 * p.scale - grown.height / 2
      : 200 * p.scale + grown.height / 2;
    for (let dx = 0; dx <= 3000; dx += 200) {
      for (const x of dx ? [ideal - dx, ideal + dx] : [ideal]) {
        const over =
          Math.max(0, (act.left ?? Number.NEGATIVE_INFINITY) + 60 - (x - half)) +
          Math.max(0, x + half - ((act.right ?? Number.POSITIVE_INFINITY) - 60));
        for (let k = 0; k < 160; k++) {
          const cost = k * 45 + dx * 0.55 + over * 3;
          if (cost >= least) break;
          const y = near + (up ? -1 : 1) * k * 45;
          if (!p.ground.free([box(x, y, deg)])) continue;
          best = { x, y, rotationDeg: deg };
          least = cost;
          break;
        }
      }
    }
  }
  const taken = box(best.x, best.y, best.rotationDeg);
  p.ground.boxes.push(taken);
  const lies = new Solid(taken, 0);
  const figure = new Solid(standing(fav, p.scale), best.rotationDeg - 1.5);
  // Between where the runner waited for the part before and where it waits for the next.
  let rest = Math.min(from + 300, (from + to) / 2);
  let score = Number.POSITIVE_INFINITY;
  for (let s = rest; s <= to - 300; s += 90) {
    const at = p.course.at(s);
    figure.put(at.x, at.y);
    const hides = covered(figure, figure.touches(lies, 0) ? [lies] : []);
    const cost = Math.hypot(at.x - best.x, at.y - best.y) + (hides > 0 ? 600 + hides * 6000 : 0);
    if (cost < score) [rest, score] = [s, cost];
  }
  return { ...best, rest };
}

/** The room the finish takes, and whoever stands there: `size` is how big things are drawn. */
function finishBoxes(fav: Favorite, x: number, y: number, size: number, tall: number): Box[] {
  const { kind, picture } = fav.finish;
  const around = (left: number, top: number, w: number, h: number): Box => ({
    x: x + (left + w / 2) * size,
    y: y + (top + h / 2) * size,
    w: w * size,
    h: h * size,
    deg: 0,
  });
  const out: Box[] = [];
  const drawn = kind === 'picture' && picture ? fav.pictures[picture] : undefined;
  if (drawn) out.push(around(...drawn.box));
  else if (kind === 'goal') out.push(around(-170, -320, 400, 640));
  else if (kind === 'hoop') out.push(around(-160, -440, 440, 880));
  if (tall > 0) out.push({ x, y: y - tall / 2, w: tall * 0.8, h: tall, deg: 0 });
  return out;
}

/** A set and whoever waits beside it, when that isn't too far away. */
function withRunner(
  b: Bounds,
  spot: { x: number; y: number },
  turn: number,
  at: { x: number; y: number },
  size: number,
): Bounds {
  const a = (-turn * Math.PI) / 180;
  const [dx, dy] = [at.x - spot.x, at.y - spot.y];
  const [x, y] = [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)];
  const half = size * 0.6;
  const both = unionBounds([
    b,
    { minX: x - half, maxX: x + half, minY: y - half, maxY: y + half },
  ]) as Bounds;
  const grown = Math.max(
    (both.maxX - both.minX) / Math.max(b.maxX - b.minX, 1900),
    (both.maxY - both.minY) / Math.max(b.maxY - b.minY, 1000),
  );
  return grown < 1.75 ? both : b;
}

/** A view of a set, turned with it. */
function viewOf(
  b: Bounds,
  spot: { x: number; y: number },
  turn: number,
  fill: number,
  lean: Lean,
): Pose {
  // Never closer than this: a part is seen with the line beside it.
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  const w = Math.max(b.maxX - b.minX, 1900);
  const h = Math.max(b.maxY - b.minY, 1000);
  const local = fitPose(
    { minX: cx - w / 2, maxX: cx + w / 2, minY: cy - h / 2, maxY: cy + h / 2 },
    STAGE,
    fill,
    0,
    lean,
  );
  const a = (turn * Math.PI) / 180;
  return {
    x: spot.x + local.x * Math.cos(a) - local.y * Math.sin(a),
    y: spot.y + local.x * Math.sin(a) + local.y * Math.cos(a),
    zoom: local.zoom,
    rotationDeg: turn - 1.5,
  };
}

/** What a part's title says, without the small line under it: that is gone in the last view. A card stays as it is. */
function lettersOf(t: TitlePlan, fav: Favorite): Box {
  const { x, y, size, rotationDeg: deg } = t;
  if (fav.titles.card) {
    const words = sizeOf({ sub: t.sub ?? '' }, advanceOf(fav), { lines: t.lines, size });
    return { x, y, deg, ...cardOf(words) };
  }
  const down = t.sub ? -40 : 0;
  return {
    ...turned({ x: 0, y: down, w: 0, h: 0, deg: 0 }, t.x, t.y, t.rotationDeg),
    w: Math.max(...t.lines.map((l) => runs(l, advanceOf(fav)))) * t.size,
    h: t.lines.length * 1.02 * t.size,
  };
}

/** The room a small drawing takes. */
const drawingBox = (d: Pick<DrawingPlan, 'x' | 'y' | 'size' | 'rotationDeg'>): Box => ({
  x: d.x,
  y: d.y,
  w: d.size * 0.9,
  h: d.size * 0.92,
  deg: d.rotationDeg,
});

/**
 * Lets the titles of the parts be larger in the last view, where only small drawings lie in the way of any
 * of them. Returns the room they take then. Each `keeps` to its own ground if that is asked, or it would be white on white
 * half the way; one with no room for that stays as it is. In a box from before they may run over the edge.
 */
function growAtLast(
  titles: TitlePlan[],
  drawings: readonly DrawingPlan[],
  p: Placed,
  atLast: readonly Box[],
  keeps: boolean,
): Box[] | null {
  const every = titles.filter((t) => t.kind === 'part');
  const favOf = (t: TitlePlan) => p.drawnBy[(p.acts[t.act] as ActPlan).favorite] as Favorite;
  // Beside their photos they are large already, and on a map or a bend they have no room.
  const apart = (t: TitlePlan) =>
    t.beside || favOf(t).titles.enters === 'spaced' || favOf(t).ground.surface === 'map';
  if (every.some(apart)) return null;
  const onItsOwn = (b: Box, t: TitlePlan) => {
    const { left, right } = p.acts[t.act] as ActPlan;
    const { minX, maxX } = boundsOf(b);
    const over = (left !== null && minX < left + CLOSE) || (right !== null && maxX > right - CLOSE);
    return !keeps || !over;
  };
  const parts = every.filter((t) =>
    roomToGrow(
      [lettersOf(t, favOf(t))],
      (b) => onItsOwn(b, t),
      () => 0,
    ),
  );
  const small = drawings.map(drawingBox);
  const lies = atLast.filter((b) => !parts.some((t) => t.x === b.x && t.y === b.y));
  const ground = new Ground(p.ground.clear);
  ground.points.push(...p.ground.points);
  ground.boxes.push(...lies);
  // The first is the way out to the finish, which may run past everything.
  const all = unionBounds(lies.slice(1).map(boundsOf)) as Bounds;
  const inside = (b: Box) => {
    const { minX, maxX, minY, maxY } = boundsOf(b);
    return (
      minX > all.minX - OUT &&
      maxX < all.maxX + OUT &&
      minY > all.minY - OUT &&
      maxY < all.maxY + OUT
    );
  };
  const room = roomToGrow(
    parts.map((t) => lettersOf(t, favOf(t))),
    (b, others, i) =>
      inside(b) &&
      onItsOwn(b, parts[i] as TitlePlan) &&
      ground.free([b], CLOSE) &&
      !others.some((o) => boxesTouch(b, o, CLOSE)),
    (b) => small.reduce((sum, d) => sum + (boxesTouch(b, d, CLOSE) ? d.w : 0), 0),
  );
  if (!room) return null;
  parts.forEach((t, i) => {
    t.grows = { by: room.by, ...(room.to[i] as { x: number; y: number }) };
  });
  return room.boxes;
}

/** A part's photos, where they lie, on whose ground, and how it is seen when the camera comes to it. */
interface Near {
  set: PhotoSet;
  spot: { x: number; y: number };
  own: Stretch;
  view: Pose;
}

/**
 * Drawings that stand where a title will be larger move to a free place close by, still beside their part and
 * still in the picture there, if need be a little smaller; one that finds none is left out. All the others
 * stay where they are.
 */
function* standAside(
  drawings: DrawingPlan[],
  larger: readonly Box[],
  parts: ReadonlyMap<string, Near>,
  ground: Ground,
  r: Rng,
): InTurns<void> {
  const moving = drawings.filter((d) =>
    larger.some((room) => boxesTouch(drawingBox(d), room, CLOSE)),
  );
  const isOf = (d: DrawingPlan) => (b: Box) => b.x === d.x && b.y === d.y;
  const taken = new Ground(ground.clear);
  taken.points.push(...ground.points);
  taken.boxes.push(...ground.boxes.filter((b) => !moving.some((d) => isOf(d)(b))), ...larger);
  for (const d of moving) {
    const near = parts.get(d.stop) as Near;
    const at = ground.boxes.findIndex(isOf(d));
    const seen = inPicture(d, near.view);
    let best: DrawingPlan | null = null;
    let least = Number.POSITIVE_INFINITY;
    for (const [smaller, k] of [1, 0.8, 0.62].entries()) {
      for (let n = 0; n < 400; n++) {
        const way = r.range(0, Math.PI * 2);
        const far = r.range(40, 1700);
        const rotationDeg = near.set.turn + r.range(-13, 13);
        const to = { ...d, size: d.size * k, rotationDeg };
        to.x += Math.cos(way) * far;
        to.y += Math.sin(way) * far;
        // No farther than it has to, but not all of them right along the edge of that room either.
        const lost = seen && !inPicture(to, near.view) ? 1500 : 0;
        const cost = far * r.range(1, 1.5) + smaller * 90 + lost;
        if (cost >= least || !besidePart(to, near)) continue;
        if (!taken.free([drawingBox(to)], 46)) continue;
        best = to;
        least = cost;
      }
    }
    if (best) {
      Object.assign(d, best);
      ground.boxes[at] = drawingBox(best);
      taken.boxes.push(drawingBox(best));
    } else {
      drawings.splice(drawings.indexOf(d), 1);
      ground.boxes.splice(at, 1);
    }
    yield;
  }
}

/** Whether most of a drawing is in the picture when the camera is there. */
function inPicture({ x, y, size }: DrawingPlan, view: Pose): boolean {
  const a = (-view.rotationDeg * Math.PI) / 180;
  const [dx, dy] = [x - view.x, y - view.y];
  const u = Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) + size * 0.25;
  const v = Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) + size * 0.25;
  return u * view.zoom < STAGE.width / 2 && v * view.zoom < STAGE.height / 2;
}

/** Whether a drawing is close to a part's photos, and on that part's own ground. */
function besidePart({ x, y, size }: DrawingPlan, { set, spot, own }: Near): boolean {
  const { front, turn } = set;
  if (own.left !== null && x - size * 0.6 < own.left) return false;
  if (own.right !== null && x + size * 0.6 > own.right) return false;
  const a = (-turn * Math.PI) / 180;
  const u = (x - spot.x) * Math.cos(a) - (y - spot.y) * Math.sin(a);
  const v = (x - spot.x) * Math.sin(a) + (y - spot.y) * Math.cos(a);
  return (
    u > front.minX - 720 && u < front.maxX + 720 && v > front.minY - 420 && v < front.maxY + 420
  );
}

/** Two big drawings and a few little ones, in the free room around a part. */
function drawingsFor(
  set: PhotoSet,
  spot: { x: number; y: number },
  fav: Favorite,
  own: Stretch,
  index: number,
  ground: Ground,
  r: Rng,
): DrawingPlan[] {
  const { big, small } = fav.drawings;
  const wanted = [
    { name: big[(index * 2) % big.length], size: 480 },
    { name: big[(index * 2 + 1) % big.length], size: 420 },
    { name: small[index % small.length], size: 220 },
    { name: small[(index + 1) % small.length], size: 190 },
    { name: small[(index + 2) % small.length], size: 170 },
  ].flatMap(({ name, size }) => (name ? [{ name, size }] : []));
  const f = set.front;
  const out: DrawingPlan[] = [];
  wanted.forEach((want, k) => {
    let best: Box | null = null;
    let score = Number.POSITIVE_INFINITY;
    for (const size of [want.size, want.size * 0.8, want.size * 0.62]) {
      for (let n = 0; n < 90; n++) {
        const x = r.range(f.minX - 720, f.maxX + 720);
        const y = r.range(f.minY - 420, f.maxY + 420);
        const b = turned(
          { x, y, w: size * 0.9, h: size * 0.92, deg: r.range(-13, 13) },
          spot.x,
          spot.y,
          set.turn,
        );
        // On its own favorite's ground.
        if (own.left !== null && b.x - size * 0.6 < own.left) continue;
        if (own.right !== null && b.x + size * 0.6 > own.right) continue;
        // Close to the photos, and level with them rather than far above or below.
        const dx = Math.max(Math.abs(x - (f.minX + f.maxX) / 2) - (f.maxX - f.minX) / 2, 0);
        const cost = dx + Math.abs(y - (f.minY + f.maxY) / 2) * 0.45;
        if (cost >= score || !ground.free([b], 46)) continue;
        best = b;
        score = cost;
      }
      if (best) {
        out.push({
          act: own.act,
          name: want.name,
          x: best.x,
          y: best.y,
          size,
          rotationDeg: best.deg,
          stop: `k-${set.part.chapter.id}`,
          after: -0.75 + k * 0.22,
        });
        ground.boxes.push(best);
        break;
      }
    }
  });
  return out;
}

/** The name and the age (or the year) under each photo. */
export function feetOf(story: Project, nodes: readonly Node[]): LinePlan['feet'] {
  const assets = new Map(story.assets.map((a) => [a.id, a]));
  const name = shortName(story);
  return nodes.flatMap((n): LinePlan['feet'] => {
    if (n.kind === 'note') return [];
    const asset = assets.get(n.assetId);
    const when = asset && takenFor(story, asset)?.slice(0, 10);
    if (!when) return [[n.id, { name, when: '' }]];
    const under = ageUnder(story.meta, when);
    return [[n.id, { name: under.of ? name : '', when: under.when }]];
  });
}
