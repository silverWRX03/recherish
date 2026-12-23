/**
 * The parts of a story: which stretches of time the photos fall into, for this person and this occasion.
 * A life goes by ages, a baby's by seasons, a couple's from their wedding day, a working life from the first
 * day at work, a trip by its days and a party by its longest pauses.
 *
 * A part's key says which stretch it is, so that the same part is found again when photos are added:
 *
 *     before            before the day on the lid; `before-4`: and up to age 4
 *     age-5-9, age-14   those ages; from that age on
 *     years-2008-2015   those years
 *     days-A-B          those days (20260610), or minutes (202606101830)
 *     part-1            no dates at all: the photos in the order of their names (`build.ts`)
 *
 * No two parts of a story take in the same moment. A kind of part once made is never given another meaning:
 * boxes on people's PCs have these in them.
 */
import type { Asset, Chapter } from '@recherish/schema';
import {
  addDays,
  ageAt,
  dayOf,
  daysApart,
  diedOn,
  livedAt,
  type Meta,
  toldFrom,
  whenOf,
} from './dates.ts';
import {
  type AgeRange,
  agesOf,
  ageTitle,
  beforeTitle,
  daysTitle,
  decadesTitle,
  LIFE,
  monthsOf,
  monthsOld,
  type SeasonOf,
  seasonsTitle,
  smallTitle,
  tripTitle,
  wholeDay,
  yearsTitle,
} from './words.ts';

/** One part of the story, before it is laid out. */
export interface Bucket {
  key: string;
  title: string;
  subtitle?: string;
  startDate?: string;
  endDate?: string;
  assets: Asset[];
}

const MOST_PARTS = 6;
/** With fewer photos than this, a part joins its neighbor. */
const FEWEST = 3;
/** With fewer photos than this and no day on the lid to go by, the whole box is one part. */
const A_FEW = 12;
/** This many days without a photo are a real gap. */
const A_GAP = 90;
const TWO_YEARS = 730;
/** Photos from within about two months are told by the day. */
const BY_THE_DAY = 62;

/** The keys of the parts a person gave a name or a favorite, or put a print in. */
export type ByHand = ReadonlySet<string>;

/**
 * The parts these photos make. They all have a date, and are in the order they were taken. A part someone
 * has made their own stays the stretch of time it was, as long as it hasn't outgrown the others.
 */
export function partsFor(
  dated: readonly Asset[],
  meta: Meta,
  byHand: ByHand = new Set(),
): Bucket[] {
  if (!dated.length) return [];
  const near = withoutStrayDates(dated);
  const [first, last] = [whenOf(near[0] as Asset), whenOf(near[near.length - 1] as Asset)];
  if (daysApart(first, last) <= BY_THE_DAY) {
    return evening(first) === evening(last)
      ? byPauses(dated, near, byHand)
      : byDays(dated, near, meta, byHand);
  }
  const from = toldFrom(meta);
  const told =
    from?.as === 'a life'
      ? byAge(dated, from.day, meta, byHand)
      : from && bySince(dated, from.day, from.as === 'a couple', byHand);
  // When the day on the lid makes one part of them all, their own dates say more.
  if (told && (told.length > 1 || dated.length < A_FEW)) return told;
  return dated.length >= A_FEW &&
    (daysApart(first, last) < TWO_YEARS || staysBySeason(dated, byHand))
    ? bySeason(dated, undefined, meta, byHand)
    : byYears(dated, byHand);
}

/**
 * Whether seasons that someone has made their own are still the way to tell it. A few photos from long ago
 * would turn them all into one year, and the names on them would be gone.
 */
function staysBySeason(dated: readonly Asset[], byHand: ByHand): boolean {
  if (![...byHand].some((key) => /^days-\d{8}-\d{8}$/.test(key))) return false;
  const at = (share: number) => whenOf(dated[Math.floor((dated.length - 1) * share)] as Asset);
  return daysApart(at(0.1), at(0.9)) < TWO_YEARS;
}

/**
 * Whether a photo taken then falls in the stretch of time a part was made for. `meta` is what was on the lid
 * when it was made.
 */
export function belongs(chapter: Chapter, when: string, meta: Meta): boolean {
  const [, kind, a, b] = /^c-(before|age|years|days)(?:-(\d+))?(?:-(\d+))?$/.exec(chapter.id) ?? [];
  const day = when.slice(0, 10);
  const from = toldFrom(meta);
  const age = from?.as === 'a life' ? livedAt(meta, from.day, when) : undefined;
  if (kind === 'before' && a && age !== undefined) return age <= Number(a);
  if (kind === 'before' && !a && from) return day < from.day;
  if (kind === 'age' && a && age !== undefined)
    return age >= Number(a) && age <= (b ? Number(b) : Number.POSITIVE_INFINITY);
  if (kind === 'years' && a && b) {
    const year = Number(day.slice(0, 4));
    return year >= Number(a) && year <= Number(b);
  }
  if (kind === 'days' && a && b) {
    const at = digits(when);
    return at.slice(0, a.length) >= a && at.slice(0, b.length) <= b;
  }
  const { startDate, endDate } = chapter;
  return Boolean(startDate && endDate && day >= startDate && day <= endDate);
}

