/**
 * The 1-click builder: photos in, a story out. Deterministic: same project and seed, same result.
 * Shapes the story by the occasion's arc (decision log ST1) and keeps everything a person did by hand:
 * notes, captions, turns, and prints they placed themselves (`pinned`).
 */
import { CARD_SIZE, rng } from '@recherish/engine';
import {
  type Asset,
  type Chapter,
  type Group,
  type Node,
  type Project,
  takenAt,
} from '@recherish/schema';
import type { Meta } from './dates.ts';
import { type Bucket, partsFor } from './parts.ts';
import {
  ASIDE_GAP,
  ASIDE_INSET,
  asideCard,
  asideSlot,
  asideSlots,
  assetsOn,
  byName,
  CELL_H,
  CELL_W,
  isAside,
  isLeftOut,
  LEFT_OUT,
  type Print,
  printsOf,
  ROW_GAP,
  spread,
  UNSURE,
} from './piles.ts';
import { retell } from './retell.ts';
import { byHandIn, follow, type Home, keptParts, type Pile, straysOf } from './same.ts';
import { newStacks, tuck, under } from './stacks.ts';
import { withoutGhosts } from './whole.ts';
import { isOurs } from './words.ts';

const CHAPTER_GAP = 640;
const CARD_GAP = 120;
const SCREEN_ASPECT = 16 / 9;

export interface BuildOptions {
  /** Lay everything out afresh, letting go of where prints were put by hand. */
  rearrange?: boolean;
  /** What was on the lid when the piles were made, when it has just been written again. */
  was?: Meta;
}

interface Place {
  x: number;
  y: number;
  scale: number;
  rotationDeg: number;
}

interface ChapterPlan {
  group: { x: number; y: number };
  card: Place;
  prints: Place[];
}

/** The photos and movies in the story, and the parts their dates make. */
function sorted(project: Project, { rearrange, was }: BuildOptions) {
  const existing = new Map(project.nodes.map((n) => [n.id, n]));
  // What was left out stays out: no chapter is made for it, and its pile keeps it as it lies. A picture
  // of a screen starts there. Once it has a print, where that lies is the person's own business.
  const shown = project.assets.filter((a) => a.type === 'image' || a.type === 'video');
  // A stack is one photo in the story: what lies under another goes where that one goes.
  const beneath = newStacks(project, shown);
  for (const n of project.nodes) {
    const top = under(n);
    if (top !== undefined) beneath.set(n.id, top);
  }
  const prints = printsOf(project, shown);
  const all = prints.filter((p) => !beneath.has(p.id));
  const stacked = prints.filter((p) => beneath.has(p.id));
  const isOut = ({ id, asset }: Print) => {
    const print = existing.get(id);
    return print ? isLeftOut(print) : asset.look?.screenshot === true;
  };
  const media = all.filter((p) => !isOut(p));
  const leftOut = all.filter(isOut);
  // The parts are made by the photos and movies: two scenes of one movie are still one.
  const told = assetsOn(media);

  // A date that is only the file's own counts as none: those prints wait in "Not sure when".
  const known = goesByNames(project, told) ? [] : told.filter((a) => takenAt(a));
  const dated = known.sort(byDate);
  const undated = told.filter((a) => !dated.length || !takenAt(a)).sort(byName);
  const buckets = dated.length
    ? partsFor(dated, project.meta, rearrange ? undefined : byHandIn(project, was))
    : chunkBuckets(undated);
  const loose = dated.length ? undated : [];
  return { existing, media, leftOut, loose, buckets, stacked, beneath };
}

/**
 * A box told in the order of the files' names, because nothing in it had a date, stays that way until half
 * of the photos have one. The first date written on a back mustn't send all the others to "Not sure when".
 */
function goesByNames(project: Project, media: readonly Asset[]): boolean {
  if (!project.chapters.length || project.chapters.some((c) => c.startDate)) return false;
  const known = media.filter((a) => takenAt(a));
  const byCamera = known.some((a) => a.capturedAt && a.dateSource !== 'file_date');
  return !byCamera && known.length * 2 < media.length;
}

/** The parts the photos in a box make by their dates, whatever lies where on the table. */
export function partsByDate(project: Project, was: Meta = project.meta): Bucket[] {
  return sorted(project, { was }).buckets;
}

