/**
 * The words on the parts' cards. Someone reads them late at night who loves the person in the photos, so
 * they are short and plain and say no more than the photos do. At a memorial for someone who died young,
 * nothing is "early" or "last", and nothing is only a beginning.
 */
import { addDays } from './dates.ts';

const ONES =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
    ' ',
  );
const TENS = '- - twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const MONTHS =
  'January February March April May June July August September October November December'.split(
    ' ',
  );

export function inWords(n: number): string {
  if (n < 20) return ONES[n] as string;
  if (n >= 100) return `a hundred${n % 100 ? ` and ${inWords(n % 100)}` : ''}`;
  return `${TENS[Math.floor(n / 10)]}${n % 10 ? `-${ONES[n % 10]}` : ''}`;
}

const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "one", "one and two", "one to four". */
function through(from: string, to: string, apart: number): string {
  return apart === 0 ? from : apart === 1 ? `${from} and ${to}` : `${from} to ${to}`;
}

/** The chapter before they were born. */
export function beforeTitle(name: string): string {
  return name ? `Before ${name}` : 'Before';
}

/** "2008", or "2008 to 2015": the years of these days, which are in order. */
export function yearsTitle(days: readonly string[]): string {
  const [first, last] = [days[0]?.slice(0, 4), days[days.length - 1]?.slice(0, 4)];
  return first === last ? `${first}` : `${first} to ${last}`;
}

// ---- Ages ------------------------------------------------------------------------------------------

/** Where the parts of a life begin, and what each is called. */
export const LIFE: readonly { from: number; title: string }[] = [
  { from: 0, title: 'The early years' },
  { from: 5, title: 'School days' },
  { from: 10, title: 'Growing up' },
  { from: 14, title: 'The teenage years' },
  { from: 19, title: 'Starting out' },
  { from: 30, title: 'Building a life' },
  { from: 50, title: 'The middle years' },
  { from: 70, title: 'The later years' },
];

export interface AgeRange {
  from: number;
  /** None for the last part of a life, which goes on. */
  to: number | undefined;
}

/** "Ages 14 to 18", as far as the photos go. */
export function agesOf({ from, to = Number.POSITIVE_INFINITY }: AgeRange, oldest: number): string {
  const last = Math.min(to, Math.max(oldest, from));
  return from === last ? `Age ${last}` : `Ages ${from} to ${last}`;
}

/** A small child's years, one by one: "The first year", "Two years old", "Three and four". */
export function smallTitle(from: number, to: number): string {
  if (from === 0) return to === 0 ? 'The first year' : `The first ${inWords(to + 1)} years`;
  if (from === to) return `${upper(inWords(from))} ${from === 1 ? 'year' : 'years'} old`;
  return upper(through(inWords(from), inWords(to), to - from));
}

/** "Their fifties", "Their fifties and sixties". */
export function decadesTitle(from: number, to: number): string {
  if (from >= 100) return 'Past a hundred';
  const [a, b] = [Math.max(2, Math.floor(from / 10)), Math.min(9, Math.floor(to / 10))];
  const tens = (n: number) => `${(TENS[n] as string).replace(/y$/, 'ie')}s`;
  return `Their ${through(tens(a), tens(b), b - a)}`;
}

/**
 * What a part of a life is called. `most` is where the piece of it with the most photos begins, and
 * `reached` how old they became, or are.
 */
export function ageTitle(
  { from, to }: AgeRange,
  { memorial, reached }: { memorial: boolean; reached: number },
  most: number,
): string {
  const end = Math.min(to ?? reached, Math.max(reached, from));
  // For someone who died young these years were all of it, not the start of something.
  const young = memorial && reached < 50;
  const child = memorial && reached < 19;
  if (from < 14 && end <= 20) {
    if (from === 0 && end <= 4) return young ? 'The first years' : 'The early years';
    if (from === 0 && (child || end <= 13)) return 'Childhood';
    if (from === 5 && end <= 13) return 'School days';
    return child ? smallTitle(from, end) : 'Growing up';
  }
  if (from === 14 && end <= 20)
    return memorial || to !== undefined ? 'The teenage years' : 'These last years';
  if (young && most >= 19) return decadesTitle(from, end);
  if (from === 50 && to === undefined && end >= 70) return 'The later years';
  // Parts that were joined go by the one with the most photos.
  return (LIFE.filter((b) => b.from <= most).at(-1) ?? LIFE[0])?.title as string;
}

// ---- Seasons ---------------------------------------------------------------------------------------

export interface SeasonOf {
  season: string;
  /** The year it begins and the year it ends, which are two for a winter. */
  years: readonly [string, string];
}

