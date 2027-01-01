/**
 * The keepsake layout (Decided #19): the theme lays the story out afresh from the work done at the
 * table. Pure and seeded: the same box and theme always give the same keepsake (invariant 1). It is
 * worked out each time from the chapters, their order, the notes, the name and the seed, and never
 * stored, so where a print happens to lie on the table never changes the keepsake.
 */
import { arrange } from '@recherish/autobuilder';
import {
  type Aged,
  agedOf,
  atOnce,
  type Bounds,
  baseSize,
  CARD_SIZE,
  fitPose,
  type GrowingPlan,
  type Hands,
  handsOf,
  type InTurns,
  moviePart,
  PRINT_LONG_EDGE,
  placementBounds,
  placements,
  rng,
  type SongSheet,
  STAGE,
  storyOnly,
  unionBounds,
} from '@recherish/engine';
import type { Chapter, Group, Node, Project, Stop, Transform } from '@recherish/schema';
import { yearsUnder } from './classYear.ts';
import type { Favorite } from './favorite.ts';
import { type Flower, flowersFor } from './flowers.ts';
import type { Theme } from './format.ts';
import { GROWING, GROWN, type Growing, growingBounds, growingUpIn } from './growing.ts';
import { footOf, type LinePlan, leanOf, lineLayout } from './lineLayout.ts';
import {
  canSpell,
  type Letters,
  lettersNeed,
  NAME_CELL,
  type NamePlan,
  planName,
  revealWord,
} from './name.ts';
import { layNest, type Nest, nestsFor, PAGE } from './nests.ts';
import { type Part, partsOf } from './parts.ts';
import { inTime, type Look, shownIn } from './shown.ts';
import { onOwnGround } from './spelled.ts';

export { yearsOf } from './parts.ts';

/** A word lettered on the keepsake's surface: the name, the years, a chapter's title. */
export interface Word {
  id: string;
  text: string;
  role: 'name' | 'years' | 'title' | 'subtitle';
  /** The middle of the word (align 'center') or the middle of its left edge (align 'left'). */
  x: number;
  y: number;
  /** Letter height, in world units. A print's long edge is 360. */
  size: number;
  align: 'center' | 'left';
  rotationDeg: number;
}

/** An album page among the prints, with little photos on it (Decided #53). Its middle, and its size, in world units. */
export interface Page {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotationDeg: number;
  /** The photos that lie on it. */
  photos: string[];
}

export interface Keepsake {
  theme: Theme;
  /** The story laid out in the keepsake's world, with its own camera stops: what Watch plays. */
  project: Project;
  words: Word[];
  /** In a look without a line: pages with little photos on them. */
  pages?: Page[];
  /** Pressed flowers on the page, where the look has them. */
  flowers?: Flower[];
  /** Everything in the keepsake, words included. */
  bounds: Bounds | null;
  /** The chapter of each view the layout framed itself (its target is a pose, which can't say). */
  stopChapters: ReadonlyMap<string, string>;
  /** The name made of photos is showing. */
  spelled: boolean;
  /** Their birthdays, one landing on the other (`growing.ts`), when the box has enough of them. */
  growing?: GrowingPlan;
  /** Drawn as one line by what they love (Decided #23). */
  line?: LinePlan;
  /** The photos whose prints look their age, by asset. */
  aged?: ReadonlyMap<string, Aged>;
  /** Whose handwriting is whose, by everybody who wrote in the box, whether or not it is in the story. */
  hands?: Hands;
  /** The songs it is told to, in order. Without any there is no music. */
  songs?: readonly SongSheet[];
}

export interface KeepsakeOptions {
  /** Letter shapes for the name made of photos; without them the theme's own layout is used. */
  letters?: Letters;
  /** What they love, for each chapter that has something; the first draws where none is chosen. */
  favoriteFor?: (chapter: Chapter) => Favorite | undefined;
  /** Whose ground the name made of photos lies on, in a look with a world of its own (`groundOf`). */
  ground?: Favorite | undefined;
}