/** The ages a part was made for, to write them on its card again. */
export function agesIn(chapter: Chapter): AgeRange | undefined {
  const [, kind, a, b] = /^c-(before|age)-(\d+)(?:-(\d+))?$/.exec(chapter.id) ?? [];
  if (!kind) return undefined;
  if (kind === 'before') return { from: 0, to: Number(a) };
  return { from: Number(a), to: b ? Number(b) : undefined };
}

// ---- Putting stretches together --------------------------------------------------------------------

/** A stretch of time that could be a part by itself. */
interface Stretch<T> {
  is: T;
  assets: Asset[];
}

interface Rules<T> {
  byHand: ByHand;
  /** The part these are together. `whole`: there is no other. */
  call(
    these: readonly Stretch<T>[],
    assets: readonly Asset[],
    whole: boolean,
  ): Pick<Bucket, 'key' | 'title' | 'subtitle'>;
  most?: number;
  /** Cuts one that has more than half of the story in it. */
  halve?(one: Stretch<T>): [Stretch<T>, Stretch<T>] | undefined;
  /** With few photos, this one joins what comes after it. */
  onward?(is: T): boolean;
  /** A part people look for, 1 or 2: when there are too many, others are joined first. */
  dear?(is: T): number;
  /** How far these lie apart, where that matters: 1 for next to each other. */
  apart?(a: T, b: T): number;
  /** This one, with everything that may come after it. */
  onAndOn?(is: T): T;
}

/** At most six parts, each with at least three photos, and in a long story none with more than half of it. */
function together<T>(stretches: readonly Stretch<T>[], rules: Rules<T>): Bucket[] {
  const { byHand, halve, onward, dear, apart, onAndOn, most = MOST_PARTS } = rules;
  const single = stretches.filter((s) => s.assets.length);
  const total = all(single).length;
  const half = weigh(all(single)) / 2;
  const size = (p: readonly Stretch<T>[]) => p.reduce((n, s) => n + s.assets.length, 0);
  const call: Rules<T>['call'] = (p, assets, whole) => {
    // The last part went on from an age, and is theirs. It is the same part when what was latest in it
    // is gone.
    const last = p[p.length - 1];
    if (onAndOn && last && last === single[single.length - 1]) {
      const open = [...p.slice(0, -1), { ...last, is: onAndOn(last.is) }];
      const same = rules.call(open, assets, whole);
      if (byHand.has(same.key)) return same;
    }
    return rules.call(p, assets, whole);
  };
  const own = (p: readonly Stretch<T>[]) =>
    byHand.size > 0 && size(p) <= outgrown(total, most) && byHand.has(call(p, all(p), false).key);

  const parts: (readonly Stretch<T>[])[] = [];
  for (let i = 0; i < single.length; i += (parts[parts.length - 1] as []).length) {
    const ahead = numbers(i + 1, single.length).map((to) => single.slice(i, to));
    parts.push(ahead.find(own) ?? single.slice(i, i + 1));
  }

  for (let i = 0; halve && i < MOST_PARTS; i++) {
    const at = parts.findIndex((p) => p.length === 1 && weigh(all(p)) > half && !own(p));
    const two = parts[at] && halve(parts[at][0] as Stretch<T>);
    if (!two) break;
    parts.splice(at, 1, [two[0]], [two[1]]);
  }

  const join = (at: number) =>
    parts.splice(at, 2, [...(parts[at] ?? []), ...(parts[at + 1] ?? [])]);
  while (parts.length > 1) {
    const sizes = parts.map((p) => (own(p) ? FEWEST : size(p)));
    const least = Math.min(...sizes);
    if (least >= FEWEST) break;
    const at = sizes.indexOf(least);
    const [before, after] = [parts[at - 1], parts[at + 1]];
    const [first] = parts[at] as [Stretch<T>];
    const forward =
      !before ||
      (after &&
        (onward?.(first.is) ||
          (own(before) === own(after) ? size(after) < size(before) : own(before))));
    join(forward ? at : at - 1);
  }
  while (parts.length > most) {
    const cost = parts.slice(1).map((next, i) => {
      const one = parts[i] as readonly Stretch<T>[];
      const gap = apart?.(ends(one)[1], ends(next)[0]) ?? 1;
      const both = [...one, ...next];
      const heavy = halve && weigh(all(both)) > half;
      const missed = (Math.max(...both.map((s) => dear?.(s.is) ?? 0)) * total) / 4;
      const theirs = own(one) || own(next);
      return size(both) * gap + missed + (heavy ? 1e7 : 0) + (theirs ? 1e8 : 0);
    });
    join(cost.indexOf(Math.min(...cost)));
  }
  return parts.map((p) => {
    const assets = all(p);
    return { ...call(p, assets, parts.length === 1), ...span(assets), assets };
  });
}

