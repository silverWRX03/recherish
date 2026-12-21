/**
 * The 1-click builder: photos in, a story out. Deterministic: same project and seed, same result.
 * Shapes the story by the occasion's arc (decision log ST1) and keeps everything a person did by hand:
 * notes, captions, turns, and prints they placed themselves (`pinned`).
 */
import { CARD_SIZE, PRINT_LONG_EDGE, rng } from '@recherish/engine';
import type { Asset, Chapter, Group, Mood, Node, Project, Stop } from '@recherish/schema';

interface Bucket {
  key: string;
  title: string;
  subtitle?: string;
  startDate?: string;
  endDate?: string;
  assets: Asset[];
}

const PACE: Record<Mood, { hold: number; transition: number; rate: number }> = {
  playful: { hold: 3.2, transition: 1.7, rate: 0.18 },
  building: { hold: 3.0, transition: 1.5, rate: 0.15 },
  quiet: { hold: 4.4, transition: 2.4, rate: 0.2 },
  horizon: { hold: 5, transition: 3, rate: 0.1 },
};
const NOTE_EXTRA_HOLD = 4.5;
const CHAPTER_GAP = 640;
const ROW_GAP = 760;
const CARD_GAP = 120;
const CELL_W = PRINT_LONG_EDGE * 1.02;
const CELL_H = PRINT_LONG_EDGE * 0.86;
const SCREEN_ASPECT = 16 / 9;

/** One cell of a word drawn on a grid: which column and row, and which letter it belongs to. */
export interface LetterCell {
  col: number;
  row: number;
  letter: number;
}

/** A word as a grid of cells, in reading order: letter by letter, then top to bottom, left to right. */
export interface LetterMask {
  cols: number;
  rows: number;
  cells: LetterCell[];
}