interface Plan {
  places: Map<string, Transform>;
  words: Word[];
  /** What each chapter's first view takes in, when not the whole chapter. */
  openings: Map<string, Bounds>;
  /** Chapter cards stay among the prints. */
  cards: boolean;
  /** The middle of the birthdays, where the parts leave a place for them. */
  grownAt?: { x: number; y: number };
  /** The name, when photos spell it. */
  name?: NamePlan;
  flowers?: Flower[];
  /** Pages with little photos on them. */
  pages?: Page[];
}

/** What of a box is in its keepsake, and what of that has a moment of its own in this look. */
function inKeepsake(project: Project, look: Look): Project {
  const story = storyOnly(project);
  const atLeast = project.reveal.kind === 'name' ? lettersNeed(project) : 0;
  // Where nobody chose a length, the same prints are there in every look.
  return project.camera.minutes === undefined
    ? inTime(shownIn(story, look.id, atLeast), look)
    : shownIn(inTime(story, look), look.id, atLeast);
}

/** The photos and movies that belong to the story and aren't in its keepsake in this look. */
export function leftOver(project: Project, theme: Look): ReadonlySet<string> {
  const there = new Set(inKeepsake(project, theme).nodes);
  return new Set(storyOnly(project).nodes.flatMap((n) => (there.has(n) ? [] : [n.id])));
}

export const layoutKeepsake = (
  project: Project,
  theme: Theme,
  options: KeepsakeOptions = {},
): Keepsake => atOnce(layingOut(project, theme, options));

/** The same a little at a time. */
export function* layingOut(
  project: Project,
  theme: Theme,
  options: KeepsakeOptions = {},
): InTurns<Keepsake> {
  const laid = yield* laidOut(project, theme, options);
  const hands = handsOf(project.nodes);
  const aged = new Map(
    laid.project.assets.flatMap((a): [string, Aged][] => {
      const now = agedOf(a);
      return now ? [[a.id, now]] : [];
    }),
  );
  return { ...laid, aged, ...(hands.size ? { hands } : {}) };
}