/** More photos than this in one part, when there is room for this many parts, and it needs cutting. */
const outgrown = (photos: number, parts: number) => (2.5 * photos) / parts;

const all = <T>(these: readonly Stretch<T>[]) => these.flatMap((s) => s.assets);

/** How much of a story these are. A day counts for ten photos at most: one busy day isn't half a life. */
export function weigh(assets: readonly Asset[]): number {
  const days = new Map<string, number>();
  for (const a of assets) days.set(dayOf(a), (days.get(dayOf(a)) ?? 0) + 1);
  return [...days.values()].reduce((sum, n) => sum + Math.min(n, 10), 0);
}

/** Of these places to cut, the one that leaves the most in the lighter half; and how much that is. */
function evenest(
  assets: readonly Asset[],
  cuts: readonly number[],
  at: (a: Asset) => number,
): { cut: number; light: number } | undefined {
  let best: { cut: number; light: number } | undefined;
  for (const cut of cuts) {
    const [a, b] = [assets.filter((x) => at(x) < cut), assets.filter((x) => at(x) >= cut)];
    if (Math.min(a.length, b.length) < FEWEST) continue;
    const light = Math.min(weigh(a), weigh(b));
    if (light > (best?.light ?? 0)) best = { cut, light };
  }
  return best;
}

/** Whole numbers, both ends included. */
const numbers = (a: number, b: number) =>
  Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);

// ---- A life, by ages -------------------------------------------------------------------------------

function byAge(dated: readonly Asset[], born: string, meta: Meta, byHand: ByHand): Bucket[] {
  // Photos from before they were born have an age too, one for all of them.
  const age = (a: Asset) => Math.max(-1, livedAt(meta, born, whenOf(a)));
  const oldest = Math.max(...dated.map(age));
  if (oldest < 3) return bySeason(dated, born, meta, byHand);
  const died = diedOn(meta);
  const life = {
    memorial: meta.occasion === 'memorial',
    reached: died ? ageAt(born, died) : oldest,
  };

  // Each year of a small child is a part. Later on a part is only one of its own once they are well into
  // it: thirty candles don't start a new chapter.
  const small = oldest <= 6;
  const starts = small
    ? numbers(0, oldest)
    : LIFE.map((b) => b.from).filter((f) => f <= 14 || oldest >= f + 2);
  // One that was cut in two and is theirs by now begins and ends where it did.
  const cuts = [...byHand].flatMap((key) => {
    const [, a, b] = /^age-(\d+)-(\d+)$/.exec(key) ?? [];
    return a && b && !small ? [Number(a), Number(b) + 1].filter((c) => c <= oldest) : [];
  });
  const edges = [...new Set([...starts, ...cuts])].sort((a, b) => a - b);
  const ranges: AgeRange[] = edges.map((f, i) => {
    const next = edges[i + 1];
    return { from: f, to: next === undefined ? (small ? oldest : undefined) : next - 1 };
  });
  const isIn = ({ from, to = Number.POSITIVE_INFINITY }: AgeRange) => {
    return (a: Asset) => age(a) >= from && age(a) <= to;
  };

  const call: Rules<AgeRange>['call'] = (these, assets, whole) => {
    const [first, last] = ends(these);
    const name = beforeTitle(meta.subjects[0] ?? '');
    if (last.to === -1) return { key: 'before', title: name };
    const part: AgeRange = { from: Math.max(0, first.from), to: last.to };
    const until = last.to === undefined ? '' : `-${last.to}`;
    const key = first.from < 0 ? `before-${last.to ?? 200}` : `age-${part.from}${until}`;
    if (fullest(these).from < 0) return { key, title: name };
    const years = yearsTitle(daysLived(assets, meta));
    const spelled = smallTitle(part.from, Math.min(part.to ?? life.reached, life.reached));
    const whichYears = (f: number, t: number | undefined) =>
      starts.includes(f) && (t === undefined || small || starts.includes(t + 1));
    const title = () => {
      if (whole && life.memorial) return years;
      if (small) return spelled;
      if (whichYears(part.from, part.to)) return ageTitle(part, life, fullest(these).from);
      // One that was cut in two.
      const to = Math.min(part.to ?? oldest, oldest);
      return part.from % 10 === 0 && (part.to === undefined || part.to % 10 === 9)
        ? decadesTitle(part.from, to)
        : smallTitle(part.from, to);
    };
    const words = title();
    // Never the ages twice.
    const under = words === spelled ? years : agesOf(part, Math.max(...assets.map(age)));
    return { key, title: words, subtitle: under };
  };

  const halve: Rules<AgeRange>['halve'] = ({ is, assets }) => {
    if (is.from < 0) return undefined;
    const ages = numbers(is.from + 1, Math.min(is.to ?? oldest, oldest));
    // At a round age, unless that leaves next to nothing on one side.
    const tens = ages.filter((c) => c % 10 === 0);
    const round = evenest(assets, tens, age);
    const at = round && round.light >= weigh(assets) / 4 ? round : evenest(assets, ages, age);
    if (!at) return undefined;
    const two = [
      { from: is.from, to: at.cut - 1 },
      { from: at.cut, to: is.to },
    ] as const;
    return [
      { is: two[0], assets: assets.filter(isIn(two[0])) },
      { is: two[1], assets: assets.filter(isIn(two[1])) },
    ];
  };

  const stretches = [{ from: -1, to: -1 }, ...ranges].map((is) => ({
    is,
    assets: dated.filter(isIn(is)),
  }));
  // Seventy-five, and every photo is from the last two years: the ages say nothing about them.
  if (dated.length >= A_FEW && stretches.filter((s) => s.assets.length).length < 2) return [];
  return together(stretches, {
    byHand,
    call,
    dear: (is) => (is.from < 0 ? 2 : 0),
    onAndOn: (is) => (is.from < 0 ? is : { ...is, to: undefined }),
    ...(oldest > 20 ? { halve } : {}),
  });
}

