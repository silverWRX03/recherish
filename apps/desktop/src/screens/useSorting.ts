/**
 * Sorting "Not sure when". One undated print after another comes to the hand, and goes where it is
 * told: to a part, to "Left out", or back for later. A bundle goes by its slip of paper, and a whole
 * pile by its card. Each of these is one step for Undo, and what Undo brings back is seen to come back.
 * Any other photo in the hand can be asked for another part too, with "Move".
 */
import {
  isLeftOut,
  LEFT_OUT,
  leaveOut,
  moveAbout,
  printsIn,
  putAllIn,
  putIn,
  putPileIn,
  UNSURE,
} from '@recherish/autobuilder';
import { type Placement, placements as placeAll, type Size } from '@recherish/engine';
import type { Node, Pose, Project } from '@recherish/schema';
import type { Hand, HandTool } from '@recherish/table';
import { type RefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../app/store.ts';
import { type Bundle, bundlesOf, type Drag, slipRoom, slipsOn } from './bundles.ts';
import { pillUnder, rollPills, type View } from './Pills.tsx';
import {
  inView,
  type Lying,
  lyingOn,
  pileTouched,
  pileUnder,
  samePose,
  sees,
  wholeTable,
} from './views.ts';

/** What sorting needs from the table it is done on. */
interface TableHands {
  project: Project;
  bundles: readonly Bundle[];
  /** The print in the hand. */
  turned: ReadonlySet<string>;
  drag: Drag | null;
  cameraNow: RefObject<Pose | null>;
  viewportNow: RefObject<Size | null>;
  /** The view the camera is at: the whole table, or a pile. */
  hereNow: RefObject<string | undefined>;
  /** Brings a print to the hand; `next` after another, quickly but seen to come. */
  pickUp: (nodeId: string, how?: { at?: Placement | undefined; next?: boolean }) => void;
  /** Puts down what is in the hand, and goes back to where the camera was. */
  putDown: () => void;
  /** The same for a print that has just gone to a pile: the box as it was, and as it is now. */
  putDownIn: (was: Project, next: Project) => void;
  /** Holds what is in the hand over the row of parts, or as it is held otherwise. */
  holdUp: (nodeId: string, overParts: boolean) => void;
  /** Nothing in the hand any more, with the camera left where it is. */
  emptyHand: () => void;
  /** Remembers where the camera is, to come back to. */
  leaveFrom: () => void;
  slide: (what: { ids: readonly string[] }) => void;
  flyTo: (to: Pose, ms?: number) => void;
}

/** The same name pressed twice within this is one press: nobody has seen the next print yet. */
const TWICE_MS = 400;

const isUnsure = (n: Node | undefined) => n?.kind !== 'note' && n?.groupId === UNSURE;
const nodeIn = (p: Project, id: string | undefined) => p.nodes.find((n) => n.id === id);

export function useSorting(table: TableHands) {
  const { project, bundles, turned, drag } = table;
  const { cameraNow, viewportNow, hereNow } = table;
  const { pickUp, putDown, putDownIn, holdUp, emptyHand, leaveFrom, slide, flyTo } = table;
  const commit = useApp((s) => s.commit);

  /** The slip whose bundle is in the hand. */
  const [taken, setTaken] = useState<string | null>(null);
  /** "Move" was pressed for this print. */
  const [moving, setMoving] = useState<string | null>(null);
  const [taker, setTaker] = useState<{ groupId: string; pill: boolean } | null>(null);

  const [held] = turned;
  // A print picked up instead of it puts the bundle down. And whichever comes, it is not asked to move yet.
  useEffect(() => {
    if (held) setTaken(null);
    setMoving(null);
  }, [held]);
  const bundle = held ? undefined : bundles.find((b) => b.id === taken);
  const slips = useMemo(() => slipsOn(bundles, drag, project.seed), [bundles, drag, project.seed]);
  const one = isUnsure(nodeIn(project, held)) ? held : undefined;
  const move = held === moving && !one ? held : undefined;

  // For callbacks that outlive the render they were made in.
  const now = useRef({ one, move, bundle, bundles });
  now.current = { one, move, bundle, bundles };

  // ---- One after another ------------------------------------------------------------------------
  /** Put off for later in this round, and whether any was put somewhere: then those come round again. */
  const round = useRef({ later: new Set<string>(), sorted: false });
  useEffect(() => {
    if (!one) round.current = { later: new Set(), sorted: false };
  }, [one]);

  /** The one after this, in the order they lie; none when all the others were put off, too. */
  const nextAfter = useCallback((p: Project, id: string): string | undefined => {
    const lying = printsIn(p, UNSURE);
    const i = lying.indexOf(id);
    const others = [...lying.slice(i + 1), ...lying.slice(0, Math.max(i, 0))];
    const { later, sorted } = round.current;
    const fresh = others.find((q) => !later.has(q));
    if (fresh || !sorted) return fresh;
    round.current = { later: new Set(), sorted: false };
    return others[0];
  }, []);

  /** The next one comes; with none left the whole table is seen again. */
  const goOn = useCallback(
    (was: Project, id: string, next: Project) => {
      const following = nextAfter(was, id);
      if (following) {
        now.current = { ...now.current, one: following };
        pickUp(following, { at: placeAll(next).get(following), next: true });
        return;
      }
      const left = printsIn(next, UNSURE);
      if (left.length) return putDown();
      emptyHand();
      const vp = viewportNow.current;
      if (vp) flyTo(wholeTable(placeAll(next), vp), 1200);
    },
    [nextAfter, pickUp, putDown, emptyHand, flyTo, viewportNow],
  );

  /** The view of a pile, or of the whole table when that pile is gone. */
  const viewOf = useCallback(
    (p: Project, groupId: string): Pose | null => {
      const vp = viewportNow.current;
      if (!vp) return null;
      const placed = placeAll(p);
      const pile = p.nodes.flatMap((n) => (n.groupId === groupId ? (placed.get(n.id) ?? []) : []));
      const slips = groupId === UNSURE ? slipRoom(bundlesOf(p)) : [];
      return inView(pile, vp, { slips }) ?? wholeTable(placed, vp);
    },
    [viewportNow],
  );

  /** What is in the hand goes into a pile. */
  const put = useCallback(
    (groupId: string) => {
      const p = useApp.getState().project;
      const { one: id, bundle: many } = now.current;
      if (!p) return;
      if (many) {
        const next = putAllIn(p, many.nodeIds, groupId);
        if (next === p) return;
        slide({ ids: many.nodeIds });
        setTaken(null);
        // Nor anywhere to go back to: the next print put down stays where they are by then.
        emptyHand();
        now.current = { ...now.current, bundle: undefined };
        commit('Move a bundle', () => next);
        const rest = viewOf(next, UNSURE);
        if (rest) flyTo(rest, 900);
        return;
      }
      if (!id || !isUnsure(nodeIn(p, id))) return;
      const next = groupId === LEFT_OUT ? leaveOut(p, id) : putIn(p, id, groupId);
      if (next === p) return;
      slide({ ids: [id] });
      commit(groupId === LEFT_OUT ? 'Leave out' : 'Put in a part', () => next);
      round.current.sorted = true;
      goOn(p, id, next);
    },
    [commit, slide, goOn, flyTo, viewOf, emptyHand],
  );

  const letGo = useCallback(() => {
    setTaken(null);
    putDown();
  }, [putDown]);

  const later = useCallback(() => {
    const p = useApp.getState().project;
    const { one: id } = now.current;
    if (!p || !id) return letGo();
    round.current.later.add(id);
    goOn(p, id, p);
  }, [goOn, letGo]);

  /** Its date was written, and it has gone to its place; when nobody can tell from it, it waits for later. */
  const onDated = useCallback(
    (was: Project, id: string, next: Project) => {
      if (next === was) round.current.later.add(id);
      else round.current.sorted = true;
      goOn(was, id, next);
    },
    [goOn],
  );

  /** Back to the one before, to look again. */
  const before = useCallback(() => {
    const p = useApp.getState().project;
    const { one: id } = now.current;
    const lying = p && id ? printsIn(p, UNSURE) : [];
    const back = lying.at(lying.indexOf(id as string) - 1);
    if (!back || back === id) return;
    now.current = { ...now.current, one: back };
    pickUp(back, { next: true });
  }, [pickUp]);

  // A double-click is one press: the second would send off a print nobody has seen.
  const lastPress = useRef({ what: '', at: 0 });
  const pressedTwice = useCallback((what: string) => {
    const { what: was, at } = lastPress.current;
    const t = performance.now();
    lastPress.current = { what, at: t };
    return was === what && t - at < TWICE_MS;
  }, []);

  // ---- "Move" ------------------------------------------------------------------------------------
  /** The parts come back into sight under the print in the hand, to press one of them. */
  const askWhere = useCallback(
    (id: string) => {
      setMoving(id);
      holdUp(id, true);
    },
    [holdUp],
  );
  const notNow = useCallback(() => {
    const { move: id } = now.current;
    setMoving(null);
    if (id) holdUp(id, false);
  }, [holdUp]);

  /** To the pile with that name. In the one it lies in already, it goes back to its place. */
  const toPile = useCallback(
    (p: Project, id: string, groupId: string): Project => {
      const node = nodeIn(p, id);
      slide({ ids: [id] });
      if (node?.groupId === groupId) return p;
      const next = putIn(p, id, groupId);
      commit(isLeftOut(node) ? 'Put back' : 'Move to another pile', () => next);
      return next;
    },
    [commit, slide],
  );
  const moveTo = useCallback(
    (groupId: string) => {
      const p = useApp.getState().project;
      const { move: id } = now.current;
      if (!p || !id) return;
      now.current = { ...now.current, move: undefined };
      putDownIn(p, toPile(p, id, groupId));
    },
    [toPile, putDownIn],
  );

  /** A name along the bottom was pressed. */
  const onPill = useCallback(
    (view: View, byMouse: boolean) => {
      if (byMouse && pressedTwice(view.id)) return;
      if (now.current.move) {
        if (view.groupId) moveTo(view.groupId);
        return;
      }
      if (now.current.one || now.current.bundle) {
        if (view.groupId) put(view.groupId);
        return;
      }
      const p = useApp.getState().project;
      const first = p && view.id === UNSURE && hereNow.current === UNSURE && printsIn(p, UNSURE)[0];
      // There already: the first one comes to the hand.
      if (first) pickUp(first);
      else if (view.pose) flyTo(view.pose);
    },
    [put, moveTo, pickUp, flyTo, pressedTwice, hereNow],
  );

  const tools = useMemo(
    (): HandTool[] =>
      move
        ? [{ label: 'Not now', onPress: notNow }]
        : [
            { label: 'Leave out', onPress: () => pressedTwice('out') || put(LEFT_OUT) },
            { label: 'Later', onPress: () => pressedTwice('later') || later() },
          ],
    [move, notNow, put, later, pressedTwice],
  );

  // ---- A bundle, by its slip ----------------------------------------------------------------------
  /** Pressed, not dragged: the bundle is in the hand, and waits to be told where. */
  const onSlip = useCallback(
    (slipId: string) => {
      const found = now.current.bundles.find((b) => b.id === slipId);
      const p = useApp.getState().project;
      const vp = viewportNow.current;
      if (!found || !p || !vp) return;
      if (now.current.bundle?.id === slipId) return letGo();
      leaveFrom();
      setTaken(slipId);
      const placed = placeAll(p);
      const pose = inView(
        found.nodeIds.flatMap((id) => placed.get(id) ?? []),
        vp,
        { words: true, slips: slipRoom([found]) },
      );
      if (pose) flyTo(pose, 800);
    },
    [flyTo, leaveFrom, letGo, viewportNow],
  );

  // ---- Dragged onto something ----------------------------------------------------------------------
  const lying = useRef<Lying[] | null>(null);
  const over = useRef<typeof taker>(null);
  const rolling = useRef(0);

  /** While something is dragged: which pile would take it, by its name or by what lies under the hand. */
  const onOver = useCallback((d: Drag, hand: Hand | undefined) => {
    const p = useApp.getState().project;
    cancelAnimationFrame(rolling.current);
    if (!p || !hand) return;
    // The names roll by under a hand that keeps still.
    if (rollPills(hand.x, hand.y)) rolling.current = requestAnimationFrame(() => onOver(d, hand));
    lying.current ??= lyingOn(p);
    const node = nodeIn(p, d.id);
    const home = node?.groupId ?? UNSURE;
    const pill = pillUnder(hand.x, hand.y);
    let onto: string | undefined = pill;
    if (!onto && node && node.kind !== 'note') {
      const own = lying.current.find((q) => q.id === d.id);
      onto = own && pileUnder(lying.current, d.id, { x: own.x + d.dx, y: own.y + d.dy })?.groupId;
    } else if (!onto) onto = pileTouched(lying.current, home, hand.table);
    const was = over.current;
    if (was?.groupId === onto && was?.pill === (pill !== undefined)) return;
    over.current = onto ? { groupId: onto, pill: pill !== undefined } : null;
    // Where it is already takes nothing new.
    setTaker(onto === home ? null : over.current);
  }, []);

  /** Let go of. True when it was put in a pile here; otherwise it lies where it was dropped. */
  const onDrop = useCallback(
    (d: Drag): boolean => {
      const onto = over.current;
      cancelAnimationFrame(rolling.current);
      over.current = null;
      lying.current = null;
      setTaker(null);
      const p = useApp.getState().project;
      const vp = viewportNow.current;
      if (!p || !vp) return false;
      /**
       * Seen whole before, the table is seen whole again; so it is when the pile looked at is gone. What
       * a bundle leaves behind comes closer. After a single print nothing moves: the hand is on its way
       * to the next.
       */
      const refit = (next: Project, many = false) => {
        const here = hereNow.current;
        const waits = printsIn(next, UNSURE).length > 0;
        const rest = many && waits && here === UNSURE ? viewOf(next, UNSURE) : null;
        if (rest) return flyTo(rest, 900);
        const emptied = !waits && printsIn(p, UNSURE).length > 0;
        const gone = here ? !waits && here === UNSURE : emptied;
        const noPart = here && here !== UNSURE && !next.chapters.some((c) => c.id === here);
        if (here !== 'all' && !gone && !noPart) return;
        const whole = wholeTable(placeAll(next), vp);
        if (cameraNow.current && !samePose(cameraNow.current, whole)) flyTo(whole, 1100);
      };
      const many = now.current.bundles.find((b) => b.id === d.id);
      if (many) {
        const next =
          onto && onto.groupId !== UNSURE
            ? putAllIn(p, many.nodeIds, onto.groupId)
            : onto
              ? p
              : moveAbout(p, many.nodeIds, { x: d.dx, y: d.dy });
        slide({ ids: many.nodeIds });
        if (now.current.bundle) emptyHand();
        setTaken(null);
        // On its own pile's name, it goes back to its place.
        if (next === p) return true;
        commit('Move a bundle', () => next);
        refit(next, onto !== null);
        return true;
      }
      const node = nodeIn(p, d.id);
      if (!node || !onto) return false;
      if (node.kind === 'note') {
        if (onto.groupId === node.groupId) return false;
        const pile = printsIn(p, node.groupId);
        const next = putPileIn(p, node.groupId, onto.groupId);
        if (next === p) return false;
        slide({ ids: pile });
        commit('Move a pile', () => next);
        refit(next);
        return true;
      }
      if (!onto.pill) return false;
      if (now.current.one === d.id && onto.groupId !== node.groupId) {
        put(onto.groupId);
        return true;
      }
      if (now.current.move === d.id) {
        moveTo(onto.groupId);
        return true;
      }
      const next = toPile(p, d.id, onto.groupId);
      if (next !== p) refit(next);
      return true;
    },
    [commit, slide, put, moveTo, toPile, flyTo, viewOf, emptyHand, cameraNow, viewportNow, hereNow],
  );

  // ---- Undo, seen ----------------------------------------------------------------------------------
  /** One step back, or forward again: what moved is seen to move, and comes to the hand if it was in it. */
  const onStep = useCallback(
    (was: Project, is: Project) => {
      const vp = viewportNow.current;
      const camera = cameraNow.current;
      const old = new Map(was.nodes.map((n) => [n.id, n]));
      const prints = is.nodes.filter((n) => n.kind !== 'note');
      if (!vp || !camera) return;
      if (prints.length !== was.nodes.filter((n) => n.kind !== 'note').length) {
        // Photos have gone from the table, or are back on it. What was in the hand may be one of them.
        setTaken(null);
        emptyHand();
        flyTo(wholeTable(placeAll(is), vp), 900);
        return;
      }
      const moved = prints.filter((n) => {
        const o = old.get(n.id);
        return o && (o.groupId !== n.groupId || !sameSpot(o, n));
      });
      if (!moved.length) return;
      slide({ ids: moved.map((n) => n.id) });
      if (!moved.some((n) => old.get(n.id)?.groupId !== n.groupId)) return;
      const placed = placeAll(is);
      const back = moved.filter((n) => isUnsure(n) && !isUnsure(old.get(n.id)));
      const { one: id, bundle: many } = now.current;
      if (id && back.length === 1) {
        const came = back[0]?.id as string;
        round.current.later.delete(came);
        now.current = { ...now.current, one: came };
        pickUp(came, { at: placed.get(came), next: true });
        return;
      }
      if (id && !back.length && !isUnsure(nodeIn(is, id))) {
        round.current.sorted = true;
        goOn(was, id, is);
        return;
      }
      if (id && !back.length) return;
      const here = hereNow.current;
      if (id || many) {
        // More than one came back: the hand is empty again, and they are seen to lie down.
        setTaken(null);
        emptyHand();
        const pose = viewOf(is, UNSURE);
        if (pose) flyTo(pose, 900);
        return;
      }
      if (here === 'all') flyTo(wholeTable(placed, vp), 900);
      else if (!moved.some((n) => sees(camera, vp, placed.get(n.id) as Placement))) {
        const pose = viewOf(is, (moved[0] as Node).groupId);
        if (pose) flyTo(pose, 1100);
      }
    },
    [slide, pickUp, goOn, emptyHand, viewOf, flyTo, cameraNow, viewportNow, hereNow],
  );
  useEffect(
    () =>
      useApp.subscribe((s, was) => {
        if (!s.project || !was.project || s.project === was.project) return;
        const undone = was.past.length > 0 && s.future.at(-1) === was.past.at(-1);
        const redone = was.future.length > 0 && s.past.at(-1) === was.future.at(-1);
        if (undone || redone) onStep(was.project, s.project);
      }),
    [onStep],
  );

  // ---- Keys ----------------------------------------------------------------------------------------
  /** Never spoken of on screen: the parts by their number, and the arrows for later and back. */
  const onKey = useCallback(
    (e: KeyboardEvent): boolean => {
      const p = useApp.getState().project;
      const { one, move, bundle } = now.current;
      if (!p || !(one || move || bundle) || e.ctrlKey || e.metaKey || e.altKey) return false;
      if (e.key === 'Escape') (move ? notNow : letGo)();
      else if (/^[1-9]$/.test(e.key)) {
        const parts = [...p.chapters].sort((a, b) => a.order - b.order);
        const part = parts[Number(e.key) - 1];
        if (part && !e.repeat) (move ? moveTo : put)(part.groupId);
      } else if (move) return false;
      else if (e.key === 'ArrowRight') {
        if (!e.repeat) later();
      } else if (e.key === 'ArrowLeft') {
        if (!e.repeat) before();
      } else if (e.key === 'Delete') {
        if (!e.repeat) put(LEFT_OUT);
      } else return false;
      return true;
    },
    [letGo, notNow, put, moveTo, later, before],
  );

  // ---- What the table shows --------------------------------------------------------------------------
  const dragged = drag ? bundles.find((b) => b.id === drag.id) : undefined;
  const carried = useMemo(() => dragged && new Set(dragged.nodeIds), [dragged]);
  const going = taker ? nodeIn(project, drag?.id) : undefined;
  const pileGoing = going?.kind === 'note' ? going.groupId : undefined;
  const lifted = useMemo(() => {
    if (pileGoing) return new Set(printsIn(project, pileGoing));
    return bundle && new Set(bundle.nodeIds);
  }, [pileGoing, bundle, project]);
  const takerId = taker
    ? project.nodes.find((n) => n.kind === 'note' && n.groupId === taker.groupId)?.id
    : undefined;

  return {
    /** What is in the hand to be sorted: one print, a bundle, or one that goes from its part to another. */
    sorting: bundle
      ? ('many' as const)
      : one
        ? ('one' as const)
        : move
          ? ('move' as const)
          : undefined,
    askWhere,
    tools,
    slips,
    /** Prints that would all come along, and those that follow the hand. */
    held: lifted,
    carried,
    taker: taker?.groupId,
    takerId,
    letGo,
    forget: useCallback(() => setTaken(null), []),
    onPill,
    onSlip,
    onOver,
    onDrop,
    onDated,
    onKey,
  };
}

function sameSpot(a: Node, b: Node): boolean {
  const [s, t] = [a.transform, b.transform];
  return s === t || (s.x === t.x && s.y === t.y && s.rotationDeg === t.rotationDeg);
}