function* laidOut(project: Project, theme: Theme, options: KeepsakeOptions): InTurns<Keepsake> {
  const story = inKeepsake(project, theme);
  yield;
  if (story.chapters.length === 0) {
    return {
      theme,
      project: story,
      words: [],
      bounds: unionBounds([...placements(story).values()].map(placementBounds)),
      stopChapters: new Map(),
      spelled: false,
    };
  }

  const parts = partsOf(story);
  if (options.favoriteFor) {
    const line = yield* lineLayout(story, theme, parts, options.favoriteFor, project);
    if (line) return line;
  }
  const spelled = story.reveal.kind === 'name' && options.letters !== undefined && canSpell(story);
  const own = spelled ? options.ground : undefined;
  const grown = growingUpIn(project, GROWN, own && ((base) => footOf(own, base)));
  // In a name made of photos every one of them is a piece of a letter.
  const nests = spelled ? [] : pagesIn(story, parts);
  const lying = nests.length ? withPages(parts, nests) : parts;
  const plan = spelled
    ? nameLayout(parts, story, theme, options.letters as Letters)
    : theme.layout.kind === 'spreads'
      ? spreadsLayout(lying, story, theme, grown)
      : pilesLayout(lying, story, theme, grown);
  if (nests.length) plan.pages = nests.flat().map((nest) => layPage(nest, plan.places, story));
  // Words somebody chose are lettered in every look, also where a name alone isn't.
  const lettered = !spelled && (theme.opening.name || Boolean(story.reveal.word?.trim()));
  if (lettered) plan.words.push(...titleWords(story, theme, plan));
  if (lettered && theme.world.flowers) {
    const things = printsOf(plan, story);
    const letters = plan.words.map((w) => ({ id: w.id, role: w.role, bounds: wordBounds(w) }));
    const page = unionBounds([...things, ...letters.map((w) => w.bounds)]);
    if (page) plan.flowers = flowersFor(letters, things, page, story.seed);
  }

  // The keepsake's world: one group per chapter, every print placed in world units.
  const groups: Group[] = [
    { id: 'root', parentId: null, transform: { x: 0, y: 0, scale: 1, rotationDeg: 0 } },
  ];
  const nodes: Node[] = [];
  const assets = new Map(story.assets.map((a) => [a.id, a]));
  for (const part of parts) {
    groups.push({
      id: part.chapter.groupId,
      parentId: 'root',
      transform: { x: 0, y: 0, scale: 1, rotationDeg: 0 },
    });
    const items = plan.cards && part.card ? [part.card, ...part.prints] : part.prints;
    for (const n of items) {
      const transform = plan.places.get(n.id);
      if (!transform) continue;
      // Where it lies on the table, and whether it was put there by hand, is the table's business.
      const { pinned: _onTheTable, ...print } = n;
      const placed: Node = {
        ...print,
        groupId: part.chapter.groupId,
        chapterId: part.chapter.id,
        transform,
      };
      // A home movie plays the part its person chose, else the look's own first part. The
      // keepsake carries it; the box keeps only what a person chose.
      nodes.push(
        placed.kind === 'video'
          ? {
              ...placed,
              videoPart: moviePart(placed, assets.get(placed.assetId), theme.motion.moviePart),
            }
          : placed,
      );
    }
  }

  const stopChapters = new Map<string, string>();
  const stops = storyStops(story, parts, plan, theme, spelled || lettered, stopChapters);
  let growing: GrowingPlan | undefined;
  if (grown) {
    const spot = plan.grownAt ?? beneath(grown, { ...story, groups, nodes }, own ? [] : plan.words);
    const laid = grown.at({ ...spot, rotationDeg: 0 });
    groups.push({
      id: GROWING,
      parentId: 'root',
      transform: { x: 0, y: 0, scale: 1, rotationDeg: 0 },
    });
    nodes.push(...laid.nodes);
    growing = laid.plan;
    // Just before the quiet last part; in a story of one part, at its end.
    const last = `k-${(parts[parts.length - 1] as Part).chapter.id}`;
    const at = parts.length > 1 ? stops.findIndex((s) => s.id === last) : stops.length;
    const view = growingBounds(grown, spot);
    stops.splice(at, 0, {
      id: growing.stop,
      target: {
        kind: 'pose',
        pose: fitPose(view, STAGE, 0.88, 0, own ? leanOf(own) : theme.world.lean),
      },
      holdSec: 3,
      transitionSec: 2.6 * theme.motion.flight,
      easing: 'drift',
    });
  }
  // A name the photos write is what the story comes back to: the open horizon would leave it behind.
  const settles =
    theme.motion.ending !== 'story' || (spelled && story.camera.ending === 'open_horizon');
  const laid: Project = {
    ...story,
    groups,
    nodes,
    camera: {
      ...story.camera,
      stops,
      ...(settles ? { ending: 'gentle_settle' as const } : {}),
    },
  };
  const bounds = unionBounds([
    ...[...placements(laid).values()].map(placementBounds),
    ...plan.words.map(wordBounds),
    ...(plan.pages ?? []).map(pageBounds),
  ]);
  const keepsake: Keepsake = {
    theme,
    project: laid,
    words: plan.words,
    ...(plan.pages ? { pages: plan.pages } : {}),
    ...(plan.flowers?.length ? { flowers: plan.flowers } : {}),
    bounds,
    stopChapters,
    spelled,
    ...(growing ? { growing } : {}),
  };
  return own && plan.name ? onOwnGround(keepsake, story, parts, plan.name, own) : keepsake;
}

/** Where each part lies, and the birthdays among them in the order of the story: before the last part. */
function arranged(
  parts: readonly { w: number; h: number }[],
  grown: Growing | undefined,
  gap?: { x: number; y: number },
): { spots: { x: number; y: number }[]; grownAt?: { x: number; y: number } } {
  if (!grown) return { spots: arrange(parts, gap) };
  const at = parts.length > 1 ? parts.length - 1 : parts.length;
  const spots = arrange(
    [...parts.slice(0, at), { w: grown.width, h: grown.height }, ...parts.slice(at)],
    gap,
  );
  const [grownAt] = spots.splice(at, 1);
  return { spots, ...(grownAt ? { grownAt } : {}) };
}