export function buildStory(project: Project, options: BuildOptions = {}): Project {
  const { was = project.meta } = options;
  const { existing, media, leftOut, stacked, beneath, ...found } = sorted(project, options);
  // Every scene of a movie goes where the movie goes, beside its first one.
  const on = new Map<Asset, Print[]>();
  for (const p of media) on.set(p.asset, [...(on.get(p.asset) ?? []), p]);
  const withScenes = (assets: readonly Asset[]) => assets.flatMap((a) => on.get(a) ?? []);
  let buckets = found.buckets.map(
    ({ assets, ...part }): Pile => ({ ...part, prints: withScenes(assets) }),
  );
  let loose = withScenes(found.loose);
  const oldChapters = new Map(project.chapters.map((c) => [c.id, c]));
  // The parts change as photos come in. What was sorted by hand goes along with its part, and a part
  // nothing else would make any more stays for what was put in it.
  const kept = options.rearrange ? [] : keptParts(project, buckets, media, was);
  if (kept.length) {
    const taken = new Set(kept.flatMap((b) => b.prints));
    buckets = [
      ...kept,
      ...buckets.map((b) => ({ ...b, prints: b.prints.filter((p) => !taken.has(p)) })),
    ].sort((a, b) => ((a.startDate ?? '') < (b.startDate ?? '') ? -1 : a.startDate ? 1 : 0));
    loose = loose.filter((p) => !taken.has(p));
  }

  const groups: Group[] = [
    project.groups.find((g) => g.parentId === null && g.id === 'root') ?? rootGroup(),
  ];
  const chapters: Chapter[] = [];
  const nodes: Node[] = [];

  const keepPlaces = !options.rearrange;
  const layout = planPiles(buckets, project.seed);
  const { homes, came } = follow(project, buckets, was);
  // Only while one without a date really waits there: with all of them put into parts by hand there is no such
  // pile, and one that has a date and was put with them goes by it again.
  const waits = ({ id }: Print) => {
    const old = existing.get(id);
    return !(keepPlaces && old?.pinned === true && homes.has(old.groupId));
  };
  if (loose.some(waits)) homes.set(UNSURE, { groupId: UNSURE });
  const strays = straysOf(project, was);
  /** Where a print moved by hand stays: nowhere, when its own pile isn't where its date is any more. */
  const homeOf = ({ id }: Print, fresh: Home): Home | undefined => {
    const old = existing.get(id);
    const home = keepPlaces && old?.pinned === true ? homes.get(old.groupId) : undefined;
    const gone = home && home.groupId !== fresh.groupId && !isAside(old?.groupId ?? '');
    return gone && !strays.has(id) ? undefined : home;
  };

  buckets.forEach((b, i) => {
    const plan = layout.chapters[i] as ChapterPlan;
    const groupId = `g-${b.key}`;
    const chapterId = `c-${b.key}`;
    groups.push({
      id: groupId,
      parentId: 'root',
      transform: { x: plan.group.x, y: plan.group.y, scale: 1, rotationDeg: 0 },
    });

    const old = oldChapters.get(chapterId);
    const from = came.get(b.key);
    // Words a person wrote on the card stay; ours are always the right ones for the photos in it.
    const named = old ? (old.named ? old.title : undefined) : from?.title;
    const written = [old?.subtitle, from?.subtitle].find((words) => words && !isOurs(words));
    const subtitle = written ?? b.subtitle;
    const { favoriteId, colors } = old ?? from ?? {};
    chapters.push({
      id: chapterId,
      groupId,
      order: i,
      title: named ?? b.title,
      ...(named === undefined ? {} : { named: true }),
      ...(subtitle ? { subtitle } : {}),
      ...(b.startDate ? { startDate: b.startDate } : {}),
      ...(b.endDate ? { endDate: b.endDate } : {}),
      mood: 'building',
      ...(favoriteId ? { favoriteId } : {}),
      ...(favoriteId && colors ? { colors } : {}),
    });

    const cardId = `card-${b.key}`;
    const oldCard = existing.get(cardId);
    nodes.push({
      id: cardId,
      kind: 'note',
      style: 'chapter_card',
      text: '',
      groupId,
      chapterId,
      transform: keepPlaces && oldCard?.pinned ? oldCard.transform : plan.card,
      quarterTurns: 0,
      ...(keepPlaces && oldCard?.pinned ? { pinned: true } : {}),
    });

    b.prints.forEach((print, k) => {
      const fresh = { groupId, chapterId, transform: plan.prints[k] as Place };
      nodes.push(keepHandWork(existing.get(print.id), print, fresh, homeOf(print, fresh)));
    });
  });

  // Photos with no date wait in their own pile below the story, out of Watch: those nobody has put into a
  // part. With none left waiting there is no pile.
  const waiting = loose.filter((print) => {
    const home = homeOf(print, { groupId: UNSURE });
    if (!home || home.groupId === UNSURE) return true;
    const fresh = { ...home, transform: asideSlot(0, rng(project.seed, 'loose')) };
    nodes.push(keepHandWork(existing.get(print.id), print, fresh, home));
    return false;
  });
  let unsureRight = 0;
  if (waiting.length) {
    const r = rng(project.seed, 'loose');
    groups.push({
      id: UNSURE,
      parentId: 'root',
      transform: {
        x: layout.left + ASIDE_INSET,
        y: layout.bottom + ROW_GAP,
        scale: 1,
        rotationDeg: 0,
      },
    });
    nodes.push(asideCard(UNSURE));
    for (const { print, transform } of spread(waiting, r)) {
      const fresh = { groupId: UNSURE, transform };
      nodes.push(keepHandWork(existing.get(print.id), print, fresh, homeOf(print, fresh)));
      unsureRight = Math.max(unsureRight, transform.x);
    }
  }

  // What was left out lies beside them, just as it was put there.
  if (leftOut.length) {
    const r = rng(project.seed, 'out');
    const beside = waiting.length ? unsureRight + ASIDE_GAP : 0;
    groups.push({
      id: LEFT_OUT,
      parentId: 'root',
      transform: {
        x: layout.left + ASIDE_INSET + beside,
        y: layout.bottom + ROW_GAP,
        scale: 1,
        rotationDeg: 0,
      },
    });
    nodes.push(asideCard(LEFT_OUT));
    const lying = leftOut.flatMap((p) => existing.get(p.id) ?? []);
    const slots = asideSlots(keepPlaces ? lying.map((n) => n.transform) : [], r);
    for (const print of leftOut) {
      const old = existing.get(print.id);
      if (old && keepPlaces) nodes.push(old);
      else {
        const transform = slots.next().value;
        const fresh = { groupId: LEFT_OUT, transform };
        nodes.push(old ? { ...old, transform } : keepHandWork(undefined, print, fresh, undefined));
      }
    }
  }

  for (const lies of stacked) {
    const loosely = { groupId: 'root', transform: asideSlot(0, rng(project.seed, 'loose')) };
    const print = keepHandWork(existing.get(lies.id), lies, loosely, undefined);
    nodes.push({ ...print, under: beneath.get(lies.id) } as Node);
  }
  const whole = withoutGhosts(tuck({ ...project, groups, chapters, nodes }), oldChapters);
  return retell(whole, { afresh: true });
}

