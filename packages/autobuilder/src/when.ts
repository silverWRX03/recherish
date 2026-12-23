/**
 * "When was this?", as people write it on the back of a photo: "summer 1994", "July 94", "age 5",
 * "Christmas 2001", "the 90s". Read into the first and last day it could mean. Words that say no date stay
 * as they were written and change nothing, so there is no such thing as writing it wrong.
 */

/** The first and last day some words could mean, both included. */
export interface Days {
  from: string;
  to: string;
}

export interface Known {
  /** With a birthday on the lid, "age 5" and "3rd grade" say when it was too. */
  birthday?: string | undefined;
  /** The day it is written. Nothing on a photo is from after it, so "94" is 1994 and "05" is 2005. */
  today: string;
  /** How this PC writes dates: whether 7/4/1994 is the 7th of April, and not the 4th of July. */
  dayFirst?: boolean;
}

export function readWhen(words: string, known: Known): Days | undefined {
  const { found, left } = find(plain(words), known);
  const [first, ...more] = found;
  if (!first) return undefined;
  let days = first.days;
  for (const next of more) {
    const both = overlap(days, next.days);
    // "1994 to 1996", "1994 or 1995": anywhere from the one to the other.
    const joined = more.length === 1 && next.joined && next.days.from > days.from;
    if (both) days = both;
    else if (joined) days = { from: days.from, to: next.days.to };
    else return undefined;
  }
  return more.length ? days : withinThem(days, left, known);
}

/** "Summer, age 7", "3rd grade, Christmas": the summer of that year. */
function withinThem(days: Days, left: string, known: Known): Days {
  const word = TIME_OF_YEAR.exec(left)?.[0];
  if (!word || Date.parse(days.to) - Date.parse(days.from) > 366 * 86_400_000) return days;
  for (let y = yearIn(days.from); y <= yearIn(days.to); y++) {
    const then = find(`${word} ${y}`, known).found[0]?.days;
    const both = then && overlap(days, then);
    if (both) return both;
  }
  return days;
}

/** Folders are named for the day they were filled as often as for the day of the photos in them. */
const FILLED = /\b(?:scan|upload|download|backup|export|import|cop(?:y|ie)|transfer|new folder)/;

/**
 * What the name of a folder says about the undated photos in it: "1994", "Summer 1994". Only a whole year
 * counts, and not the year the files themselves are from: that is probably when they were scanned.
 */
export function readFolder(
  name: string,
  { today, fileYear }: { today: string; fileYear?: number | undefined },
): Days | undefined {
  const text = plain(name.replaceAll('_', ' '));
  if (FILLED.test(text) || !/(?<!\d)(?:1[89]|20)\d{2}(?!\d)/.test(text)) return undefined;
  const days = readWhen(text, { today });
  if (!days || fileYear === undefined) return days;
  const [first, last] = [yearIn(days.from), yearIn(days.to)];
  return fileYear >= first && fileYear <= last ? undefined : days;
}

// ---- Words -----------------------------------------------------------------------------------------

const MONTH_NAMES = [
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
] as const;

/** From the first month to the last. A winter is told by the months of it that lie in its year. */
const SEASONS: Record<string, readonly [number, number]> = {
  spring: [3, 5],
  summer: [6, 8],
  fall: [9, 11],
  autumn: [9, 11],
  winter: [1, 2],
};

const ONES =
  'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
    ' ',
  );
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const ORDINALS =
  'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth'.split(' ');