/** Free ground under everything, for a keepsake that is a name made of photos. */
function beneath(grown: Growing, laid: Project, words: readonly Word[]): { x: number; y: number } {
  const all = unionBounds([
    ...[...placements(laid).values()].map(placementBounds),
    ...words.map(wordBounds),
  ]);
  if (!all) return { x: 0, y: 0 };
  return { x: (all.minX + all.maxX) / 2, y: all.maxY + 420 + grown.height / 2 };
}

function sizeOf(n: Node, story: Project): { width: number; height: number } {
  const asset = n.kind === 'note' ? undefined : story.assets.find((a) => a.id === n.assetId);
  return baseSize(n, asset);
}

// ---- Pages with little photos on them -------------------------------------------------------------

/** Which photos lie on a page together, for each part. None in a story that is short. */
function pagesIn(story: Project, parts: readonly Part[]): Nest[][] {
  const visited = new Map<string, Stop>();
  for (const s of story.camera.stops) {
    if (s.target.kind === 'node') visited.set(s.target.nodeId, s);
  }
  const nests = nestsFor(story, parts, () => ({ of: 'page', things: [PAGE] }), visited);
  return nests.some((n) => n.length) ? nests : [];
}

const pageOf = (nest: Nest) => `page-${nest.photos[0]?.id}`;

/** The parts as they are laid out: a page lies where its first photo would, and picked out like a large one. */
function withPages(parts: readonly Part[], nests: readonly Nest[][]): Part[] {
  return parts.map((part, i) => {
    const mine = nests[i] as Nest[];
    if (!mine.length) return part;
    const first = new Map(mine.map((nest) => [nest.photos[0]?.id, nest]));
    const inside = new Set(mine.flatMap((nest) => nest.photos.map((n) => n.id)));
    const prints = part.prints.flatMap((n): Node[] => {
      const nest = first.get(n.id);
      if (!nest) return inside.has(n.id) ? [] : [n];
      const { groupId, transform } = n;
      const page = { id: pageOf(nest), groupId, transform, quarterTurns: 0, text: '' } as const;
      return [{ ...page, kind: 'note', style: 'chapter_card' }];
    });
    return { ...part, prints, picked: new Set([...part.picked, ...mine.map(pageOf)]) };
  });
}

/** A page where the layout put it, and its photos on it, each in its own place in the world. */
function layPage(nest: Nest, places: Map<string, Transform>, story: Project): Page {
  const id = pageOf(nest);
  const at = places.get(id) as Transform;
  places.delete(id);
  const laid = layNest(
    nest,
    (n) => sizeOf(n, story),
    () => 0,
    1,
  );
  const a = (at.rotationDeg * Math.PI) / 180;
  for (const q of laid.laid) {
    const [x, y] = [q.x * laid.scale * at.scale, q.y * laid.scale * at.scale];
    places.set(q.id, {
      x: at.x + Math.cos(a) * x - Math.sin(a) * y,
      y: at.y + Math.sin(a) * x + Math.cos(a) * y,
      scale: q.scale * laid.scale * at.scale,
      rotationDeg: at.rotationDeg + q.deg,
    });
  }
  // As large as its photos need, with the same edge all round.
  const edge = CARD_SIZE.height * 0.16;
  return {
    id,
    x: at.x,
    y: at.y,
    width: (laid.w * laid.scale + edge) * at.scale,
    height: (laid.h * laid.scale + edge) * at.scale,
    rotationDeg: at.rotationDeg,
    photos: nest.photos.map((n) => n.id),
  };
}

const pageBounds = ({ id, x, y, width, height, rotationDeg }: Page): Bounds =>
  placementBounds({ id, x, y, base: { width, height }, scale: 1, rotationDeg });

// ---- Piles: the family table, laid fresh for the story -------------------------------------------

const CELL_W = PRINT_LONG_EDGE * 1.02;
const CELL_H = PRINT_LONG_EDGE * 0.86;
const CARD_GAP = 120;
/** A page is a little larger than a print, and leaves its neighbors their room. */
const PAGE_IN_PILE = (PRINT_LONG_EDGE * 1.2) / CARD_SIZE.width;