// ---- From one day on -------------------------------------------------------------------------------

interface Time {
  /** The first day of it: none for the photos from before everything else. */
  from: string;
  to: string;
}

type Since = Time & { what: 'before' | 'wedding' | 'first' | 'decade' | 'years' };

/** A marriage from the wedding day, or a working life from the first day at work. */
function bySince(dated: readonly Asset[], day: string, couple: boolean, byHand: ByHand): Bucket[] {
  const days = daysOf(dated);
  const [firstYear, lastYear] = [yearOf(days[0]), yearOf(days[days.length - 1])];
  const year = yearOf(day);
  const starts: { what: Since['what']; from: string }[] = [
    { what: 'before', from: '' },
    // The wedding, and the two weeks after it.
    ...(couple ? [{ what: 'wedding' as const, from: day }] : []),
    { what: 'first', from: couple ? addDays(day, 15) : day },
  ];
  // Up to seven years are told one by one; after that, the first few and then by decades.
  const young = lastYear - year <= 7;
  if (young) {
    const next = addDays(day, 366);
    starts.push({ what: 'years', from: next });
    for (const y of numbers(yearOf(next) + 1, lastYear)) {
      starts.push({ what: 'years', from: `${y}-01-01` });
    }
  } else {
    // Five years, and one or two more where they would be left over at the end of a decade.
    const left = 9 - ((year + 4) % 10);
    let y = year + 5 + (left < 3 ? left : 0);
    for (; y <= lastYear; y += 10 - (y % 10)) starts.push({ what: 'decade', from: `${y}-01-01` });
  }
  // One that was cut in two and is theirs by now begins and ends where it did.
  for (const key of byHand) {
    const [, a, b] = /^days-(\d{8})-(\d{8})$/.exec(key) ?? [];
    for (const cut of a && b ? [asDay(a), addDays(asDay(b), 1)] : []) {
      const at = starts.findLastIndex((s) => s.from < cut);
      const was = starts[at];
      if (!was?.from || starts[at + 1]?.from === cut || yearOf(cut) > lastYear) continue;
      starts.splice(at + 1, 0, { what: 'years', from: cut });
      if (was.what === 'decade') starts[at] = { what: 'years', from: was.from };
    }
  }
  const close = `${young ? lastYear : lastYear + 9 - (lastYear % 10)}-12-31`;

  const titles: Record<Since['what'], string> = {
    before: couple ? 'Before the wedding' : 'Before the first day',
    wedding: 'The wedding',
    first: young ? 'The first year' : couple ? 'The first years' : 'Starting out',
    decade: '',
    years: '',
  };
  const call: Rules<Since>['call'] = (these, assets, whole) => {
    const what = new Set(these.map((s) => s.is.what));
    const [first, last] = ends(these);
    const key = what.size === 1 && what.has('before') ? 'before' : daysKey(first, last, assets);
    const years = yearsTitle(daysOf(assets));
    if (whole || what.has('years')) return { key, title: years };
    if (what.size === 1 && what.has('decade')) {
      return { key, title: calendarDecades(yearOf(first.from), yearOf(last.from)) };
    }
    if (what.has('decade')) return { key, title: years };
    if (what.has('wedding') && what.has('first')) {
      return { key, title: 'Newly married', subtitle: years };
    }
    const most = fullest(these).what;
    return { key, title: titles[most], subtitle: most === 'wedding' ? wholeDay(day) : years };
  };

  const halve: Rules<Since>['halve'] = ({ is, assets }) => {
    if (is.what === 'wedding') return undefined;
    const mine = daysOf(assets);
    const at = evenest(assets, numbers(yearOf(mine[0]) + 1, yearOf(mine[mine.length - 1])), (a) =>
      yearOf(dayOf(a)),
    );
    if (!at) return undefined;
    const next = `${at.cut}-01-01`;
    return [
      {
        is: { what: 'years', from: is.from, to: addDays(next, -1) },
        assets: assets.filter((a) => dayOf(a) < next),
      },
      {
        is: { what: 'years', from: next, to: is.to },
        assets: assets.filter((a) => dayOf(a) >= next),
      },
    ];
  };

  return together(cutAt(dated, starts, close), {
    byHand,
    call,
    onward: (is) => is.what === 'wedding',
    dear: ({ what }) => (what === 'before' ? 2 : what === 'wedding' || what === 'first' ? 1 : 0),
    ...(lastYear - firstYear > 20 ? { halve } : {}),
  });
}

