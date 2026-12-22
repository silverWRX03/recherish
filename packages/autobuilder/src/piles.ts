/** What the builder and a person's own changes both need to know about the piles on the table. */
import { PRINT_LONG_EDGE, type Rng } from '@recherish/engine';
import { type Asset, type Chapter, type Node, type Transform, takenAt } from '@recherish/schema';

export const nodeId = (asset: Asset) => `n-${asset.id}`;

/** Room for one print in a chapter's pile. */
export const CELL_W = PRINT_LONG_EDGE * 1.02;
export const CELL_H = PRINT_LONG_EDGE * 0.86;
/** Between one row of piles and the next. */
export const ROW_GAP = 760;

// ---- Beside the story ------------------------------------------------------------------------------

/** Piles outside every chapter, so out of Watch: photos with no date, and photos left out. */
export const UNSURE = 'g-unsure';
export const LEFT_OUT = 'g-out';
export type Aside = typeof UNSURE | typeof LEFT_OUT;

const ASIDE: Record<Aside, { card: string; text: string }> = {
  [UNSURE]: { card: 'card-unsure', text: 'Not sure when' },
  [LEFT_OUT]: { card: 'card-out', text: 'Left out' },
};

/** Prints in these piles overlap, ten to a row. */
export const SLOT_W = PRINT_LONG_EDGE * 0.55;
const SLOT_H = PRINT_LONG_EDGE * 0.5;
const PER_ROW = 10;
/** From a pile's left edge to its first print: room for its card. */
export const ASIDE_INSET = 360;
/** From the last print of one of these piles to the first of the next. */
export const ASIDE_GAP = 840;

export function isAside(groupId: string): groupId is Aside {
  return groupId === UNSURE || groupId === LEFT_OUT;
}

/** Whether a print lies in "Left out", beside the story. */
export function isLeftOut(node: Node | undefined): boolean {
  return node !== undefined && node.kind !== 'note' && node.groupId === LEFT_OUT;
}

/** The word lying at the left of the pile. */
export function asideCard(pile: Aside): Node {
  return {
    id: ASIDE[pile].card,
    kind: 'note',
    style: 'note',
    text: ASIDE[pile].text,
    groupId: pile,
    transform: { x: -360, y: 0, scale: 1, rotationDeg: pile === UNSURE ? -1.5 : 1.2 },
    quarterTurns: 0,
  };
}

/** Where the nth print of the pile lies. */
export function asideSlot(k: number, r: Rng): Transform {
  return {
    x: (k % PER_ROW) * SLOT_W + r.range(-20, 20),
    y: Math.floor(k / PER_ROW) * SLOT_H + r.range(-20, 20),
    scale: 0.85,
    rotationDeg: r.range(-6, 6),
  };
}

/** The places in the pile that none of these prints lie on, one after another, without end. */
export function* asideSlots(taken: readonly Transform[], r: Rng): Generator<Transform, never> {
  for (let k = 0; ; k++) {
    const slot = asideSlot(k, r);
    const free = taken.every(
      (t) => Math.hypot(t.x - slot.x, t.y - slot.y) > PRINT_LONG_EDGE * 0.28,
    );
    if (free) yield slot;
  }
}

// ---- Ages and dates --------------------------------------------------------------------------------

export interface AgeBand {
  from: number;
  to: number;
  key: string;
  title: string;
}

export const AGE_BANDS: readonly AgeBand[] = [
  { from: 0, to: 4, key: 'age-0-4', title: 'The early years' },
  { from: 5, to: 9, key: 'age-5-9', title: 'School days' },
  { from: 10, to: 13, key: 'age-10-13', title: 'Growing up' },
  { from: 14, to: 200, key: 'age-14', title: 'These last years' },
];

/** How old they were on the day it was for them, which is how `when` is written (`localTime`). */
export function ageAt(birthday: string, when: string): number {
  const years = Number(when.slice(0, 4)) - Number(birthday.slice(0, 4));
  return when.slice(5, 10) < birthday.slice(5, 10) ? years - 1 : years;
}

/** The part of a life an age belongs to. */
export function bandOf(age: number): AgeBand {
  return (
    AGE_BANDS.find((b) => age >= b.from && age <= b.to) ??
    (AGE_BANDS[AGE_BANDS.length - 1] as AgeBand)
  );
}

/** Whether a day falls in the part of the life, or the years, that a chapter was made for. */
export function belongs(chapter: Chapter, day: string, birthday: string | undefined): boolean {
  if (birthday) {
    const age = ageAt(birthday, day);
    if (chapter.id === 'c-before') return age < 0;
    if (chapter.id.startsWith('c-age-')) return age >= 0 && chapter.id === `c-${bandOf(age).key}`;
  }
  const years = /^c-years-(\d+)-(\d+)$/.exec(chapter.id);
  if (years) {
    const year = Number(day.slice(0, 4));
    return year >= Number(years[1]) && year <= Number(years[2]);
  }
  const { startDate, endDate } = chapter;
  return Boolean(startDate && endDate && day >= startDate && day <= endDate);
}

/** "Ages 14 to 18", as far as the photos go. */
export function agesOf(band: Pick<AgeBand, 'from' | 'to'>, oldest: number): string {
  const to = Math.min(band.to, Math.max(oldest, band.from));
  return band.from === to ? `Age ${to}` : `Ages ${band.from} to ${to}`;
}

/** The chapter before they were born. */
export function beforeTitle(name: string): string {
  return name ? `Before ${name}` : 'Before';
}

/** The first and last day of these photos. */
export function span(assets: readonly Asset[]): { startDate?: string; endDate?: string } {
  const dates = assets
    .map((a) => takenAt(a)?.slice(0, 10))
    .filter((d): d is string => Boolean(d))
    .sort();
  const first = dates[0];
  const last = dates[dates.length - 1];
  return first && last ? { startDate: first, endDate: last } : {};
}

export function byName(a: Asset, b: Asset): number {
  return (a.originalName ?? a.id).localeCompare(b.originalName ?? b.id, 'en', { numeric: true });
}