function pilesLayout(parts: Part[], story: Project, theme: Theme, grown?: Growing): Plan {
  const layout = theme.layout.kind === 'piles' ? theme.layout : { looseness: 0.16, tiltDeg: 4 };
  const piles = parts.map((part) => {
    const n = Math.max(part.prints.length, 1);
    const cols = Math.max(1, Math.ceil(Math.sqrt(n * 1.15)));
    const rows = Math.max(1, Math.ceil(n / cols));
    const pileW = cols * CELL_W;
    const pileH = rows * CELL_H;
    const cardScale = Math.min(Math.max(pileH / 1100, 1), 2.4);
    const cardW = CARD_SIZE.width * cardScale;
    return {
      cols,
      pileW,
      pileH,
      cardScale,
      cardW,
      w: cardW + CARD_GAP + pileW,
      h: Math.max(pileH, CARD_SIZE.height * cardScale),
    };
  });
  const { spots, ...room } = arranged(piles, grown);
  const places = new Map<string, Transform>();
  parts.forEach((part, i) => {
    const r = rng(story.seed, `keepsake pile:${part.key}`);
    const { cols, pileW, pileH, cardScale, cardW } = piles[i] as (typeof piles)[number];
    const spot = spots[i] as { x: number; y: number };
    const cx = spot.x + (cardW + CARD_GAP) / 2;
    const cy = spot.y + r.range(-50, 50);
    if (part.card) {
      places.set(part.card.id, {
        x: cx - pileW / 2 - CARD_GAP - cardW / 2,
        y: cy,
        scale: cardScale,
        rotationDeg: r.range(-2, 2),
      });
    }
    part.prints.forEach((n, k) => {
      const col = k % cols;
      const row = Math.floor(k / cols);
      places.set(n.id, {
        x: cx - pileW / 2 + CELL_W * (col + 0.5) + r.range(-1, 1) * layout.looseness * CELL_W,
        y: cy - pileH / 2 + CELL_H * (row + 0.5) + r.range(-1, 1) * layout.looseness * CELL_H,
        scale:
          n.kind === 'note' && n.style === 'chapter_card'
            ? PAGE_IN_PILE
            : part.picked.has(n.id)
              ? 1.1
              : 1,
        rotationDeg: r.range(-layout.tiltDeg, layout.tiltDeg),
      });
    });
  });
  return { places, words: [], openings: new Map(), cards: true, ...room };
}

// ---- Spreads: one big page ------------------------------------------------------------------------

/** One cell of a spread's grid, in world units. */
const CELL = { width: 430, height: 370 };
/** Letter height of a chapter's title, at most. */
const TITLE_SIZE = 150;
/** How wide a title's letters run, as a share of their height. */
const TITLE_ADVANCE = 0.47;

interface Spread {
  places: Map<string, Transform>;
  words: Word[];
  opening: Bounds;
  bounds: Bounds;
}

function spreadsLayout(parts: Part[], story: Project, theme: Theme, grown?: Growing): Plan {
  const spreads = parts.map((part) => spreadOf(part, story, theme));
  const sizes = spreads.map((s) => ({
    w: s.bounds.maxX - s.bounds.minX,
    h: s.bounds.maxY - s.bounds.minY,
  }));
  const { spots, ...room } = arranged(sizes, grown, { x: 900, y: 1000 });
  const places = new Map<string, Transform>();
  const words: Word[] = [];
  const openings = new Map<string, Bounds>();
  spreads.forEach((s, i) => {
    const spot = spots[i] as { x: number; y: number };
    const dx = spot.x - (s.bounds.minX + s.bounds.maxX) / 2;
    const dy = spot.y - (s.bounds.minY + s.bounds.maxY) / 2;
    for (const [id, t] of s.places) places.set(id, { ...t, x: t.x + dx, y: t.y + dy });
    for (const w of s.words) words.push({ ...w, x: w.x + dx, y: w.y + dy });
    openings.set((parts[i] as Part).chapter.id, shift(s.opening, dx, dy));
  });
  return { places, words, openings, cards: theme.titles.style === 'card', ...room };
}

