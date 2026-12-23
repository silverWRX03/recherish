/**
 * Made-up families, to find the ones a story is told badly for. Each comes from a number, so one that went
 * wrong can be asked for again: `family(812)`. Their photos lie as real ones do: a few scans of the baby,
 * hundreds a year since the first smartphone, whole years missing, six hundred from one day, dates from a
 * camera whose clock had stopped.
 */
import { type Rng, rng } from '@recherish/engine';
import {
  type Asset,
  createProject,
  type Look,
  type Occasion,
  type Project,
} from '@recherish/schema';
import type { Lid } from '../src/index.ts';

/** The day all of these boxes are made. */
export const TODAY = '2026-12-22';
const DAY = 86_400_000;

export interface Family {
  seed: number;
  /** What kind of family it is, in a few words. */
  about: string;
  lid: Lid;
  /** What they drop in first, and what they find a week later. */
  first: Asset[];
  later: Asset[];
}

const NAMES = [
  'Emma',
  'Jack',
  'Zoë',
  'Mom',
  'Dad',
  'Grandpa Joe',
  'Ana',
  'Ben',
  'Li',
  'José María',
];

const pickOf = <T>(r: Rng, all: readonly T[]): T => all[r.int(0, all.length - 1)] as T;
const chance = (r: Rng, p: number) => r.next() < p;
const dayAt = (time: number) => new Date(time).toISOString().slice(0, 10);
/** That many years before a day, give or take half a year, and never still to come. */
const yearsBefore = (day: string, years: number, r: Rng) =>
  dayAt(Math.min(Date.parse(TODAY), Date.parse(day) - (years * 365.25 + r.int(-180, 180)) * DAY));

export function family(seed: number): Family {
  const r = rng(seed, 'family');
  const occasion = pickOf<Occasion>(r, [
    'graduation',
    'graduation',
    'graduation',
    'birthday',
    'birthday',
    'anniversary',
    'retirement',
    'memorial',
    'memorial',
    'family_trip',
    'custom',
  ]);
  const lid = lidFor(occasion, r);
  const count = Math.max(1, Math.round(10 ** r.range(0, 3.7)));
  const [from, to] = spanOf(lid, r);
  const about = `${occasion}, ${from} to ${to}, ${count} photos`;
  const roll = new Roll(r, from, to);
  const first = roll.photos(count);
  const later = roll.photos(Math.max(1, Math.round(count * pickOf(r, [0, 0.1, 0.5, 2]))));
  return { seed, about, lid, first, later };
}

/** An empty box with this family's lid on it. */
export function lidded({ lid, seed }: Pick<Family, 'lid' | 'seed'>): Project {
  return createProject({
    projectId: '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b',
    seed: Math.imul(seed + 1, 2654435761) >>> 0,
    ...lid,
    now: `${TODAY}T21:00:00.000Z`,
  });
}

function lidFor(occasion: Occasion, r: Rng): Lid {
  const subjects = Array.from({ length: pickOf(r, [1, 1, 1, 2, 3]) }, () => pickOf(r, NAMES));
  const lid: Lid = { subjects: [...new Set(subjects)], occasion };
  const born = (years: number) => yearsBefore(TODAY, years, r);
  if (occasion === 'graduation' && chance(r, 0.85))
    lid.birthday = born(pickOf(r, [18, 18, 18, 14, 22]));
  if (occasion === 'birthday' && chance(r, 0.85))
    lid.birthday = born(pickOf(r, [1, 2, 5, 10, 16, 18, 21, 30, 50, 75, 100]));
  if (occasion === 'custom' && chance(r, 0.4)) lid.birthday = born(r.int(0, 90));
  if (occasion === 'anniversary' && chance(r, 0.8))
    lid.since = born(pickOf(r, [1, 5, 10, 25, 40, 50, 60]));
  if (occasion === 'retirement') {
    if (chance(r, 0.6)) lid.since = born(r.int(15, 45));
    if (chance(r, 0.4)) lid.birthday = born(r.int(58, 70));
  }
  if (occasion === 'memorial') {
    const lived = pickOf(r, [0.03, 0.4, 3, 9, 16, 24, 34, 52, 70, 84, 97]);
    const until = born(r.range(0, 6));
    if (chance(r, 0.85)) lid.birthday = dayAt(Date.parse(until) - lived * 365.25 * DAY);
    if (chance(r, 0.7)) lid.until = until;
  }
  return lid;
}