/** "The 1980s", "The 1980s and 1990s", "The 1980s to the 2000s". */
function calendarDecades(from: number, to: number): string {
  const [a, b] = [from - (from % 10), to - (to % 10)];
  if (a === b) return `The ${a}s`;
  return b - a === 10 ? `The ${a}s and ${b}s` : `The ${a}s to the ${b}s`;
}

// ---- By seasons ------------------------------------------------------------------------------------

type Season = Time & { what: 'before' | 'first' | 'season' };

/** A first year or a short life, from the day they were born; or any two years without a day on the lid. */
function bySeason(
  dated: readonly Asset[],
  born: string | undefined,
  meta: Meta,
  byHand: ByHand,
): Bucket[] {
  const lived = daysLived(dated, meta);
  const [first, last] = [lived[0] as string, lived[lived.length - 1] as string];
  const memorial = meta.occasion === 'memorial';
  const turns = numbers(yearOf(first) - 1, yearOf(last) + 1).flatMap((y) =>
    ['03', '06', '09', '12'].map((m) => `${y}-${m}-01`),
  );
  // The first four weeks are a part of their own. What little is left of that season goes with the next.
  const begin = born ? addDays(born, 28) : (turns.filter((t) => t <= first).at(-1) as string);
  const later = turns.filter((t) => t > addDays(begin, 21) && t <= last);
  const starts: { what: Season['what']; from: string }[] = [
    ...(born
      ? [
          { what: 'before' as const, from: '' },
          { what: 'first' as const, from: born },
        ]
      : []),
    ...[begin, ...later].map((from) => ({ what: 'season' as const, from })),
  ];
  const close = addDays(turns.find((t) => t > last) as string, -1);
  const stretches = cutAt(dated, starts, close);

  const names = southern(dated)
    ? ['Summer', 'Fall', 'Winter', 'Spring']
    : ['Winter', 'Spring', 'Summer', 'Fall'];
  const seasonOf = ({ from, to }: Time): SeasonOf => {
    const inIt = addDays(from, 21);
    const season = names[Math.floor((Number(inIt.slice(5, 7)) % 12) / 3)] as string;
    // In December nobody has a photo of the winter's other year yet.
    const [ends] = [to, last].sort() as [string];
    const [begins] = [inIt, ends].sort() as [string];
    return { season, years: [begins.slice(0, 4), ends.slice(0, 4)] };
  };
  const told = stretches.filter((s) => s.is.what === 'season' && s.assets.length);
  const twice = new Set(told.map((s) => seasonOf(s.is).season)).size < told.length;

  const call: Rules<Season>['call'] = (these, assets, whole) => {
    const [a, b] = ends(these);
    const name = beforeTitle(meta.subjects[0] ?? '');
    if (b.what === 'before') return { key: 'before', title: name };
    const key = daysKey(a, b, assets);
    const days = daysLived(assets, meta);
    const months = monthsOf(days);
    if (whole && memorial) {
      const year = yearsTitle(days);
      return { key, title: year.length === 4 ? `${months} ${year}` : year };
    }
    const subtitle = born && !memorial ? monthsOld(born, days) : months;
    if (a.what === 'before' && fullest(these).what === 'before') return { key, title: name };
    const rest = these.map((s) => s.is).filter((is) => is.what !== 'before');
    if (born && rest[0]?.what === 'first') {
      return { key, title: beginning(daysApart(born, days[days.length - 1] as string)), subtitle };
    }
    return { key, title: seasonsTitle(rest.map(seasonOf), !born || twice), subtitle };
  };
  return together(stretches, {
    byHand,
    call,
    dear: ({ what }) => (what === 'before' ? 2 : what === 'first' ? 1 : 0),
    most: born ? MOST_PARTS : room(dated.length),
  });
}