function spreadOf(part: Part, story: Project, theme: Theme): Spread {
  const layout =
    theme.layout.kind === 'spreads' ? theme.layout : { rows: 4, pickedScale: 2, tiltDeg: 3 };
  const n = part.prints.length + part.picked.size * 3;
  const rows = Math.min(layout.rows, Math.max(2, Math.round(Math.sqrt(n / 2.4))));
  const lettered = theme.titles.style === 'lettered';
  const r = rng(story.seed, `spread:${part.key}`);

  // A grid filled column by column: each print takes the first free cell, a picked-out one the
  // first free 2 × 2, and the title the first columns.
  const taken = new Set<string>();
  const free = (c: number, row: number, w: number, h: number) => {
    if (row + h > rows) return false;
    for (let y = row; y < row + h; y++)
      for (let x = c; x < c + w; x++) if (taken.has(`${x},${y}`)) return false;
    return true;
  };
  const take = (c: number, row: number, w: number, h: number) => {
    for (let y = row; y < row + h; y++) for (let x = c; x < c + w; x++) taken.add(`${x},${y}`);
  };
  const slot = (w: number, h: number) => {
    for (let c = 0; c < 10_000; c++)
      for (let row = 0; row < rows; row++) if (free(c, row, w, h)) return { c, row };
    return { c: 0, row: 0 };
  };

  // Columns as a hand lays them: none quite the same width, each a little higher or lower.
  const colLeft: number[] = [0];
  const colDrop: number[] = [];
  const left = (c: number) => {
    while (colLeft.length <= c + 1) {
      const k = colLeft.length - 1;
      const cr = rng(story.seed, `spread column:${part.key}:${k}`);
      colLeft.push((colLeft[k] as number) + CELL.width * cr.range(0.93, 1.09));
      colDrop[k] = cr.range(-46, 46);
    }
    return colLeft[c] as number;
  };
  const places = new Map<string, Transform>();
  const put = (
    id: string,
    c: number,
    row: number,
    w: number,
    h: number,
    scale: number,
    tilt: number,
  ) => {
    const x0 = left(c);
    const x1 = left(c + w);
    const drop = ((colDrop[c] as number) + (colDrop[c + w - 1] as number)) / 2;
    places.set(id, {
      x: (x0 + x1) / 2 + r.range(-26, 26),
      y: (row + h / 2) * CELL.height + drop + r.range(-20, 20),
      scale,
      rotationDeg: r.range(-tilt, tilt),
    });
  };

  // The title takes the first columns: as many as its words need, two or three.
  const titleRows = Math.min(2, rows);
  const titleCols = lettered
    ? Math.min(
        3,
        Math.max(
          2,
          Math.ceil((part.chapter.title.length * TITLE_ADVANCE * TITLE_SIZE + 120) / CELL.width),
        ),
      )
    : 3;
  take(0, 0, titleCols, titleRows);
  const words: Word[] = [];
  if (lettered) words.push(...chapterTitle(part.chapter, left(titleCols) - 80, titleRows, r));
  else if (part.card) put(part.card.id, 0, 0, titleCols, titleRows, 1.9, 1.4);

  /** The column after the first picked-out print: the chapter's first view reaches that far. */
  let firstBigEnd: number | undefined;
  for (const p of part.prints) {
    const big = part.picked.has(p.id);
    const [w, h] = big ? [2, 2] : [1, 1];
    const at = slot(w, h);
    take(at.c, at.row, w, h);
    put(
      p.id,
      at.c,
      at.row,
      w,
      h,
      big ? layout.pickedScale : r.range(0.98, 1.14),
      big ? 1.6 : layout.tiltDeg,
    );
    if (big) firstBigEnd ??= at.c + w;
  }

  const boxes = (filter: (id: string) => boolean) => [
    ...[...places]
      .filter(([id]) => filter(id))
      .map(([id, t]) => {
        const node = id === part.card?.id ? part.card : part.prints.find((p) => p.id === id);
        return placementBounds({
          id,
          x: t.x,
          y: t.y,
          base: node ? sizeOf(node, story) : { width: 360, height: 270 },
          scale: t.scale,
          rotationDeg: t.rotationDeg,
        });
      }),
    ...words.map(wordBounds),
  ];
  const reach = left(Math.min(Math.max(firstBigEnd ?? 6, 5), 8));
  const opening = unionBounds(boxes((id) => (places.get(id)?.x ?? 0) < reach)) ?? {
    minX: 0,
    minY: 0,
    maxX: CELL.width * 4,
    maxY: CELL.height * rows,
  };
  const bounds = unionBounds(boxes(() => true)) ?? opening;
  return { places, words, opening, bounds };
}