interface Layout {
  chapters: ChapterPlan[];
  /** Left and bottom edges of the story, to set the undated pile below it. */
  left: number;
  bottom: number;
}

/**
 * Each chapter is a pile with its card on the left. Piles are laid out like sorting photos on a
 * table: in reading order, in as many rows as make the whole table about the shape of a screen.
 */
function planPiles(buckets: readonly Pile[], seed: number): Layout {
  const piles = buckets.map((b) => {
    const cols = Math.max(1, Math.ceil(Math.sqrt(b.prints.length * 1.15)));
    const rows = Math.max(1, Math.ceil(b.prints.length / cols));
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
  const spots = arrange(piles);
  const chapters = buckets.map((b, i): ChapterPlan => {
    const r = rng(seed, `chapter:${b.key}`);
    const { cols, pileW, pileH, cardScale, cardW } = piles[i] as (typeof piles)[number];
    const spot = spots[i] as { x: number; y: number };
    // The group's origin is the pile's centre; the card sits to its left.
    const group = { x: spot.x + (cardW + CARD_GAP) / 2, y: spot.y + Math.round(r.range(-50, 50)) };
    const card = {
      x: -pileW / 2 - CARD_GAP - cardW / 2,
      y: 0,
      scale: cardScale,
      rotationDeg: r.range(-2, 2),
    };
    const prints = b.prints.map((_, k) => {
      const col = k % cols;
      const row = Math.floor(k / cols);
      const jitterX = r.range(-0.16, 0.16) * CELL_W;
      const jitterY = r.range(-0.16, 0.16) * CELL_H;
      return {
        x: -pileW / 2 + CELL_W * (col + 0.5) + jitterX,
        y: -pileH / 2 + CELL_H * (row + 0.5) + jitterY,
        scale: 1,
        rotationDeg: r.range(-4, 4),
      };
    });
    return { group, card, prints };
  });
  // With everything left out there is no story to lie beside.
  if (!piles.length) return { chapters, left: 0, bottom: 0 };
  return { chapters, left: tableLeft(spots, piles), bottom: tableBottom(spots, piles) };
}

export interface PileSize {
  w: number;
  h: number;
}

/**
 * Centres for each pile, in reading order: left to right, then the next row down. Rows are
 * centred. The number of rows is whichever makes the whole table closest to a screen's shape.
 */
export function arrange(
  piles: readonly PileSize[],
  gap: { x: number; y: number } = { x: CHAPTER_GAP, y: ROW_GAP },
): { x: number; y: number }[] {
  if (piles.length === 0) return [];
  let best: { x: number; y: number }[] = [];
  let bestScore = Number.POSITIVE_INFINITY;
  for (let rows = 1; rows <= piles.length; rows++) {
    const perRow = Math.ceil(piles.length / rows);
    const lines: PileSize[][] = [];
    for (let k = 0; k < piles.length; k += perRow) lines.push(piles.slice(k, k + perRow));
    const widths = lines.map((l) => l.reduce((s, p) => s + p.w, 0) + gap.x * (l.length - 1));
    const heights = lines.map((l) => Math.max(...l.map((p) => p.h)));
    const W = Math.max(...widths);
    const H = heights.reduce((s, h) => s + h, 0) + gap.y * (lines.length - 1);
    const score = Math.abs(Math.log(W / H / SCREEN_ASPECT));
    if (score >= bestScore - 1e-9) continue;
    bestScore = score;
    best = [];
    let y = -H / 2;
    lines.forEach((line, li) => {
      const rowH = heights[li] as number;
      let x = -(widths[li] as number) / 2;
      for (const p of line) {
        best.push({ x: x + p.w / 2, y: y + rowH / 2 });
        x += p.w + gap.x;
      }
      y += rowH + gap.y;
    });
  }
  return best;
}

function tableLeft(spots: { x: number }[], piles: PileSize[]): number {
  return Math.min(...spots.map((s, i) => s.x - (piles[i] as PileSize).w / 2));
}

function tableBottom(spots: { y: number }[], piles: PileSize[]): number {
  return Math.max(...spots.map((s, i) => s.y + (piles[i] as PileSize).h / 2));
}

/**
 * A print as the builder lays it, keeping what a person did by hand. A print put somewhere by hand
 * stays there, in the pile it was put in, or in the one that pile has become (`same.ts`).
 */
function keepHandWork(
  old: Node | undefined,
  { id, asset }: Print,
  fresh: Home & { transform: Node['transform'] },
  home: Home | undefined,
): Node {
  const pinned = home !== undefined;
  const { groupId, chapterId } = home ?? fresh;
  const common = {
    id,
    groupId,
    ...(chapterId ? { chapterId } : {}),
    transform: pinned && old ? old.transform : fresh.transform,
    quarterTurns: old?.quarterTurns ?? 0,
    ...(old?.caption ? { caption: old.caption } : {}),
    ...(old?.back ? { back: old.back } : {}),
    ...(old && old.kind !== 'note' && old.picked ? { picked: true } : {}),
    ...(old && old.kind !== 'note' && old.under !== undefined ? { under: old.under } : {}),
    ...(old && old.kind !== 'note' && old.seen ? { seen: old.seen } : {}),
    ...(old && old.kind !== 'note' && old.hadStop !== undefined ? { hadStop: old.hadStop } : {}),
    ...(pinned ? { pinned: true } : {}),
    ...(old?.seriesId ? { seriesId: old.seriesId } : {}),
    ...(old?.pairId ? { pairId: old.pairId } : {}),
  };
  if (asset.type === 'video') {
    return {
      ...common,
      kind: 'video',
      assetId: asset.id,
      ...(old?.kind === 'video' && old.videoPart ? { videoPart: old.videoPart } : {}),
      ...(old?.kind === 'video' && old.silent ? { silent: true } : {}),
    };
  }
  return {
    ...common,
    kind: 'photo',
    assetId: asset.id,
    ...(old?.kind === 'photo' && old.focal ? { focal: old.focal } : {}),
  };
}

const WORDS = ['one', 'two', 'three', 'four', 'five', 'six'];

function chunkBuckets(assets: Asset[]): Bucket[] {
  if (!assets.length) return [];
  const k = assets.length < 12 ? 1 : Math.min(6, Math.max(2, Math.round(assets.length / 45)));
  const size = Math.ceil(assets.length / k);
  return Array.from({ length: k }, (_, i) => ({
    key: `part-${i + 1}`,
    title: k === 1 ? 'The photos' : `Part ${WORDS[i]}`,
    assets: assets.slice(i * size, (i + 1) * size),
  })).filter((b) => b.assets.length);
}

function byDate(a: Asset, b: Asset): number {
  // By the moment, not the letters: summer and winter are written with different offsets.
  return Date.parse(takenAt(a) as string) - Date.parse(takenAt(b) as string) || byName(a, b);
}

function rootGroup(): Group {
  return { id: 'root', parentId: null, transform: { x: 0, y: 0, scale: 1, rotationDeg: 0 } };
}