/** What a part that starts with the day they were born is called, by how many days it goes on. */
function beginning(days: number): string {
  if (days < 28) return 'The first days';
  if (days < 200) return 'The first months';
  return days < 400 ? 'The first year' : 'The first years';
}

/**
 * Whether it is winter there in July. Where the clocks go forward for the summer, the photos say so: each is
 * written with how far the clock was from London's.
 */
function southern(dated: readonly Asset[]): boolean {
  const ahead = (months: readonly string[]) => {
    const all = dated
      .map(whenOf)
      .filter((w) => months.includes(w.slice(5, 7)))
      .map((w) => {
        const [, sign, h, m] = /([+-])(\d\d):(\d\d)$/.exec(w) ?? [];
        return sign ? (sign === '-' ? -1 : 1) * (Number(h) * 60 + Number(m)) : 0;
      })
      .sort((a, b) => a - b);
    return all[Math.floor(all.length / 2)];
  };
  const [january, july] = [ahead(['12', '01']), ahead(['06', '07'])];
  return january !== undefined && july !== undefined && january > july;
}

// ---- By days, and by pauses ------------------------------------------------------------------------

/** A trip, or anything that was over within two months. `near` are the photos without a stray date. */
function byDays(
  dated: readonly Asset[],
  near: readonly Asset[],
  meta: Meta,
  byHand: ByHand,
): Bucket[] {
  const real = daysOf(near);
  const [first, last] = [real[0] as string, real[real.length - 1] as string];
  const days = [...new Set(real)];
  const starts = days.map((from) => ({ from }));
  const trip = meta.occasion === 'family_trip';
  return together<Time>(cutAt(dated, starts, last), {
    byHand,
    most: room(dated.length),
    // Days that lie further apart are joined last.
    apart: (a, b) => daysApart(a.from, b.from),
    call(these, _, whole) {
      const [a, b] = ends(these);
      // A stray date is told here, but isn't one of its days.
      const key = `days-${digits(a.from)}-${digits(b.to)}`;
      const dates = daysTitle([a.from, b.from]);
      if (whole) return { key, title: `${dates}, ${b.from.slice(0, 4)}` };
      if (!trip) return { key, title: dates };
      const nth = (day: string) => daysApart(first, day) + 1;
      return { key, title: tripTitle(nth(a.from), nth(b.from)), subtitle: dates };
    },
  });
}

/** A day that runs until four in the morning: a party isn't over at midnight. */
const evening = (when: string) =>
  new Date(Date.parse(`${when.slice(0, 16)}Z`) - 4 * 3_600_000).toISOString().slice(0, 10);

const minuteBefore = (minute: string) =>
  new Date(Date.parse(`${minute}Z`) - 60_000).toISOString().slice(0, 16);

