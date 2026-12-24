/**
 * What the look Postcards needs from the box: where its road map lies, what is on the folded map's
 * cover, and the dates that are stamped on it. Pure, and it only says what the box knows: a day that
 * nobody wrote down is never made up.
 */
import { type Bounds, clamp, fitPoints, type Lean, STAGE } from '@recherish/engine';
import type { Asset, Node, Pose, Project, Stop } from '@recherish/schema';
import type { Favorite } from './favorite.ts';
import { type LinePlan, numberWord } from './lineLayout.ts';
import { takenFor, yearSpan } from './parts.ts';

/** Where a map lies, its white edge included, and how it was folded. */
export interface SheetPlan {
  x: number;
  y: number;
  w: number;
  h: number;
  cols: number;
  rows: number;
  /** Folded, it is as large as the panel in this column and the middle row, with the cover on top. */
  cover: number;
  /** The keepsake opens on it folded, and it unfolds. */
  folded: boolean;
  /** On the cover, a line each, and under them when it was. */
  words: string[];
  when: string;
}

/** A hand stamp: each part's date, or at the end the whole of it. */
export interface StampPlan {
  id: string;
  act: number;
  /** It comes down as the camera gets here. */
  stop: string;
  x: number;
  y: number;
  /** Half its width across the ring. */
  r: number;
  deg: number;
  /** Round the ring, above and below. */
  top: string;
  foot: string;
  /** The largest word, and the small ones over and under it. */
  main: string;
  over: string;
  under: string;
  /** The one big one at the end. */
  last: boolean;
}

export type StampWords = Pick<StampPlan, 'top' | 'foot' | 'main' | 'over' | 'under'>;

// ---- What is known of the days ----------------------------------------------------------------------

/** When something was, as closely as anyone knows: the first and the last day it could have been. */
interface Known {
  from: string;
  to: string;
}

const DAY = 86_400_000;
/** A story that is over within this many days is a trip; a longer one is told in years. */
const TRIP_DAYS = 99;
/** A part longer than this is not named by the day it began. */
const PART_DAYS = 45;

function knownOf(story: Project, asset: Asset): Known | undefined {
  const at = takenFor(story, asset)?.slice(0, 10);
  if (!at) return undefined;
  // Words such as "summer 1994" mean any day of it. The middle one is only for sorting.
  const byCamera = asset.dateSource !== 'file_date' && asset.capturedAt?.slice(0, 10) === at;
  const { days } = asset.when ?? {};
  return byCamera || !days ? { from: at, to: at } : { ...days };
}

const daysFrom = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

function knownIn(story: Project, nodes: readonly Node[]): Known[] {
  const assets = new Map(story.assets.map((a) => [a.id, a]));
  return nodes.flatMap((n) => {
    const asset = n.kind === 'note' ? undefined : assets.get(n.assetId);
    const known = asset && knownOf(story, asset);
    return known ? [known] : [];
  });
}

/** The first and the last of them. */
function span(all: readonly Known[]): { first: Known; last: Known } | undefined {
  if (!all.length) return undefined;
  return {
    first: all.reduce((a, b) => (b.from < a.from || (b.from === a.from && b.to < a.to) ? b : a)),
    last: all.reduce((a, b) => (b.to > a.to || (b.to === a.to && b.from > a.from) ? b : a)),
  };
}

const exact = (k: Known) => k.from === k.to;
const year = (day: string) => day.slice(0, 4);
/** The year it was, when that much is known. */
const yearOf = (k: Known) => (year(k.from) === year(k.to) ? year(k.from) : undefined);

export interface Trip {
  /** Its first day, and how many there were. */
  first: string;
  days: number;
}