/** A chapter's title lettered large at the start of its spread, its years or ages beneath. */
function chapterTitle(
  chapter: Chapter,
  width: number,
  rows: number,
  r: ReturnType<typeof rng>,
): Word[] {
  const size = Math.min(TITLE_SIZE, width / Math.max(chapter.title.length * TITLE_ADVANCE, 1));
  const middle = (rows * CELL.height) / 2;
  const sub = chapter.subtitle?.trim();
  const subSize = Math.max(34, Math.min(44, size * 0.32));
  const titleY = sub ? middle - subSize * 0.9 : middle;
  const words: Word[] = [
    {
      id: `title:${chapter.id}`,
      text: chapter.title,
      role: 'title',
      x: 20,
      y: titleY,
      size,
      align: 'left',
      rotationDeg: r.range(-1.4, 0.4),
    },
  ];
  if (sub) {
    words.push({
      id: `subtitle:${chapter.id}`,
      text: sub,
      role: 'subtitle',
      x: 28,
      y: titleY + size * 0.62 + subSize * 0.9,
      size: subSize,
      align: 'left',
      rotationDeg: 0,
    });
  }
  return words;
}

// ---- The name made of photos ----------------------------------------------------------------------

function nameLayout(parts: Part[], story: Project, theme: Theme, letters: Letters): Plan {
  const wanted = parts.reduce((n, p) => n + (p.card ? 1 : 0) + p.prints.length, 0);
  const plan = planName(
    parts.map((p) => ({
      key: p.key,
      ...(p.card ? { card: p.card.id } : {}),
      prints: p.prints.map((n) => n.id),
    })),
    story.seed,
    letters(wanted),
  );
  const words: Word[] = [];
  const years = yearsUnder(story);
  if (theme.opening.years && years) {
    const width = plan.right - plan.left;
    words.push({
      id: 'years',
      text: years,
      role: 'years',
      x: 0,
      y: plan.bottom + (plan.bottom - plan.top) * 0.2,
      size: Math.max(width * 0.032, NAME_CELL * 0.5),
      align: 'center',
      rotationDeg: 0,
    });
  }
  return { places: plan.places, words, openings: new Map(), cards: true, name: plan };
}

/** The name lettered large over the keepsake, and the years beneath it, centered over it all. */
/** Where each print of a plan lies. */
function printsOf(plan: Plan, story: Project): Bounds[] {
  const nodes = new Map(story.nodes.map((n) => [n.id, n]));
  return [...plan.places].map(([id, t]) => {
    const node = nodes.get(id);
    return placementBounds({
      id,
      x: t.x,
      y: t.y,
      base: node ? sizeOf(node, story) : { width: 360, height: 270 },
      scale: t.scale,
      rotationDeg: t.rotationDeg,
    });
  });
}

function titleWords(story: Project, theme: Theme, plan: Plan): Word[] {
  const b = unionBounds([
    ...printsOf(plan, story),
    // The chapter titles lettered beside their spreads count too.
    ...plan.words.map(wordBounds),
  ]);
  if (!b) return [];
  const name = revealWord(story);
  const width = b.maxX - b.minX;
  const nameSize = Math.min(width * 0.62, (width * 0.55) / Math.max(name.length * 0.55, 1), 2600);
  const years = theme.opening.years ? yearsUnder(story) : undefined;
  const yearsSize = nameSize * 0.24;
  const gap = nameSize * 0.42;
  const yearsY = b.minY - gap - yearsSize * 0.6;
  const nameY = (years ? yearsY - yearsSize * 0.8 : b.minY - gap) - nameSize * 0.55;
  const cx = (b.minX + b.maxX) / 2;
  const out: Word[] = [
    {
      id: 'name',
      text: name,
      role: 'name',
      x: cx,
      y: nameY,
      size: nameSize,
      align: 'center',
      rotationDeg: -1.2,
    },
  ];
  if (years) {
    out.push({
      id: 'years',
      text: years,
      role: 'years',
      x: cx,
      y: yearsY,
      size: yearsSize,
      align: 'center',
      rotationDeg: 0,
    });
  }
  return out;
}