/** One day, cut where nobody took a photo for the longest time. */
function byPauses(dated: readonly Asset[], near: readonly Asset[], byHand: ByHand): Bucket[] {
  const most = Math.min(5, room(dated.length));
  // By the clock on the wall, which is what the parts are named by.
  const minute = (a: Asset) => whenOf(a).slice(0, 16);
  const pieces = (cuts: readonly number[]) => {
    const edges = [0, ...[...cuts].sort((a, b) => a - b), dated.length];
    return edges.slice(1).map((to, i) => dated.slice(edges[i], to));
  };
  const partOfDay = (piece: readonly Asset[]) => {
    const hour = Number(minute(piece[Math.floor(piece.length / 2)] as Asset).slice(11, 13));
    if (hour < 4 || hour >= 21) return 'night';
    return hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
  };
  const good = (cuts: readonly number[]) => {
    const these = pieces(cuts);
    const names = these.map(partOfDay);
    return (
      these.every((p) => p.length >= Math.max(FEWEST, dated.length / (3 * most))) &&
      // "Morning" and "Later that morning" are enough of one.
      names.every((name, i) => name !== names[i + 1] || name !== names[i + 2])
    );
  };

  const pauses = dated
    .map((a, i) => {
      const before = whenOf(dated[Math.max(0, i - 1)] as Asset);
      return { i, long: (Date.parse(whenOf(a)) - Date.parse(before)) / 60_000 };
    })
    .filter((p) => p.long >= 15)
    .sort((a, b) => b.long - a.long || a.i - b.i);
  // First where a part begins and ends that is theirs by now, then the longest pauses.
  let cuts: number[] = [];
  const inOne = new Set<number>();
  for (const key of byHand) {
    const [, a, b] = /^days-(\d{12})-(\d{12})$/.exec(key) ?? [];
    if (!a || !b) continue;
    const minutes = dated.map((x) => digits(minute(x)));
    const mine = numbers(0, dated.length - 1).filter((i) => {
      return (minutes[i] as string) >= a && (minutes[i] as string) <= b;
    });
    const [start, end] = [mine[0] ?? 0, (mine[mine.length - 1] ?? -1) + 1];
    if (!mine.length || mine.length > outgrown(dated.length, most)) continue;
    // One or two photos from just before it, or just after, go in with it.
    if (start >= FEWEST) cuts.push(start);
    if (dated.length - end >= FEWEST) cuts.push(end);
    for (const i of mine.slice(1)) inOne.add(i);
  }
  cuts = [...new Set(cuts)];
  for (const { i } of pauses) {
    if (cuts.length + 1 >= most) break;
    if (!inOne.has(i) && !cuts.includes(i) && good([...cuts, i])) cuts = [...cuts, i];
  }

  const told = pieces(cuts);
  const real = new Set(near);
  return told.map((assets, i) => {
    // A stray date is told here, but isn't one of its hours.
    const its = assets.filter((a) => real.has(a));
    const [from, next] = [its[0] as Asset, told[i + 1]?.[0]];
    const last = its[its.length - 1] as Asset;
    // Up to the minute before the next one begins.
    const to = next ? minuteBefore(minute(next)) : minute(last);
    const name = partOfDay(assets);
    const again = i > 0 && partOfDay(told[i - 1] as Asset[]) === name;
    return {
      key: `days-${digits(minute(from))}-${digits(to)}`,
      title:
        told.length === 1
          ? wholeDay(evening(whenOf(near[0] as Asset)))
          : again
            ? `Later that ${name}`
            : name.charAt(0).toUpperCase() + name.slice(1),
      ...span(assets),
      assets,
    };
  });
}

// ---- By years --------------------------------------------------------------------------------------

/**
 * Nothing on the lid to go by: parts of about the same size, each beginning with a new year. Where there is a
 * real gap in the photos near an even split, the new part begins after it.
 */
function byYears(dated: readonly Asset[], byHand: ByHand): Bucket[] {
  const found = new Map<number, Asset[]>();
  for (const a of dated) {
    const y = yearOf(dayOf(a));
    found.set(y, [...(found.get(y) ?? []), a]);
  }
  const n = dated.length;
  const long = daysApart(dayOf(dated[0] as Asset), dayOf(dated[n - 1] as Asset)) > 20 * 365.25;
  const count =
    n < A_FEW ? 1 : Math.min(MOST_PARTS, Math.max(long ? 3 : 2, Math.round(n / 45)), found.size);

  // The years between the parts that are theirs by now are divided; those parts stay as they were.
  const theirs = [...byHand].flatMap((key) => {
    const [, a, b] = /^years-(\d+)-(\d+)$/.exec(key) ?? [];
    const has = (y: number) => y >= Number(a) && y <= Number(b);
    const photos = [...found].reduce((sum, [y, assets]) => sum + (has(y) ? assets.length : 0), 0);
    return photos > 0 && photos <= outgrown(n, count) ? [{ key, has }] : [];
  });
  const runs: { theirs: string | undefined; years: Asset[][] }[] = [];
  for (const [y, assets] of [...found].sort((a, b) => a[0] - b[0])) {
    const key = theirs.find((t) => t.has(y))?.key;
    const run = runs[runs.length - 1];
    if (run && run.theirs === key) run.years.push(assets);
    else runs.push({ theirs: key, years: [assets] });
  }
  const free = runs.filter((r) => !r.theirs).flatMap((r) => r.years.flat()).length;
  const share = (run: Asset[][]) =>
    Math.max(1, Math.round(((count - theirs.length) * run.flat().length) / free));
  const parts = runs.flatMap((r) =>
    r.theirs ? [r.years.flat()] : evenly(r.years, Math.min(share(r.years), r.years.length)),
  );

  return together(
    parts.map((assets, i) => ({ is: i, assets })),
    {
      byHand,
      call(_, assets) {
        const days = daysOf(assets);
        const [first, last] = [yearOf(days[0]), yearOf(days[days.length - 1])];
        return { key: `years-${first}-${last}`, title: yearsTitle(days) };
      },
    },
  );
}