/** From when to when their photos are. */
function spanOf({ occasion, birthday, since, until }: Lid, r: Rng): [string, string] {
  if (occasion === 'family_trip' || (occasion === 'custom' && !birthday && chance(r, 0.4))) {
    const start = yearsBefore(TODAY, r.range(0.2, 12), r);
    const end = Date.parse(start) + pickOf(r, [0, 0, 2, 5, 10, 21, 45]) * DAY;
    return [start, dayAt(Math.min(end, Date.parse(TODAY)))];
  }
  const start =
    [birthday, since].filter(Boolean).sort()[0] ?? yearsBefore(TODAY, r.range(1, 50), r);
  // Some boxes begin before they were born, or before the wedding; some long after.
  const begins = pickOf(r, [0, 0, 0, -0.6, -4, 2, 8]);
  const end = until ?? dayAt(Date.parse(TODAY) - pickOf(r, [1, 1, 30, 200, 900]) * DAY);
  const from = Date.parse(start) + begins * 365.25 * DAY;
  return from < Date.parse(end) ? [dayAt(from), end] : [[start, end].sort()[0] as string, end];
}

/** One family's photos and movies, as they come off their phones and out of their drawers. */
class Roll {
  private n = 0;
  private filmed = 0;
  private bundle = 0;
  private readonly heavy: number;
  private readonly missing: Set<number>;
  /** The day that fills half of the box: the party, the graduation. */
  private readonly big: string | undefined;
  private readonly movies: number;
  private readonly undated: number;
  private readonly screens: number;
  private readonly bursts: number;
  private readonly wrong: number;
  /** One camera's clock had stopped, and starts here again whenever its battery is changed. */
  private readonly stopped: string;
  private readonly looked: boolean;

  private readonly r: Rng;
  private readonly from: string;
  private readonly to: string;

  constructor(r: Rng, from: string, to: string) {
    this.r = r;
    this.from = from;
    this.to = to;
    // Few in the first years and thousands since the phone; or, for some, the other way round.
    this.heavy = pickOf(r, [1, 1.6, 2.5, 4, 8, 0.5]);
    const years = Number(to.slice(0, 4)) - Number(from.slice(0, 4));
    this.missing = new Set(
      chance(r, 0.4)
        ? Array.from({ length: r.int(1, 5) }, () => Number(from.slice(0, 4)) + r.int(0, years))
        : [],
    );
    this.big = chance(r, 0.3) ? this.anyDay() : undefined;
    this.movies = pickOf(r, [0, 0, 0.02, 0.05, 0.2, 0.5]);
    this.undated = pickOf(r, [0, 0, 0.03, 0.1, 0.5, 1]) * (chance(r, 0.9) ? 1 : 0);
    this.screens = pickOf(r, [0, 0.02, 0.1]);
    this.bursts = pickOf(r, [0, 0.1, 0.4]);
    this.wrong = pickOf(r, [0, 0, 0.004, 0.02, 0.1]);
    this.stopped = pickOf(r, [
      '1970-01-01',
      '1980-01-01',
      '2000-01-01',
      '2005-01-01',
      '1902-03-03',
    ]);
    this.looked = chance(r, 0.85);
  }