/** The trip this story is about: only when the days it began and ended are known. */
export function tripIn(story: Project): Trip | undefined {
  const all = span(knownIn(story, story.nodes));
  if (!all || !exact(all.first) || !exact(all.last)) return undefined;
  const days = daysFrom(all.first.from, all.last.to) + 1;
  return days <= TRIP_DAYS ? { first: all.first.from, days } : undefined;
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const monthOf = (day: string) => MONTHS[Number(day.slice(5, 7)) - 1] as string;
const short = (day: string) => monthOf(day).slice(0, 3).toUpperCase();
const dayOf = (day: string) => String(Number(day.slice(8, 10)));

// ---- Words ------------------------------------------------------------------------------------------

/** "Days 1 to 4", under a part's name; nothing when the days aren't known. */
export function daysOf(story: Project, nodes: readonly Node[]): string {
  const trip = tripIn(story);
  const part = span(knownIn(story, nodes));
  if (!trip || trip.days < 2 || !part || !exact(part.first) || !exact(part.last)) return '';
  const [a, b] = [part.first.from, part.last.to].map((d) => daysFrom(trip.first, d) + 1);
  return a === b ? `Day ${a}` : `Days ${a} to ${b}`;
}

/**
 * The stamp beside a part's name. None when nobody knows even the year, and it never says again what the
 * name says already.
 */
export function dateStamp(
  story: Project,
  nodes: readonly Node[],
  name = '',
): StampWords | undefined {
  const part = span(knownIn(story, nodes));
  if (!part) return undefined;
  const { first, last } = part;
  const from = yearOf(first);
  if (!from) return undefined;
  const nothing = { top: '', foot: '', main: from, over: '', under: '' };
  if (exact(first) && daysFrom(first.from, last.to) <= PART_DAYS) {
    const trip = tripIn(story);
    const counts = trip && trip.days > 1 && !/\bdays?\b/i.test(name);
    const nth = counts ? daysFrom(trip.first, first.from) + 1 : 0;
    return {
      ...nothing,
      top: nth ? `DAY ${numberWord(nth).toUpperCase()}` : monthOf(first.from).toUpperCase(),
      over: nth ? short(first.from) : '',
      main: dayOf(first.from),
      foot: from,
    };
  }
  if (name.includes(from)) return undefined;
  const to = yearOf(last);
  return to && to > from ? { ...nothing, under: `TO ${to}` } : nothing;
}

/** The one big stamp: how many days it was, or the year. On a memorial there is none. */
export function wholeStamp(story: Project): StampWords | undefined {
  if (story.meta.occasion === 'memorial') return undefined;
  const all = span(knownIn(story, story.nodes));
  if (!all) return undefined;
  const nothing = { top: '', foot: '', main: '', over: '', under: '' };
  const trip = tripIn(story);
  if (trip) {
    const [from, to] = [trip.first, all.last.to];
    const months = monthOf(from) === monthOf(to) ? monthOf(from) : `${short(from)} TO ${short(to)}`;
    const foot = year(from) === year(to) ? year(from) : `${year(from)} TO ${year(to)}`;
    return trip.days > 1
      ? { ...nothing, top: months.toUpperCase(), main: String(trip.days), under: 'DAYS', foot }
      : { ...nothing, top: 'ONE DAY', over: short(from), main: dayOf(from), foot };
  }
  const [from, to] = [yearOf(all.first), yearOf(all.last)];
  // A wedding and years of trips have both; under anyone else's name two years read like a headstone.
  // They are the same two as everywhere else: a marriage counts from its day, not from the oldest photo.
  const spans = ['anniversary', 'family_trip'].includes(story.meta.occasion);
  const both = spans ? yearSpan(story) : undefined;
  if (both) return { ...nothing, main: both[0], under: `TO ${both[1]}` };
  const last = to ?? from;
  return last ? { ...nothing, main: last } : undefined;
}

/** The first words, on the cover: with the number of days, when there is one to tell. */
export function coverWords(story: Project, fav: Favorite): { words: string[]; when: string } {
  const all = span(knownIn(story, story.nodes));
  const trip = tripIn(story);
  const { words, plain } = fav.opening;
  const asks = (what: RegExp) => words.some((w) => what.test(w));
  // Words that count what nobody knows give way to the plain ones.
  const said = (asks(/\{days\}/i) && !trip) || asks(/\{years\}/i) ? plain : words;
  const days = trip?.days ?? 0;
  const count = (w: string) => {
    const told = w
      .replace('{Days}', numberWord(days))
      .replace('{days}', numberWord(days).toLowerCase());
    return days === 1 ? told.replace(/\b([Dd]ay)s\b/, '$1') : told;
  };
  return { words: said.map(count), when: all ? whenOf(all.first, all.last) : '' };
}

/** "August 2025", "July to August 2025", "2012 to 2024": as much as is known. */
function whenOf(first: Known, last: Known): string {
  const [a, b] = [yearOf(first), yearOf(last)];
  if (!a || !b) return a ?? b ?? '';
  if (a !== b) return `${a} to ${b}`;
  const month = (k: Known) => (k.from.slice(0, 7) === k.to.slice(0, 7) ? monthOf(k.from) : '');
  const [m, n] = [month(first), month(last)];
  if (!m || !n) return a;
  // Most of a year is just that year.
  if (daysFrom(first.from, last.to) > 120) return a;
  return m === n ? `${m} ${a}` : `${m} to ${n} ${a}`;
}

// ---- Where the map lies ---------------------------------------------------------------------------------

/** Its white edge, as a share of its height. */
const EDGE = 0.0222;
/** Never a strip, never a tower. */
const SHAPE = [1.45, 2.3] as const;
const ROWS = 3;
/** A panel's width to its height: a folded map fits a glove box. */
const PANEL = 0.667;

/**
 * A sheet that all of the story lies on, with the story in the middle of it. With a `start`, where the
 * line begins, that place is well inside one panel of the middle row: the one the map is folded down
 * to, so that whoever draws the line waits under its cover.
 */
export function sheetFor(
  field: Bounds,
  start?: { x: number; y: number; reach: number },
): SheetPlan {
  const [wide, tall] = [field.maxX - field.minX, field.maxY - field.minY];
  const middle = { x: (field.minX + field.maxX) / 2, y: (field.minY + field.maxY) / 2 };
  let h = Math.max(tall, wide / SHAPE[1]) / (1 - EDGE * 2);
  let y = middle.y - h / 2;
  if (start) {
    // A little more country above or below, until it is in the middle row.
    for (let tries = 0; tries < 40; tries++, h *= 1.03) {
      const spare = (h * (1 - EDGE * 2) - tall) / 2;
      const [low, high] = [
        start.y + start.reach - (h * 2) / ROWS,
        start.y - start.reach - h / ROWS,
      ];
      y = clamp(middle.y - h / 2, low, Math.max(low, high));
      if (low <= high && Math.abs(y + h / 2 - middle.y) <= spare + 1) break;
    }
  }
  const least = Math.max(wide + h * EDGE * 2, h * SHAPE[0]);
  const plan = (x: number, w: number, cols: number, cover: number): SheetPlan => ({
    x,
    y,
    w,
    h,
    cols,
    rows: ROWS,
    cover,
    folded: false,
    words: [],
    when: '',
  });
  const wanted = (w: number) => clamp(Math.round(((w / h) * ROWS) / PANEL), 4, 14);
  if (!start) return plan(middle.x - least / 2, least, wanted(least), 0);
  let best = plan(middle.x - least / 2, least, wanted(least), 0);
  let score = Number.POSITIVE_INFINITY;
  for (let w = least; w < least * 1.4; w *= 1.02) {
    for (const cols of [-1, 0, 1].map((d) => clamp(wanted(w) + d, 4, 14))) {
      const panel = w / cols;
      if (panel < start.reach * 2) continue;
      for (let cover = 0; cover < cols; cover++) {
        // As near to the middle as it can lie with this panel under the start.
        const left = start.x + start.reach - (cover + 1) * panel;
        const x = clamp(middle.x - w / 2, left, start.x - start.reach - cover * panel);
        if (x > field.minX - h * EDGE + 1 || x + w < field.maxX + h * EDGE - 1) continue;
        const cost =
          w / least + Math.abs(x + w / 2 - middle.x) / w + Math.abs(cols - wanted(w)) * 0.03;
        if (cost >= score) continue;
        best = plan(x, w, cols, cover);
        score = cost;
      }
    }
  }
  return best;
}

/** Close on the folded map, and then as it lies open, all of it. */
export function sheetViews(sheet: SheetPlan, lean: Lean): { folded: Pose; open: Pose } {
  const panel = { w: sheet.w / sheet.cols, h: sheet.h / sheet.rows };
  const top = sheet.y + Math.floor(sheet.rows / 2) * panel.h;
  const box = (x: number, y: number, w: number, h: number): [number, number][] => [
    [x, y],
    [x + w, y],
    [x, y + h],
    [x + w, y + h],
  ];
  return {
    folded: fitPoints(
      box(sheet.x + sheet.cover * panel.w, top, panel.w, panel.h),
      STAGE,
      0.93,
      3,
      lean,
    ),
    open: fitPoints(box(sheet.x, sheet.y, sheet.w, sheet.h), STAGE, 0.93, 0, lean),
  };
}

/** What is printed near its edge, from the left and the right, as shares of its height: no stamp covers it. */
export const COMPASS = { x: 0.077, y: 0.845, r: 0.031 } as const;
export const RULER = { right: 0.27, y: 0.948, w: 0.178 } as const;

// ---- Where the stamps go -----------------------------------------------------------------------------

/** A part's stamp, in world units: half its ring, and the room it needs with its waves. */
export const STAMP = { r: 145, w: 560, h: 320 } as const;

/** The free place for the big stamp: large, low and to the right, as on a letter turned round. */
export function placeForStamp(
  within: Bounds,
  free: (box: { x: number; y: number; w: number; h: number; deg: number }) => boolean,
): { x: number; y: number; r: number } | undefined {
  const h = within.maxY - within.minY;
  for (const share of [0.12, 0.105, 0.09, 0.075, 0.062]) {
    const r = h * share;
    let best: { x: number; y: number; r: number } | undefined;
    let least = Number.POSITIVE_INFINITY;
    const step = r * 0.4;
    for (let x = within.maxX - r * 1.3; x > within.minX + r * 1.3; x -= step) {
      for (let y = within.maxY - r * 1.3; y > within.minY + r * 1.3; y -= step) {
        const cost = within.maxX - x + (within.maxY - y) * 0.6;
        if (cost >= least || !free({ x, y, w: r * 2.2, h: r * 2.2, deg: 0 })) continue;
        best = { x, y, r };
        least = cost;
      }
    }
    if (best) return best;
  }
  return undefined;
}

// ---- All of it on the map -----------------------------------------------------------------------------

/** Seconds to see the folded map, to unfold it, and to look at it before the car sets off. */
const FOLDED = 3.2;
const UNFOLDS = 3.2;
const OPEN = 0.7;

/**
 * Lays a finished story out on its map: the sheet, folded at first when all of the story is on it;
 * the first words on its cover; the whole of it at the end; and the one big stamp, where there is
 * room for it, which says what the years under the name would have said.
 */
export function ontoMap(
  story: Project,
  plan: LinePlan,
  stops: Stop[],
  opts: { stamped: boolean; hold: number; flight: number },
  free: (box: { x: number; y: number; w: number; h: number; deg: number }) => boolean,
): void {
  const { favorites, field, acts } = plan;
  const first = favorites[0] as Favorite;
  const start = { x: plan.opening.x, y: plan.opening.y };
  // It is folded round whoever draws the line: where the photos write the name it lies open.
  const folded = acts.length === 1 && first.opening.kind === 'unfolds' && plan.curves.length > 0;
  // Room for the car that waits there, in the thickness it has at this size.
  const reach = first.runner.size * plan.scale ** 0.6 * 0.62;
  // The car stops at the end of the line, and still on the map.
  const { x: endX } = plan.finish;
  const within = { ...field, maxX: Math.max(field.maxX, endX + reach * 1.4) };
  const sheet = sheetFor(within, folded ? { ...start, reach } : undefined);
  plan.sheet = sheet;
  const views = sheetViews(sheet, plan.lean);
  const see = (id: string, pose: Pose) => {
    const stop = stops.find((s) => s.id === id);
    const view = plan.framing.find((f) => f[0] === id);
    if (stop) stop.target = { kind: 'pose', pose };
    if (view) view[1] = pose;
    return stop;
  };
  if (acts.length === 1) see(plan.revealStop, views.open);
  if (folded) {
    Object.assign(sheet, { folded, ...coverWords(story, first) });
    plan.titles = plan.titles.filter((t) => t.kind !== 'opening');
    const cover = see('k-open', views.folded);
    if (cover) cover.holdSec = FOLDED * opts.hold;
    stops.splice(1, 0, {
      id: 'k-spread',
      target: { kind: 'pose', pose: views.open },
      holdSec: OPEN * opts.hold,
      transitionSec: UNFOLDS * opts.flight,
      easing: 'gentle',
    });
    plan.framing.splice(1, 0, ['k-spread', views.open]);
    plan.rests.splice(1, 0, ['k-spread', plan.home]);
  }
  const said = opts.stamped ? wholeStamp(story) : undefined;
  if (!said || acts.length > 1) return;
  const edge = sheet.h * EDGE * 1.6;
  const at = placeForStamp(
    {
      minX: sheet.x + edge,
      maxX: sheet.x + sheet.w - edge,
      minY: sheet.y + edge,
      maxY: sheet.y + sheet.h - edge,
    },
    (box) => {
      const [x, y] = [(box.x - sheet.x) / sheet.h, (box.y - sheet.y) / sheet.h];
      const r = box.w / 2 / sheet.h;
      const rose = Math.hypot(x - COMPASS.x, y - COMPASS.y) < r + COMPASS.r * 1.2;
      const ruler = y + r > RULER.y && x + r > sheet.w / sheet.h - RULER.right;
      // A name the line couldn't write is lettered under it, and keeps its room.
      const word = plan.titles.some((t) => {
        if (t.kind !== 'name') return false;
        const wide = Math.max(...t.lines.map((l) => l.length)) * t.size;
        const near = box.w / 2 + t.size * 0.4;
        const tall = (t.lines.length * t.size) / 2;
        return Math.abs(box.x - t.x) < wide / 2 + near && Math.abs(box.y - t.y) < tall + near;
      });
      return !rose && !ruler && !word && free(box);
    },
  );
  if (!at) return;
  plan.titles = plan.titles.filter((t) => t.kind !== 'years');
  plan.stamps = [
    ...(plan.stamps ?? []),
    { ...said, ...at, id: 'whole', act: 0, stop: plan.revealStop, deg: -11, last: true },
  ];
}