/** These years in so many parts, each of about the same size. */
function evenly(years: readonly Asset[][], count: number): Asset[][] {
  const n = years.flat().length;
  const before = (i: number) => years.slice(0, i).reduce((sum, y) => sum + y.length, 0);
  const gap = (i: number) => {
    const [a, b] = [years[i - 1]?.at(-1) as Asset, years[i]?.[0] as Asset];
    const days = daysApart(whenOf(a), whenOf(b));
    return days >= A_GAP ? days : 0;
  };
  const cuts = [0];
  for (let part = 1; part < count; part++) {
    const even = (part * n) / count;
    const off = (i: number) => Math.abs(before(i) - even);
    const open = numbers((cuts[part - 1] as number) + 1, years.length - (count - part));
    const near = open.filter((i) => off(i) <= n / (4 * count));
    const [best] = [...near].sort((a, b) => gap(b) - gap(a) || off(a) - off(b));
    cuts.push(best ?? open.reduce((a, b) => (off(b) < off(a) ? b : a)));
  }
  return cuts.map((from, i) => years.slice(from, cuts[i + 1]).flat());
}

// ---- Small things ----------------------------------------------------------------------------------

/** How many parts this many photos are enough for. */
const room = (photos: number) =>
  photos < A_FEW ? 1 : Math.min(MOST_PARTS, Math.max(2, Math.round(photos / 25)));

const yearOf = (day = '') => Number(day.slice(0, 4));
const digits = (when: string) => when.replace(/\D/g, '');
const asDay = (d: string) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;

/** The first and last day of these photos. */
export function span(assets: readonly Asset[]): { startDate?: string; endDate?: string } {
  const days = daysOf(assets);
  const [first, last] = [days[0], days[days.length - 1]];
  return first && last ? { startDate: first, endDate: last } : {};
}

const daysOf = (assets: readonly Asset[]): string[] => assets.map(dayOf).sort();

/** The days of these photos, in order, none of them later than the day they died. */
export function daysLived(assets: readonly Asset[], meta: Meta): string[] {
  const died = diedOn(meta);
  return daysOf(assets).map((d) => (died && d > died ? died : d));
}

/** The first and the last of what was put together. */
const ends = <T>(these: readonly Stretch<T>[]): [T, T] => [
  (these[0] as Stretch<T>).is,
  (these[these.length - 1] as Stretch<T>).is,
];

/** The one with the most photos. */
const fullest = <T>(these: readonly Stretch<T>[]): T =>
  these.reduce((a, b) => (b.assets.length > a.assets.length ? b : a)).is;

/** Each photo in the stretch that has begun by then; whatever is earlier than all of them in the first. */
function cutAt<T extends { from: string }>(
  dated: readonly Asset[],
  starts: readonly T[],
  close: string,
): Stretch<T & Time>[] {
  return starts.map((start, i) => {
    const next = starts[i + 1]?.from;
    const to = next ? addDays(next, -1) : close > start.from ? close : start.from;
    const assets = dated.filter(
      (a) => (i === 0 || dayOf(a) >= start.from) && (!next || dayOf(a) < next),
    );
    return { is: { ...start, to }, assets };
  });
}

/** The key of a part that is a number of days, wide enough for every photo in it. */
function daysKey(first: Time, last: Time, assets: readonly Asset[]): string {
  const days = daysOf(assets);
  const [a, b] = [days[0] as string, days[days.length - 1] as string];
  const from = first.from && first.from < a ? first.from : a;
  const to = [last.to, b].sort()[1] as string;
  return `days-${digits(from)}-${digits(to)}`;
}

/**
 * The photos without the one or two whose date can't be right: a camera whose clock had stopped, in a
 * box of a ten-day trip. They are still told; they just don't make the trip twenty years long.
 */
function withoutStrayDates(dated: readonly Asset[]): readonly Asset[] {
  const few = Math.min(2, Math.floor(dated.length / 20));
  const far = (i: number) =>
    daysApart(whenOf(dated[i - 1] as Asset), whenOf(dated[i] as Asset)) > BY_THE_DAY;
  const start = numbers(1, few).filter(far).at(-1) ?? 0;
  const end = numbers(dated.length - few, dated.length - 1).filter(far)[0] ?? dated.length;
  return dated.slice(start, end);
}