/** Lower case, plain quotes and dashes, and numbers as digits. */
function plain(words: string): string {
  let text = words
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[‘’‛`´]/g, "'")
    .replace(/[‐-―−]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  text = text.replace(
    new RegExp(`\\b(${TENS.map((t) => t.slice(0, -1)).join('|')})ies\\b`, 'g'),
    (_, ten: string) => `${(TENS.indexOf(`${ten}y`) + 2) * 10}s`,
  );
  text = text.replace(
    new RegExp(`\\b(${TENS.join('|')})(?:[- ](${ONES.slice(0, 9).join('|')}))?\\b`, 'g'),
    (_, ten: string, one?: string) =>
      `${(TENS.indexOf(ten) + 2) * 10 + (one ? ONES.indexOf(one) + 1 : 0)}`,
  );
  text = text.replace(
    new RegExp(`\\b(${ONES.join('|')})\\b`, 'g'),
    (one) => `${ONES.indexOf(one) + 1}`,
  );
  return text.replace(new RegExp(`\\b(${ORDINALS.join('|')})\\b`, 'g'), (nth) => {
    const n = ORDINALS.indexOf(nth) + 1;
    return `${n}${['th', 'st', 'nd', 'rd'][n > 3 ? 0 : n]}`;
  });
}

// ---- Finding what says when ------------------------------------------------------------------------

type Parts = Record<string, string | undefined>;
/** Nothing (or an empty birthday) when these words turn out to say no date. */
type Kind = [
  pattern: string,
  read: (p: Parts, known: Known, whole: string) => Days | '' | undefined,
];

const Y4 = '(?:1[89]|20)\\d{2}';
/** A year, in full or as "'94" or "94". */
const YEAR = `${Y4}|'?\\d{2}`;
const MONTH =
  'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const NTH = '(?:st|nd|rd|th)?';
const SEASON = 'spring|summer|fall|autumn|winter';
/** The days that fall in each year, most exact first. */
const HOLIDAYS: [string, (y: number) => Days][] = [
  ['(?:christmas|x-?mas) eve', (y) => on(y, 12, 24)],
  ['(?:christmas|x-?mas) (?:day|morning)', (y) => on(y, 12, 25)],
  ['christmas(?:time)?|x-?mas', (y) => ({ from: day(y, 12, 24), to: day(y, 12, 26) })],
  ["new year'?s'? eve", (y) => on(y, 12, 31)],
  ["new year'?s?'?(?: day)?", (y) => on(y, 1, 1)],
  ["valentine'?s?(?: day)?", (y) => on(y, 2, 14)],
  ["(?:st\\.?|saint) patrick'?s?(?: day)?", (y) => on(y, 3, 17)],
  ['easter(?: sunday)?', easter],
  ["mother'?s'? day", (y) => nth(y, 5, 0, 2)],
  ["father'?s'? day", (y) => nth(y, 6, 0, 3)],
  ['(?:the )?4th of july', (y) => on(y, 7, 4)],
  ["hallowe'?en", (y) => on(y, 10, 31)],
  ['thanksgiving(?: day)?', (y) => nth(y, 11, 4, 4)],
];
const holidayPattern = HOLIDAYS.map(([name]) => name).join('|');
const holiday = (p: Parts, known: Known) => {
  const found = HOLIDAYS.find(([name]) => new RegExp(`^(?:${name})$`).test(p.h ?? ''));
  const y = yearOf(p.y, known);
  return found && y !== undefined ? found[1](y) : undefined;
};

/** In order: what says more comes before what says less, and takes its words out of the way. */
const KINDS: Kind[] = [
  // 1994-07-04
  [
    `(?<![\\d/.-])(?<y>${Y4})[-/.](?<m>\\d{1,2})[-/.](?<d>\\d{1,2})(?!\\d)`,
    (p) => theDay(p.y, p.m, p.d),
  ],
  // 7/4/1994, 7-4-94, 4.7.1994
  [
    `(?<![\\d/.-])(?<a>\\d{1,2})(?<s>[-/.])(?<b>\\d{1,2})\\k<s>(?<y>${YEAR})(?!\\d)`,
    (p, known) => {
      const y = yearOf(p.y, known);
      // Only one of them can be the month, or else it is as this PC writes it. Dots are always day first.
      const dayFirst = p.s === '.' || known.dayFirst === true;
      const [m, d] = dayFirst ? [p.b, p.a] : [p.a, p.b];
      return theDay(y, m, d) ?? theDay(y, d, m);
    },
  ],
  // July 4, 1994; Jul 4th '94
  [
    `\\b(?<m>${MONTH})\\.? (?<d>\\d{1,2})${NTH},? (?:of |in )?(?<y>${YEAR})(?!\\d)`,
    (p, known) => theDay(yearOf(p.y, known), monthOf(p.m), p.d),
  ],
  // 4 July 1994; the 4th of July 1994
  [
    `(?<!\\d)(?<d>\\d{1,2})${NTH} (?:of )?(?<m>${MONTH})\\.?,? (?:of |in )?(?<y>${YEAR})(?!\\d)`,
    (p, known) => theDay(yearOf(p.y, known), monthOf(p.m), p.d),
  ],
  // Christmas 2001; 2001, Christmas
  [`\\b(?<h>${holidayPattern}),? (?:of |in )?(?<y>${YEAR})(?!\\d)`, holiday],
  [`(?<!\\d)(?<y>${Y4}),? (?<h>${holidayPattern})\\b`, holiday],
  // Winter 1994-95
  [
    `\\bwinter (?:of |in )?(?<y>${YEAR}) ?[-/] ?(?<z>${YEAR})(?!\\d)`,
    (p, known) => {
      const [y, z] = [yearOf(p.y, known), yearOf(p.z, known)];
      if (y === undefined || z !== y + 1) return undefined;
      return { from: day(y, 12, 1), to: lastOf(z, 2) };
    },
  ],
  // Summer 1994, summer of '94; 1994 summer
  [
    `\\b(?<n>${SEASON})(?: (?:break|vacation|holidays?|camp))?,? (?:of |in )?(?<y>${YEAR})(?!\\d)`,
    season,
  ],
  [`(?<!\\d)(?<y>${Y4}),? (?<n>${SEASON})\\b`, season],
  // July 1994, Jul '94, July 94. "July 12" could be a day of any year: it says nothing.
  [
    `\\b(?<m>${MONTH})\\.?,? (?:of |in )?(?<y>${Y4}|'\\d{2}|0\\d|3[2-9]|[4-9]\\d)(?!\\d)`,
    (p, known) => theMonth(yearOf(p.y, known), monthOf(p.m)),
  ],
  [`(?<!\\d)(?<y>${Y4}),? (?<m>${MONTH})\\b`, (p) => theMonth(Number(p.y), monthOf(p.m))],
  // 1994-95, 94/95, 2004-05: two years, one after the other. 2004-07 is a month.
  [
    `(?<![\\d/.-])(?<y>${YEAR}) ?[-/] ?(?<z>${YEAR})(?![\\d/.-])`,
    (p, known) => {
      const [y, z] = [yearOf(p.y, known), yearOf(p.z, known)];
      if (y === undefined || z === undefined) return undefined;
      const short = (p.y ?? '').length < 4;
      if (short && y % 100 < 32) return undefined;
      return z === y + 1 || ((p.z ?? '').length === 4 && z > y) || (z > y && z % 100 > 12)
        ? years(y, z)
        : undefined;
    },
  ],
  // 1994-07, 7/1994, 7/94
  [
    `(?<![\\d/.-])(?<y>${Y4})[-/.](?<m>\\d{1,2})(?![\\d/.-])`,
    (p) => theMonth(Number(p.y), Number(p.m)),
  ],
  [
    `(?<![\\d/.-])(?<m>\\d{1,2})[-/.](?<y>${Y4}|'\\d{2}|3[2-9]|[4-9]\\d)(?![\\d/.-])`,
    (p, known) => theMonth(yearOf(p.y, known), Number(p.m)),
  ],
  // 5th birthday; the day she was born; newborn
  [
    `(?<!\\d)(?<n>\\d{1,3})(?:st|nd|rd|th) (?:b-?day|birthday)`,
    (p, { birthday }) => birthday && same(later(birthday, { years: Number(p.n) })),
  ],
  [
    `\\b(?:the )?day (?:\\S+ ){1,3}(?:was|were) born\\b`,
    (_, { birthday }) => birthday && same(birthday),
  ],
  [
    `\\bnew-?born\\b`,
    (_, { birthday }) => birthday && { from: birthday, to: later(birthday, { days: 28 }) },
  ],
  // 6 months old; age 3 weeks
  [
    `\\b(?<lead>aged? |was |turned )?(?<!\\d)(?<n>\\d{1,3}) ?(?<of>months?|mos?|weeks?|wks?|days?)(?<old> old)?\\b`,
    (p, { birthday }, whole) => {
      if (!birthday || !(p.lead || p.old || whole === `${p.n} ${p.of}`)) return undefined;
      const n = Number(p.n);
      const unit = p.of?.startsWith('m') ? 'months' : p.of?.startsWith('w') ? 'weeks' : 'days';
      return until(birthday, unit, n, n + 1);
    },
  ],
  // Age 5, ages 5 to 7, 5 years old, she was 5, in her 20s
  [
    `\\b(?:in )?(?:her|his|their|my|our) (?<n>\\d0)'?s\\b`,
    (p, { birthday }) =>
      birthday ? until(birthday, 'years', Number(p.n), Number(p.n) + 10) : undefined,
  ],
  [
    `\\bage[ds]? (?:of |about |around )?(?<n>\\d{1,3})(?: ?(?:-|to|or|and) ?(?<z>\\d{1,3}))?(?!\\d)`,
    ages,
  ],
  [
    `(?<!\\d)(?<n>\\d{1,3})(?: ?(?:-|to|or) ?(?<z>\\d{1,3}))?[ -]?(?:years?|yrs?)[ -]olds?\\b`,
    ages,
  ],
  [`(?<!\\d)(?<n>\\d{1,3}) ?y\\/?o\\b`, ages],
  [
    `\\b(?:was|were|turned|turning|turns) (?:about |around |only |just )?(?<n>\\d{1,3})(?: or (?<z>\\d{1,3}))?(?![\\d:])`,
    ages,
  ],
  // Kindergarten, 3rd grade, senior year
  [`\\bkindergarten\\b`, (_, known) => grade(0, known)],
  [`(?<!\\d)(?<n>\\d{1,2})(?:st|nd|rd|th) grade\\b`, (p, known) => grade(Number(p.n), known)],
  [`\\bgrade (?<n>\\d{1,2})(?!\\d)`, (p, known) => grade(Number(p.n), known)],
  [
    `\\b(?<n>freshman|sophomore|junior|senior) (?:year|prom|pictures?|photos?)\\b(?!.*(?:college|university))`,
    (p, known) =>
      grade(9 + ['freshman', 'sophomore', 'junior', 'senior'].indexOf(p.n ?? ''), known),
  ],
  // The 90s, the late 1980s
  [
    `\\b(?:(?<part>early|mid|late)[- ])?(?:the )?(?<y>(?:1[89]|20)?\\d0)'?s\\b`,
    (p, known) => {
      const y = yearOf(p.y, known);
      if (y === undefined) return undefined;
      const [a, b] = { early: [0, 3], mid: [4, 6], late: [7, 9] }[p.part ?? ''] ?? [0, 9];
      return years(y + (a as number), y + (b as number));
    },
  ],
  // 1994, early 1994, '94, or nothing but 94
  [
    `\\b(?:(?<part>early|mid|late)[- ](?:in )?)?(?<y>${Y4})(?:-?ish)?(?!\\w)`,
    (p) => {
      const y = Number(p.y);
      const [a, b] = { early: [1, 4], mid: [5, 8], late: [9, 12] }[p.part ?? ''] ?? [1, 12];
      return { from: day(y, a as number, 1), to: lastOf(y, b as number) };
    },
  ],
  [`(?<![\\w'])(?<y>'\\d{2})(?!\\w)`, (p, known) => years(yearOf(p.y, known))],
  [`^(?<y>3[2-9]|[4-9]\\d)$`, (p, known) => years(yearOf(p.y, known))],
];

/** With no year of its own. "May" and "march" are left out: they are other words as often. */
const TIME_OF_YEAR = new RegExp(
  `\\b(?:${holidayPattern}|${SEASON}|${MONTH.replace('mar(?:ch)?|', '').replace('may|', '')})\\b`,
);
const PATTERNS = KINDS.map(([pattern, read]) => ({ pattern: new RegExp(pattern, 'g'), read }));
/** Not then, but some other time: how long before or after, nobody says. */
const OTHER_TIME =
  /\b(?:not|never|before|after|until|till|since)(?: (?:the|about|around|in|her|his|their))* $/;
const JOINS = /^ ?(?:-|to|or|and|&|through|thru|,) ?(?:the )?$/;

interface Found {
  at: number;
  end: number;
  days: Days;
  /** Tied to the one before it: "1994 to 1996". */
  joined: boolean;
}

/**
 * Everything in the words that says when, in the order it was written, and what is left of them; nothing
 * when it is some other time.
 */
function find(text: string, known: Known): { found: Found[]; left: string } {
  const found: Found[] = [];
  let left = text;
  for (const { pattern, read } of PATTERNS) {
    left = left.replace(pattern, (whole: string, ...rest: unknown[]) => {
      const parts = (typeof rest.at(-1) === 'object' ? rest.at(-1) : {}) as Parts;
      const at = rest.find((r) => typeof r === 'number') as number;
      const days = read(parts, known, text);
      if (!days || !possible(days, known)) return whole;
      // "Age 18" of someone who turned eighteen this fall goes no further than today.
      const to = latest(days.to, known.today) === days.to ? known.today : days.to;
      found.push({ at, end: at + whole.length, days: { from: days.from, to }, joined: false });
      // Out of the way, without moving what comes after.
      return '#'.repeat(whole.length);
    });
  }
  found.sort((a, b) => a.at - b.at);
  for (const [i, f] of found.entries()) {
    if (OTHER_TIME.test(text.slice(0, f.at))) return { found: [], left };
    f.joined = i > 0 && JOINS.test(text.slice((found[i - 1] as Found).end, f.at));
  }
  return { found, left };
}

/** The first photographs of people were taken around 1840, and nobody has a photo of tomorrow. */
function possible({ from, to }: Days, { today }: Known): boolean {
  return from >= '1840-01-01' && from <= today && from <= to;
}

/** The days that are in both. */
function overlap(a: Days, b: Days): Days | undefined {
  const from = latest(a.from, b.from);
  const to = latest(a.to, b.to) === a.to ? b.to : a.to;
  return from <= to ? { from, to } : undefined;
}
const latest = (a: string, b: string) => (a > b ? a : b);

// ---- Days ------------------------------------------------------------------------------------------

const written = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const day = (y: number, m: number, d: number) => written(Date.UTC(y, m - 1, d));
const lastOf = (y: number, m: number) => day(y, m + 1, 0);
const same = (d: string): Days => ({ from: d, to: d });
const on = (y: number, m: number, d: number) => same(day(y, m, d));
const split = (d: string) => d.split('-').map(Number) as [number, number, number];
const yearIn = (d: string) => Number(d.slice(0, 4));

const years = (y: number | undefined, z = y): Days | undefined =>
  y === undefined || z === undefined ? undefined : { from: day(y, 1, 1), to: day(z, 12, 31) };

const theMonth = (y: number | undefined, m: number): Days | undefined =>
  y !== undefined && m >= 1 && m <= 12 ? { from: day(y, m, 1), to: lastOf(y, m) } : undefined;

/** A day that there was: never the 31st of February. */
function theDay(
  y: number | string | undefined,
  m: number | string | undefined,
  d: number | string | undefined,
): Days | undefined {
  const [yy, mm, dd] = [Number(y), Number(m), Number(d)];
  if (!yy || mm < 1 || mm > 12 || dd < 1 || dd > 31) return undefined;
  const at = day(yy, mm, dd);
  return split(at)[1] === mm ? same(at) : undefined;
}

/** "1994", "'94" or "94", which is the last time there was a year ending so. */
function yearOf(text: string | undefined, { today }: Known): number | undefined {
  const n = Number(text?.replace("'", ''));
  if (!text || Number.isNaN(n)) return undefined;
  if (n > 99) return n;
  return 2000 + n > yearIn(today) ? 1900 + n : 2000 + n;
}

const monthOf = (name = '') =>
  MONTH_NAMES.findIndex((m) => m.toLowerCase().startsWith(name.slice(0, 3))) + 1;

function season(p: Parts, known: Known): Days | undefined {
  const y = yearOf(p.y, known);
  const [a, b] = SEASONS[p.n ?? ''] ?? [1, 12];
  return y === undefined ? undefined : { from: day(y, a, 1), to: lastOf(y, b) };
}

/** The nth Sunday (0) to Saturday (6) of a month. */
function nth(y: number, m: number, weekday: number, n: number): Days {
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  return on(y, m, 1 + ((weekday - first + 7) % 7) + (n - 1) * 7);
}

/** Easter, from Good Friday to the Monday (the "anonymous Gregorian" reckoning). */
function easter(y: number): Days {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const h =
    (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  const sunday = Date.UTC(y, Math.floor(n / 31) - 1, (n % 31) + 1);
  return { from: written(sunday - 2 * 86_400_000), to: written(sunday + 86_400_000) };
}

// ---- Ages ------------------------------------------------------------------------------------------

function later(d: string, by: { years?: number; months?: number; days?: number }): string {
  const [y, m, dd] = split(d);
  const month = m - 1 + (by.months ?? 0);
  const at = Date.UTC(y + (by.years ?? 0), month, dd + (by.days ?? 0));
  // A month after the 31st is the end of the next one, not a day into the one after.
  const slipped = by.months && new Date(at).getUTCMonth() !== ((month % 12) + 12) % 12;
  return slipped ? written(Date.UTC(y + (by.years ?? 0), month + 1, 0)) : written(at);
}

/** From being `n` of these old to the day before being `z`. */
function until(
  birthday: string,
  unit: 'years' | 'months' | 'weeks' | 'days',
  n: number,
  z: number,
) {
  const at = (k: number) =>
    unit === 'weeks' ? later(birthday, { days: k * 7 }) : later(birthday, { [unit]: k });
  return { from: at(n), to: later(at(z), { days: -1 }) };
}

function ages(p: Parts, { birthday }: Known): Days | undefined {
  const [n, z] = [Number(p.n), Number(p.z ?? p.n)];
  if (!birthday || n > 120 || z < n || z > 120) return undefined;
  return until(birthday, 'years', n, z + 1);
}

/** School starts in the September after they turn five, as it does for most, and a grade ends in June. */
function grade(n: number, { birthday }: Known): Days | undefined {
  if (!birthday || n > 12) return undefined;
  const [y] = split(birthday);
  const start = y + 5 + (birthday.slice(5) > '09-01' ? 1 : 0) + n;
  return { from: day(start, 9, 1), to: day(start + 1, 6, 30) };
}