/** "Summer", "Summer and fall", "Fall 2025 to spring 2026". */
export function seasonsTitle(seasons: readonly SeasonOf[], withYears: boolean): string {
  const [first, last] = [seasons[0] as SeasonOf, seasons[seasons.length - 1] as SeasonOf];
  const apart = seasons.length - 1;
  const small = last.season.toLowerCase();
  if (!withYears) return through(first.season, small, apart);
  const [begins, ends] = first.years;
  if (!apart) return `${first.season} ${begins === ends ? ends : `${begins} to ${ends}`}`;
  const same = ends === last.years[1];
  return through(
    same ? first.season : `${first.season} ${ends}`,
    `${small} ${last.years[1]}`,
    apart,
  );
}

/** "June", "June and July", "June to August". */
export function monthsOf(days: readonly string[]): string {
  const at = (d = '') => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7)) - 1;
  const [a, b] = [at(days[0]), at(days[days.length - 1])];
  if (b - a > 11) return yearsTitle(days);
  return through(MONTHS[a % 12] as string, MONTHS[b % 12] as string, b - a);
}

/** "3 to 5 months old", as a parent says it. */
export function monthsOld(birthday: string, days: readonly string[]): string {
  const old = (d = '') => {
    const months = (Number(d.slice(0, 4)) - Number(birthday.slice(0, 4))) * 12;
    const more = Number(d.slice(5, 7)) - Number(birthday.slice(5, 7));
    return Math.max(0, months + more - (d.slice(8, 10) < birthday.slice(8, 10) ? 1 : 0));
  };
  const [a, b] = [old(days[0]), old(days[days.length - 1])];
  if (b === 0) return 'Newborn';
  const unit = b === 1 ? 'month' : 'months';
  if (a === 0) return `Up to ${b} ${unit} old`;
  return `${a === b ? b : `${a} to ${b}`} ${unit} old`;
}

// ---- Days ------------------------------------------------------------------------------------------

const monthDay = (day: string) =>
  `${MONTHS[Number(day.slice(5, 7)) - 1]} ${Number(day.slice(8, 10))}`;

/** "June 12, 1976". */
export const wholeDay = (day: string) => `${monthDay(day)}, ${day.slice(0, 4)}`;

/** "June 10", "June 10 and 11", "June 28 to July 2". */
export function daysTitle(days: readonly string[]): string {
  const [a, b] = [(days[0] ?? '').slice(0, 10), (days[days.length - 1] ?? '').slice(0, 10)];
  if (a === b) return monthDay(a);
  const last = a.slice(0, 7) === b.slice(0, 7) ? `${Number(b.slice(8, 10))}` : monthDay(b);
  return through(monthDay(a), last, addDays(a, 1) === b ? 1 : 2);
}

/** "Day one", "Days two and three": the days of a trip. */
export function tripTitle(from: number, to: number): string {
  return from === to
    ? `Day ${inWords(from)}`
    : `Days ${through(inWords(from), inWords(to), to - from)}`;
}

// ---- Under the title -------------------------------------------------------------------------------

const MONTH = `(?:${MONTHS.join('|')})`;

/**
 * Every way we write the line under a title. It is ours to keep right as photos come and go, as long as it
 * is one of these; anything else is someone's own words.
 */
const OURS: { looks: RegExp; again?: Again }[] = [
  {
    looks: /^Ages? \d+(?: to \d+)?$/,
    // Without a birthday on the lid there is nothing to count from: then the years say when it was.
    again: ({ ages, oldest, days, birthday }) =>
      birthday ? ages && agesOf(ages, oldest) : yearsTitle(days),
  },
  { looks: /^\d{4}(?: to \d{4})?$/, again: ({ days }) => yearsTitle(days) },
  {
    looks: /^(?:Newborn|(?:Up to )?\d+(?: to \d+)? months? old)$/,
    again: ({ days, birthday }) => (birthday ? monthsOld(birthday, days) : monthsOf(days)),
  },
  {
    looks: new RegExp(`^${MONTH}(?: (?:and|to) ${MONTH})?$`),
    again: ({ days }) => monthsOf(days),
  },
  {
    looks: new RegExp(`^${MONTH} \\d+(?: (?:and|to) (?:${MONTH} )?\\d+)?$`),
    again: ({ days }) => daysTitle(days),
  },
  // The wedding day is from the lid, and stays whatever photos there are of it.
  { looks: new RegExp(`^${MONTH} \\d+, \\d{4}$`) },
];

type Again = (now: {
  /** The days of the photos in it, in order. */
  days: readonly string[];
  ages: AgeRange | undefined;
  oldest: number;
  birthday: string | undefined;
}) => string | undefined;

/** Whether a line says how old someone was, which only a birthday can tell. */
export const saysHowOld = (subtitle: string): boolean =>
  /^(?:Ages? \d|Newborn$|(?:Up to )?\d+(?: to \d+)? months? old$)/.test(subtitle) &&
  isOurs(subtitle);

export const isOurs = (subtitle: string): boolean => OURS.some((o) => o.looks.test(subtitle));

/** The line under a title, written again for the photos that are in the part now. */
export function writtenAgain(subtitle: string, now: Parameters<Again>[0]): string {
  return OURS.find((o) => o.looks.test(subtitle))?.again?.(now) ?? subtitle;
}