  private anyDay(): string {
    const { r } = this;
    const [a, b] = [Date.parse(this.from), Date.parse(this.to)];
    for (let tries = 0; ; tries++) {
      const day = dayAt(a + r.next() ** (1 / this.heavy) * (b - a));
      if (tries > 20 || !this.missing.has(Number(day.slice(0, 4)))) return day;
    }
  }

  photos(count: number): Asset[] {
    const { r } = this;
    const out: Asset[] = [];
    while (out.length < count) {
      const day = this.big && chance(r, 0.5) ? this.big : this.anyDay();
      const at = Date.parse(day) + r.range(7, day === this.big ? 26 : 22) * 3_600_000;
      const burst = chance(r, this.bursts) ? r.int(2, 9) : 1;
      const mark = Array.from({ length: 16 }, () => r.int(0, 15));
      for (let k = 0; k < burst && out.length < count; k++) {
        out.push(this.one(at + k * r.int(400, 4000), mark));
      }
    }
    return out;
  }

  private one(at: number, scene: readonly number[]): Asset {
    const { r } = this;
    const n = this.n++;
    // The name of a file is made from what is in it, so it says nothing about when it came.
    const id = Array.from({ length: 12 }, () => r.int(0, 15).toString(16)).join('');
    const movie = chance(r, this.movies) && ++this.filmed <= 200;
    // Two phones and three envelopes of scans all count from one.
    const name = chance(r, 0.1)
      ? `scan ${r.int(1, 30)}`
      : `${pickOf(r, ['IMG_', 'DSC0', '', 'FullSizeRender-'])}${n}`;
    const screenshot = !movie && chance(r, this.screens);
    const tall = chance(r, 0.4);
    const mark = scene.map((d) => (chance(r, 0.06) ? d ^ (1 << r.int(0, 3)) : d));
    const look: Look = {
      sharp: Math.round(r.range(100, 700)),
      ...(chance(r, 0.95) ? { mark: mark.map((d) => d.toString(16)).join('') } : {}),
      ...(screenshot ? { screenshot } : {}),
    };
    return {
      id,
      type: movie ? 'video' : 'image',
      path: `media/originals/${id}.${movie ? 'mp4' : 'jpg'}`,
      originalName: `${name}.${movie ? 'mp4' : 'jpg'}`,
      width: tall ? 3024 : 4032,
      height: tall ? 4032 : 3024,
      ...(movie ? { durationSec: Math.round(r.range(0.3, 9) ** 2 * 10) / 10 } : {}),
      ...this.dated(at),
      ...(!movie && this.looked ? { look } : {}),
    };
  }

  private dated(at: number): Pick<Asset, 'capturedAt' | 'dateSource' | 'when' | 'bundle'> {
    const { r } = this;
    if (chance(r, this.undated)) {
      if (chance(r, 0.3)) this.bundle += 1;
      const scanned = {
        capturedAt: `${TODAY}T10:00:00.000-06:00`,
        dateSource: 'file_date' as const,
      };
      const file = chance(r, 0.6) ? scanned : { dateSource: 'unknown' as const };
      const year = new Date(at).getUTCFullYear();
      const folder = { when: { days: { from: `${year}-01-01`, to: `${year}-12-31` } } };
      return chance(r, 0.25) ? { ...file, ...folder } : { ...file, bundle: this.bundle };
    }
    if (chance(r, this.wrong)) {
      const after = new Date(Date.parse(this.stopped) + r.next() * 3 * DAY).toISOString();
      return { capturedAt: after.replace('Z', '-06:00'), dateSource: 'exif' };
    }
    const summer = [3, 4, 5, 6, 7, 8, 9].includes(new Date(at).getUTCMonth());
    const zone = summer ? '-05:00' : '-06:00';
    if (chance(r, 0.05)) {
      return { capturedAt: `${dayAt(at)}T12:00:00.000${zone}`, dateSource: 'filename' };
    }
    const clock = new Date(at).toISOString().replace('Z', zone);
    return { capturedAt: clock, dateSource: 'exif' };
  }
}
