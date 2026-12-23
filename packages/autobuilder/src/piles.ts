/** What the builder and a person's own changes both need to know about the piles on the table. */
import { PRINT_LONG_EDGE, type Rng } from '@recherish/engine';
import type { Asset, Node, Transform } from '@recherish/schema';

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

export function byName(a: Asset, b: Asset): number {
  return (a.originalName ?? a.id).localeCompare(b.originalName ?? b.id, 'en', { numeric: true });
}