// ---- The camera ------------------------------------------------------------------------------------

/**
 * The keepsake's own views: the whole of it, then each chapter and the prints the table picked out
 * in it (the stops the builder chose), in the keepsake's reading order, held and flown as the theme
 * likes.
 */
function storyStops(
  story: Project,
  parts: Part[],
  plan: Plan,
  theme: Theme,
  named: boolean,
  stopChapters: Map<string, string>,
): Stop[] {
  const first = new Map((plan.pages ?? []).map((page) => [page.photos[0], page]));
  const byNode = new Map<string, Stop>();
  const byGroup = new Map<string, Stop>();
  for (const s of story.camera.stops) {
    if (s.target.kind === 'node') byNode.set(s.target.nodeId, s);
    if (s.target.kind === 'group') byGroup.set(s.target.groupId, s);
  }
  const hold = (sec: number) => sec * theme.motion.hold;
  const flight = (sec: number) => sec * theme.motion.flight;
  const stops: Stop[] = [
    {
      id: 'k-open',
      target: { kind: 'overview' },
      holdSec: hold(named ? 4.5 : 3.5),
      transitionSec: 0,
      easing: 'gentle',
    },
  ];
  const last = new Map(
    (plan.pages ?? []).map((page) => [page.photos[page.photos.length - 1], page]),
  );
  /** The page as a whole: so that everybody knows where they are, and what they have seen. */
  const pageStop = (which: 'to' | 'from', page: Page, part: Part) => {
    const id = `k-${which}-${page.photos[0]}`;
    const whole = pageBounds({ ...page, rotationDeg: 0 });
    stops.push({
      id,
      target: {
        kind: 'pose',
        pose: fitPose(whole, STAGE, 0.72, page.rotationDeg, theme.world.lean),
      },
      holdSec: hold(0.9),
      transitionSec: flight(1.9),
      easing: 'drift',
    });
    stopChapters.set(id, part.chapter.id);
  };
  for (const part of parts) {
    const own = byGroup.get(part.chapter.groupId);
    const opening = plan.openings.get(part.chapter.id);
    const id = `k-${part.chapter.id}`;
    stops.push({
      id,
      target: opening
        ? { kind: 'pose', pose: fitPose(opening, STAGE, 0.88, 0, theme.world.lean) }
        : { kind: 'group', groupId: part.chapter.groupId },
      holdSec: hold(own?.holdSec ?? 3.2),
      transitionSec: flight(own?.transitionSec ?? 2.6),
      easing: own?.easing ?? 'drift',
    });
    if (opening) stopChapters.set(id, part.chapter.id);
    for (const n of part.prints) {
      const s = byNode.get(n.id);
      if (!s) continue;
      const page = first.get(n.id);
      if (page) pageStop('to', page, part);
      stops.push({
        ...s,
        id: `k-${n.id}`,
        holdSec: hold(s.holdSec),
        transitionSec: flight(s.transitionSec),
      });
      const seen = last.get(n.id);
      if (seen) pageStop('from', seen, part);
    }
  }
  return stops;
}

// ---- Helpers ---------------------------------------------------------------------------------------

/** How wide a word's letters run, as a share of their height. */
const ADVANCE: Record<Word['role'], number> = {
  name: 0.6,
  years: 0.5,
  title: 0.48,
  subtitle: 0.74,
};

export function wordBounds(w: Word): Bounds {
  const width = w.text.length * w.size * ADVANCE[w.role];
  const half = w.size * 0.6;
  const minX = w.align === 'center' ? w.x - width / 2 : w.x;
  return { minX, maxX: minX + width, minY: w.y - half, maxY: w.y + half };
}

function shift(b: Bounds, dx: number, dy: number): Bounds {
  return { minX: b.minX + dx, maxX: b.maxX + dx, minY: b.minY + dy, maxY: b.maxY + dy };
}