export interface BuildOptions {
  /**
   * For a name made of photos (reveal kind 'name'): the word's letter shapes as a grid with at most
   * `wanted` cells. Drawing the letters needs a font, so the app supplies it; the result is stored in
   * the project, which keeps playback independent of fonts.
   */
  letters?: (wanted: number) => LetterMask;
  /** Lay everything out afresh, letting go of where prints were put by hand. */
  rearrange?: boolean;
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

export function buildStory(project: Project, options: BuildOptions = {}): Project {
  const media = project.assets.filter((a) => a.type === 'image' || a.type === 'video');
  const existing = new Map(project.nodes.map((n) => [n.id, n]));
  const oldChapters = new Map(project.chapters.map((c) => [c.id, c]));

  const dated = media.filter((a) => a.capturedAt).sort(byDate);
  const undated = media.filter((a) => !a.capturedAt).sort(byName);
  const name = project.meta.subjects[0] ?? '';

  let buckets: Bucket[];
  let loose: Asset[] = [];
  if (dated.length === 0) {
    buckets = chunkBuckets(undated);
  } else {
    buckets = project.meta.birthday
      ? ageBuckets(dated, project.meta.birthday, name)
      : yearBuckets(dated);
    loose = undated;
  }

  const moods = arc(buckets.length);
  const groups: Group[] = [
    project.groups.find((g) => g.parentId === null && g.id === 'root') ?? rootGroup(),
  ];
  const chapters: Chapter[] = [];
  const nodes: Node[] = [];
  const stops: Stop[] = [
    {
      id: 's-open',
      target: { kind: 'overview' },
      holdSec: 3.5,
      transitionSec: 0,
      easing: 'gentle',
    },
  ];

  const spell =
    project.reveal.kind === 'name' && options.letters !== undefined && buckets.length > 0;
  const keepPlaces = !options.rearrange;
  const layout = spell
    ? planName(
        buckets,
        project.seed,
        (options.letters as NonNullable<BuildOptions['letters']>)(
          buckets.reduce((n, b) => n + 1 + b.assets.length, 0),
        ),
      )
    : planPiles(buckets, project.seed);
  if (spell) (stops[0] as Stop).holdSec = 4.5; // the name, whole, before the camera dives in

  buckets.forEach((b, i) => {
    const mood = moods[i] as Mood;
    const plan = layout.chapters[i] as ChapterPlan;
    const groupId = `g-${b.key}`;
    const chapterId = `c-${b.key}`;
    groups.push({
      id: groupId,
      parentId: 'root',
      transform: { x: plan.group.x, y: plan.group.y, scale: 1, rotationDeg: 0 },
    });

    const old = oldChapters.get(chapterId);
    chapters.push({
      id: chapterId,
      groupId,
      order: i,
      title: old?.title ?? b.title,
      ...((old?.subtitle ?? b.subtitle) ? { subtitle: old?.subtitle ?? b.subtitle } : {}),
      ...(b.startDate ? { startDate: b.startDate } : {}),
      ...(b.endDate ? { endDate: b.endDate } : {}),
      mood,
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

    const inPile: Node[] = [];
    b.assets.forEach((asset, k) => {
      const node = keepHandWork(
        existing.get(nodeId(asset)),
        asset,
        { groupId, chapterId, transform: plan.prints[k] as Place },
        keepPlaces,
      );
      nodes.push(node);
      inPile.push(node);
    });

    // Camera: the chapter, then a few of its prints, always including notes in the story.
    const pace = PACE[mood];
    stops.push({
      id: `s-${b.key}`,
      target: { kind: 'group', groupId },
      holdSec: 3.2,
      transitionSec: 2.6,
      easing: 'drift',
    });
    for (const n of featured(inPile, pace.rate)) {
      const hasNote = Boolean(n.back?.inStory && (n.back.note?.trim() || n.back.voiceAssetId));
      stops.push({
        id: `s-${n.id}`,
        target: { kind: 'node', nodeId: n.id },
        holdSec: pace.hold + (hasNote ? NOTE_EXTRA_HOLD : 0),
        transitionSec: pace.transition,
        easing: mood === 'quiet' ? 'drift' : 'gentle',
      });
    }
  });

  // Photos with no date wait in their own pile below the story, out of Watch.
  if (loose.length) {
    const r = rng(project.seed, 'loose');
    const groupId = 'g-unsure';
    groups.push({
      id: groupId,
      parentId: 'root',
      transform: { x: layout.left + 360, y: layout.bottom + ROW_GAP, scale: 1, rotationDeg: 0 },
    });
    nodes.push({
      id: 'card-unsure',
      kind: 'note',
      style: 'note',
      text: 'Not sure when',
      groupId,
      transform: { x: -360, y: 0, scale: 1, rotationDeg: -1.5 },
      quarterTurns: 0,
    });
    loose.forEach((asset, k) => {
      nodes.push(
        keepHandWork(
          existing.get(nodeId(asset)),
          asset,
          {
            groupId,
            transform: {
              x: (k % 10) * PRINT_LONG_EDGE * 0.55 + r.range(-20, 20),
              y: Math.floor(k / 10) * PRINT_LONG_EDGE * 0.5 + r.range(-20, 20),
              scale: 0.85,
              rotationDeg: r.range(-6, 6),
            },
          },
          keepPlaces,
        ),
      );
    });
  }

  return {
    ...project,
    groups,
    chapters,
    nodes,
    camera: {
      stops,
      ending: project.meta.occasion === 'memorial' ? 'gentle_settle' : 'open_horizon',
      endingSec: project.camera.endingSec || 12,
    },
  };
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
function planPiles(buckets: Bucket[], seed: number): Layout {
  const piles = buckets.map((b) => {
    const cols = Math.max(1, Math.ceil(Math.sqrt(b.assets.length * 1.15)));
    const rows = Math.max(1, Math.ceil(b.assets.length / cols));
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
    const prints = b.assets.map((_, k) => {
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
  return { chapters, left: tableLeft(spots, piles), bottom: tableBottom(spots, piles) };
}

/** World units per cell of a name made of photos: prints overlap a little, as in a real pile. */
export const NAME_CELL = PRINT_LONG_EDGE * 0.9;

/**
 * A name made of photos (how-it-plays.md, Reveals): the chapters fill the letters in reading order,
 * each with its card first. When there are more photos than cells, the rest lie on top, inside
 * their own chapter's part of the letters, so every photo is still there to find.
 */
function planName(buckets: Bucket[], seed: number, mask: LetterMask): Layout {
  const cells = mask.cells.length ? mask.cells : [{ col: 0, row: 0, letter: 0 }];
  const world = (c: LetterCell) => ({
    x: (c.col + 0.5 - mask.cols / 2) * NAME_CELL,
    y: (c.row + 0.5 - mask.rows / 2) * NAME_CELL,
  });
  const total = buckets.reduce((n, b) => n + 1 + b.assets.length, 0);
  const printScale = (NAME_CELL * 1.12) / PRINT_LONG_EDGE;
  const cardScale = (NAME_CELL * 1.2) / CARD_SIZE.width;
  let used = 0;
  let before = 0;
  const chapters = buckets.map((b, i): ChapterPlan => {
    const r = rng(seed, `name:${b.key}`);
    before += 1 + b.assets.length;
    const end =
      i === buckets.length - 1 ? cells.length : Math.round((cells.length * before) / total);
    const start = Math.min(used, cells.length - 1);
    const mine = cells.slice(start, Math.max(end, start + 1)).map(world);
    used = Math.max(end, start + 1);
    const group = {
      x: mine.reduce((s, p) => s + p.x, 0) / mine.length,
      y: mine.reduce((s, p) => s + p.y, 0) / mine.length,
    };
    const at = (slot: number, spread: number, onTop = false): Place => {
      const p = mine[slot % mine.length] as { x: number; y: number };
      return {
        x: p.x - group.x + r.range(-spread, spread) * NAME_CELL,
        y: p.y - group.y + r.range(-spread, spread) * NAME_CELL,
        scale: printScale * (onTop ? 0.9 : 1),
        rotationDeg: r.range(-3, 3),
      };
    };
    const first = at(0, 0.04);
    const card = { ...first, scale: cardScale, rotationDeg: r.range(-1.5, 1.5) };
    const prints = b.assets.map((_, k) => {
      const slot = k + 1;
      // Past the last cell, lie on top of an earlier one in this chapter.
      return slot < mine.length ? at(slot, 0.06) : at(slot * 7, 0.28, true);
    });
    return { group, card, prints };
  });
  return {
    chapters,
    left: -(mask.cols / 2) * NAME_CELL,
    bottom: (mask.rows / 2) * NAME_CELL,
  };
}

interface PileSize {
  w: number;
  h: number;
}

/**
 * Centres for each pile, in reading order: left to right, then the next row down. Rows are
 * centred. The number of rows is whichever makes the whole table closest to a screen's shape.
 */
export function arrange(piles: readonly PileSize[]): { x: number; y: number }[] {
  if (piles.length === 0) return [];
  let best: { x: number; y: number }[] = [];
  let bestScore = Number.POSITIVE_INFINITY;
  for (let rows = 1; rows <= piles.length; rows++) {
    const perRow = Math.ceil(piles.length / rows);
    const lines: PileSize[][] = [];
    for (let k = 0; k < piles.length; k += perRow) lines.push(piles.slice(k, k + perRow));
    const widths = lines.map((l) => l.reduce((s, p) => s + p.w, 0) + CHAPTER_GAP * (l.length - 1));
    const heights = lines.map((l) => Math.max(...l.map((p) => p.h)));
    const W = Math.max(...widths);
    const H = heights.reduce((s, h) => s + h, 0) + ROW_GAP * (lines.length - 1);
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
        x += p.w + CHAPTER_GAP;
      }
      y += rowH + ROW_GAP;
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

export const nodeId = (asset: Asset) => `n-${asset.id}`;

function keepHandWork(
  old: Node | undefined,
  asset: Asset,
  fresh: { groupId: string; chapterId?: string; transform: Node['transform'] },
  keepPlace = true,
): Node {
  const pinned = keepPlace && old?.pinned === true;
  const common = {
    id: nodeId(asset),
    groupId: pinned && old ? old.groupId : fresh.groupId,
    ...(fresh.chapterId ? { chapterId: fresh.chapterId } : {}),
    transform: pinned && old ? old.transform : fresh.transform,
    quarterTurns: old?.quarterTurns ?? 0,
    ...(old?.caption ? { caption: old.caption } : {}),
    ...(old?.back ? { back: old.back } : {}),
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
    };
  }
  return {
    ...common,
    kind: 'photo',
    assetId: asset.id,
    ...(old?.kind === 'photo' && old.focal ? { focal: old.focal } : {}),
  };
}

/** Evenly spread picks through a pile, plus every print whose note is in the story. */
function featured(pile: Node[], rate: number): Node[] {
  if (pile.length === 0) return [];
  const want = Math.min(
    pile.length,
    Math.max(Math.min(pile.length, 3), Math.round(pile.length * rate)),
    12,
  );
  const picked = new Set<number>();
  for (let j = 0; j < want; j++) picked.add(Math.floor(((j + 0.5) * pile.length) / want));
  pile.forEach((n, i) => {
    if (n.back?.inStory && (n.back.note?.trim() || n.back.voiceAssetId) && picked.size < 30)
      picked.add(i);
  });
  return [...picked].sort((a, b) => a - b).map((i) => pile[i] as Node);
}

/** The story's shape: playful early, building, quiet near the end (ST1). */
export function arc(count: number): Mood[] {
  if (count <= 0) return [];
  if (count === 1) return ['building'];
  return Array.from({ length: count }, (_, i) =>
    i === 0 ? 'playful' : i === count - 1 ? 'quiet' : 'building',
  );
}

const AGE_BANDS: { from: number; to: number; key: string; title: string }[] = [
  { from: 0, to: 4, key: 'age-0-4', title: 'The early years' },
  { from: 5, to: 9, key: 'age-5-9', title: 'School days' },
  { from: 10, to: 13, key: 'age-10-13', title: 'Growing up' },
  { from: 14, to: 200, key: 'age-14', title: 'These last years' },
];

export function ageAt(birthday: string, when: string): number {
  const [by, bm, bd] = birthday.split('-').map(Number) as [number, number, number];
  const d = new Date(when);
  let age = d.getUTCFullYear() - by;
  const m = d.getUTCMonth() + 1;
  if (m < bm || (m === bm && d.getUTCDate() < bd)) age -= 1;
  return age;
}

function ageBuckets(dated: Asset[], birthday: string, name: string): Bucket[] {
  const before: Asset[] = [];
  const bands = AGE_BANDS.map((b) => ({ ...b, assets: [] as Asset[], maxAge: b.from }));
  for (const a of dated) {
    const age = ageAt(birthday, a.capturedAt as string);
    if (age < 0) {
      before.push(a);
      continue;
    }
    const band =
      bands.find((b) => age >= b.from && age <= b.to) ?? (bands.at(-1) as (typeof bands)[number]);
    band.assets.push(a);
    band.maxAge = Math.max(band.maxAge, age);
  }
  const out: Bucket[] = [];
  if (before.length) {
    out.push({
      key: 'before',
      title: name ? `Before ${name}` : 'Before',
      ...span(before),
      assets: before,
    });
  }
  for (const b of bands) {
    if (!b.assets.length) continue;
    const to = Math.min(b.to, b.maxAge);
    out.push({
      key: b.key,
      title: b.title,
      subtitle: b.from === to ? `Age ${to}` : `Ages ${b.from} to ${to}`,
      ...span(b.assets),
      assets: b.assets,
    });
  }
  return out;
}

function yearBuckets(dated: Asset[]): Bucket[] {
  const byYear = new Map<number, Asset[]>();
  for (const a of dated) {
    const y = new Date(a.capturedAt as string).getUTCFullYear();
    byYear.set(y, [...(byYear.get(y) ?? []), a]);
  }
  const years = [...byYear.keys()].sort((a, b) => a - b);
  const n = dated.length;
  const k = n < 12 ? 1 : Math.min(6, Math.max(2, Math.round(n / 45)), years.length);
  const out: Bucket[] = [];
  let current: number[] = [];
  let count = 0;
  let made = 0;
  years.forEach((y, i) => {
    current.push(y);
    count += byYear.get(y)?.length ?? 0;
    const left = years.length - i - 1;
    const groupsAfterThis = k - made - 1;
    const target = ((made + 1) * n) / k;
    // Close on the last year; when every remaining group needs one of the remaining years; or when
    // this group has its share (unless it's the last group, which takes the rest).
    const close =
      left === 0 || left === groupsAfterThis || (count >= target && groupsAfterThis > 0);
    if (close) {
      const first = current[0] as number;
      const last = current.at(-1) as number;
      const assets = current.flatMap((yy) => byYear.get(yy) ?? []);
      out.push({
        key: `years-${first}-${last}`,
        title: first === last ? `${first}` : `${first} to ${last}`,
        ...span(assets),
        assets,
      });
      made += 1;
      current = [];
    }
  });
  return out;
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

function span(assets: Asset[]): { startDate?: string; endDate?: string } {
  const dates = assets.map((a) => a.capturedAt).filter(Boolean) as string[];
  if (!dates.length) return {};
  const sorted = [...dates].sort();
  return {
    startDate: (sorted[0] as string).slice(0, 10),
    endDate: (sorted.at(-1) as string).slice(0, 10),
  };
}

function byDate(a: Asset, b: Asset): number {
  return (a.capturedAt as string).localeCompare(b.capturedAt as string) || byName(a, b);
}

function byName(a: Asset, b: Asset): number {
  return (a.originalName ?? a.id).localeCompare(b.originalName ?? b.id, 'en', { numeric: true });
}

function rootGroup(): Group {
  return { id: 'root', parentId: null, transform: { x: 0, y: 0, scale: 1, rotationDeg: 0 } };
}
