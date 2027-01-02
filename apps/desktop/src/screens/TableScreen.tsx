import {
  byFolder,
  changeLid,
  isLeftOut,
  LEFT_OUT,
  type Lid as LidWords,
  leaveOut,
  moveTo,
  othersOf,
  putBack,
  putIn,
  putOnTop,
  readAgain,
  renamePart,
  setLength,
  showLonger,
  takeOut,
  toItsPlace,
  turnPrint,
  UNSURE,
  USUAL_LENGTH,
  under,
  writeWhen,
} from '@recherish/autobuilder';
import {
  type Bounds,
  easingFor,
  flyPath,
  type Placement,
  placements as placeAll,
  placementBounds,
  type Size,
  storyOnly,
  unionBounds,
} from '@recherish/engine';
import type { Plays } from '@recherish/keepsake';
import { type Asset, localDay, type Node, type Pose, type Project } from '@recherish/schema';
import {
  type Arrival,
  type BackChange,
  type Hand,
  type HandTool,
  once,
  SAVE_NOW,
  screenToWorld,
  Table,
  type Zoomer,
} from '@recherish/table';
import {
  favoritesOf,
  hasSmallSounds,
  lasts,
  lookFor,
  notShown,
  openingOf,
  themeFor,
} from '@recherish/themes';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { writeBack } from '../app/backs.ts';
import { bundled, type Came } from '../app/bundles.ts';
import { fault } from '../app/faults.ts';
import { filesFromDrop } from '../app/importer.ts';
import { arrangeStory, canSpell, nameOf, revealWord } from '../app/letters.ts';
import { activitiesIn } from '../app/levels.ts';
import { useLoudness } from '../app/loudness.ts';
import { MediaCache } from '../app/media.ts';
import { readingHere } from '../app/reading.ts';
import { type SavedAs, saveKeepsake, useSaving } from '../app/saving.ts';
import { addSongs, hasSongs } from '../app/songs.ts';
import { keptOnPC } from '../app/storage.ts';
import { endMessage, useApp } from '../app/store.ts';
import { fillScreen, giveScreenBack } from '../app/wholeScreen.ts';
import { useStandIns } from '../dev/standIns.ts';
import { About } from '../ui/About.tsx';
import { GettingPhotos } from '../ui/GettingPhotos.tsx';
import { Levels, Trail } from '../ui/Levels.tsx';
import { Songs } from '../ui/Songs.tsx';
import { type SheetOnTable, TopBar } from '../ui/TopBar.tsx';
import { Unbroken } from '../ui/Unbroken.tsx';
import { Zoom } from '../ui/Zoom.tsx';
import { bundlesOf, type Drag, gathered, slipRoom } from './bundles.ts';
import { printAt } from './dropped.ts';
import { Incoming } from './Incoming.tsx';
import { Lid, type LidPlace } from './Lid.tsx';
import { Pills, type View } from './Pills.tsx';
import { lidToWriteOn } from './ShoeBox.tsx';
import { bringOthers, fannedOut, stackOf, withOthers } from './stack.ts';
import { useAdding } from './useAdding.ts';
import { useKeeping } from './useKeeping.ts';
import { useLooking } from './useLooking.ts';
import { useMarking } from './useMarking.ts';
import { useMessages } from './useMessages.tsx';
import { useScenes } from './useScenes.tsx';
import { useSorting } from './useSorting.ts';
import { inHand, inView, lyingOn, pileUnder, samePose, toSort, wholeTable } from './views.ts';
import { Watch } from './Watch.tsx';

/** Up to so many photos the small copy of each is brought as a box is opened. */
const WARMED = 2500;
/** About how many prints fly out of the box when photos are added. */
const FLYING = 110;

export function TableScreen({ project }: { project: Project }) {
  const { light, commit, undo, redo, closeBox, throwAwayBox } = useApp();
  const media = useMemo(() => new MediaCache(project.projectId), [project.projectId]);
  const [mediaVersion, setMediaVersion] = useState(0);
  const [viewport, setViewport] = useState<Size | null>(null);
  const [camera, setCamera] = useState<Pose | null>(null);
  const [turned, setTurned] = useState<ReadonlySet<string>>(new Set());
  /** The print in the hand shows its picture instead of its back. */
  const [faceUp, setFaceUp] = useState(false);
  /** The photo on top of the stack that is fanned out. */
  const [fan, setFan] = useState<string | null>(null);
  /** Prints sliding to new places: some of them, or the whole table. */
  const [glide, setGlide] = useState<ReadonlySet<string> | 'all' | null>(null);
  /** The lid is open, with the cursor there. */
  const [lidOpen, setLidOpen] = useState<LidPlace | null>(null);
  /** The sheet of paper they are reading. */
  const [reading, setReading] = useState<SheetOnTable | null>(null);
  /** The part's card whose name is being written. */
  const [naming, setNaming] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [arrivals, setArrivals] = useState<ReadonlyMap<string, Arrival>>(new Map());
  /** They are watching: once, or round and round. */
  const [watching, setWatching] = useState<'once' | 'keep' | null>(null);
  const flight = useRef(0);
  const photosInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);

  const look = themeFor(project.theme.themeId);
  media.setProject(project, look.motion.moviePart);
  useEffect(() => media.subscribe(() => setMediaVersion(media.version)), [media]);
  useEffect(() => () => media.dispose(), [media]);
  // Development only: lets browser tests see the photos and movies still on their way, and hold
  // movies back. Set here, not as the cache is made: in development React makes it twice and keeps
  // one, and only the one it keeps gets here.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    window.__recherishMedia = media;
    return () => {
      if (window.__recherishMedia === media) delete window.__recherishMedia;
    };
  }, [media]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: warm once per box, not on every edit.
  useEffect(() => {
    // Photos, and the stills on home movies' prints. With thousands of them the contact sheets see to that.
    const all = project.assets.filter((a) => a.type !== 'audio');
    if (all.length <= WARMED) void media.warm(all.map((a) => a.id));
  }, [media]);
  // Home movies on the table are made ready to play: those here already, and any that are added.
  const movieCount = project.nodes.filter((n) => n.kind === 'video').length;
  const measuredCount = project.assets.filter((a) => a.type === 'video' && a.loud).length;
  const moviePart = look.motion.moviePart;
  // biome-ignore lint/correctness/useExhaustiveDependencies: again when a movie comes, is found to be quiet, or they play longer.
  useEffect(() => media.readyMovies(), [media, movieCount, measuredCount, moviePart]);
  useLoudness(project.projectId, watching !== null);

  /** Undated photos that came together, each lot with a slip of paper on it. */
  const bundles = useMemo(() => bundlesOf(project), [project]);

  /** The photos of a stack that is fanned out, and where each of them lies meanwhile. */
  const fanned = useMemo(() => {
    const ids = fan === null ? [] : stackOf(project, fan);
    return ids.length > 1 ? fannedOut(ids, placeAll(project)) : new Map<string, Placement>();
  }, [fan, project]);

  // Where every print sits; unchanged prints keep the same object so they don't redraw.
  const prevPlacements = useRef(new Map<string, Placement>());
  const placements = useMemo(() => {
    const fresh = placeAll(project);
    const lay = drag ? new Map(fresh) : fresh;
    for (const [id, p] of fanned) fresh.set(id, p);
    if (drag) {
      const p = fresh.get(drag.id);
      if (p) fresh.set(drag.id, { ...p, x: p.x + drag.dx, y: p.y + drag.dy });
      const bundle = bundles.find((b) => b.id === drag.id);
      if (bundle) for (const q of gathered(bundle, fresh, drag, project.seed)) fresh.set(q.id, q);
      bringOthers(project, lay, fresh, fanned);
    }
    const prev = prevPlacements.current;
    for (const [id, p] of fresh) {
      const old = prev.get(id);
      if (old && samePlacement(old, p)) fresh.set(id, old);
    }
    prevPlacements.current = fresh;
    return fresh;
  }, [project, drag, bundles, fanned]);

  const overview = useCallback((vp: Size): Pose => wholeTable(placements, vp), [placements]);

  // Latest camera and window size, for callbacks that outlive the render they were made in.
  const cameraNow = useRef(camera);
  cameraNow.current = camera;
  const viewportNow = useRef(viewport);
  viewportNow.current = viewport;

  /** Where the camera is going, or went last on its own; null once a hand has moved the table. */
  const goal = useRef<Pose | null>(null);
  /** Longer for a long way, but never longer than `most`. */
  const flyTo = useCallback((to: Pose, ms = 1100, most = 6000) => {
    const from = cameraNow.current;
    const vp = viewportNow.current;
    if (!vp || !from) return;
    goal.current = to;
    const id = ++flight.current;
    const path = flyPath(from, to, vp);
    const ease = easingFor('gentle');
    const start = performance.now();
    const dur = Math.min(Math.max(ms, path.length * 520), most);
    const step = (now: number) => {
      if (flight.current !== id) return;
      const k = Math.min((now - start) / dur, 1);
      setCamera(path.at(ease(k)));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, []);

  /** The view the camera is at, or on its way to: the whole table, or a pile. */
  const hereNow = useRef<string | undefined>(undefined);
  const viewsNow = useRef<readonly View[]>([]);
  // Where the camera was before a photo was picked up, to put it back down there.
  const beforeTurn = useRef<{ pose: Pose; view: string | undefined } | null>(null);
  const placementsNow = useRef(placements);
  placementsNow.current = placements;

  const onCameraChange = useCallback((pose: Pose) => {
    flight.current += 1; // a hand on the table stops any camera flight
    beforeTurn.current = null;
    goal.current = null;
    setCamera(pose);
  }, []);

  /** With the buttons and the keys it goes no further off than a little beyond the whole table. */
  const zoomer = useRef<Zoomer | null>(null);
  const zoomBy = useCallback(
    (by: number) => {
      const vp = viewportNow.current;
      zoomer.current?.(by, vp ? overview(vp).zoom * 0.6 : undefined);
    },
    [overview],
  );

  // The first look at a box is the whole table. It stays the whole table when the window changes size.
  const measured = useRef<Size | null>(null);
  useEffect(() => {
    const was = measured.current;
    measured.current = viewport;
    if (!viewport) return;
    const at = goal.current ?? cameraNow.current;
    const resized = was && (was.width !== viewport.width || was.height !== viewport.height);
    if (at && !(resized && samePose(at, overview(was)))) return;
    flight.current += 1;
    goal.current = overview(viewport);
    setCamera(goal.current);
  }, [viewport, overview]);

  const glideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(glideTimer.current), []);
  const slide = useCallback((what: { id: string } | { ids: readonly string[] } | 'all') => {
    clearTimeout(glideTimer.current);
    const ids = what === 'all' ? null : 'id' in what ? [what.id] : what.ids;
    // Those still on their way go on: another may be sent off before the last one is there.
    // What lies under them goes too.
    const all = ids && withOthers(projectNow.current, ids);
    setGlide((was) => (all ? new Set([...(was && was !== 'all' ? was : []), ...all]) : 'all'));
    glideTimer.current = setTimeout(() => setGlide(null), ids ? 1100 : 1700);
  }, []);

  /** Nothing in the hand any more, and nowhere to go back to. */
  const emptyHand = useCallback(() => {
    setTurned((prev) => (prev.size ? new Set() : prev));
    setFaceUp(false);
    setFan(null);
    beforeTurn.current = null;
  }, []);
  /** Remembers where the camera is, or was going, for `putDown` to take it back to. */
  const leaveFrom = useCallback(() => {
    const pose = goal.current ?? cameraNow.current;
    if (pose) beforeTurn.current ??= { pose, view: hereNow.current };
  }, []);
  const putDown = useCallback(() => {
    const back = beforeTurn.current;
    emptyHand();
    // A pile that has shrunk since is seen as it is now; one that is gone leaves the whole table.
    const views = viewsNow.current;
    const view = back?.view ? (views.find((v) => v.id === back.view) ?? views[0]) : undefined;
    if (back) flyTo(view?.pose ?? back.pose, 900);
  }, [flyTo, emptyHand]);
  /** Puts down a print that has gone to another pile, in the box as it is now. */
  const putDownIn = useCallback(
    (was: Project, next: Project) => {
      const { pose = cameraNow.current, view } = beforeTurn.current ?? {};
      const vp = viewportNow.current;
      emptyHand();
      if (!pose || !vp) return;
      // Seen whole before, the table is seen whole again, with every pile on it. So it is when the part they
      // were looking at has gone with its last photo.
      const partIn = (p: Project) => p.chapters.some((c) => c.id === view);
      const whole = samePose(pose, wholeTable(placeAll(was), vp)) || (partIn(was) && !partIn(next));
      flyTo(whole ? wholeTable(placeAll(next), vp) : pose, 900);
    },
    [flyTo, emptyHand],
  );

  /**
   * Picks a print up, close enough to see. A photo turns over to be written on, but one to be sorted
   * is looked at first, and a home movie plays, with its sound. A part's card takes another name.
   */
  const pickUp = useCallback(
    (nodeId: string, { at, next = false }: { at?: Placement | undefined; next?: boolean } = {}) => {
      const p = at ?? placementsNow.current.get(nodeId);
      const vp = viewportNow.current;
      const node = projectNow.current.nodes.find((n) => n.id === nodeId);
      const card = node?.kind === 'note' && node.style === 'chapter_card';
      if (!p || !vp || !node || (node.kind === 'note' && !card)) return;
      // Another print is taken up instead: the way back stays the same.
      if (!turnedNow.current.size) leaveFrom();
      const sort = at !== undefined || node.groupId === UNSURE;
      const pose = sort && !card ? toSort(p, vp) : inHand(p, vp);
      // The next one to sort comes quickly, from wherever it lies.
      if (next) flyTo(pose, 480, 760);
      else flyTo(pose, 900);
      setNaming(card ? nodeId : null);
      setFan(null);
      setTurned(new Set(card ? [] : [nodeId]));
      setFaceUp(sort || node.kind === 'video');
    },
    [flyTo, leaveFrom],
  );
  /** Picks it up with its back before them, whatever it is. */
  const showBack = useCallback(
    (nodeId: string) => {
      if (!turnedNow.current.has(nodeId)) pickUp(nodeId);
      setFaceUp(false);
    },
    [pickUp],
  );
  const turnedNow = useRef(turned);
  turnedNow.current = turned;
  const namingNow = useRef(naming);
  namingNow.current = naming;
  const projectNow = useRef(project);
  projectNow.current = project;

  /** A message on the back that is before them. */
  const messages = useMessages(project.projectId, faceUp || watching ? undefined : [...turned][0]);
  const { talking } = messages;
  /** The strip of the home movie that is before them. */
  const scenes = useScenes({
    project,
    media,
    inHand: faceUp && !watching ? [...turned][0] : undefined,
    partSec: moviePart,
    placements,
    viewport,
    flyTo,
    pickUp,
    putDown,
  });

  /** Over the row of parts, to be put in one of them; or as it is held otherwise. */
  const holdUp = useCallback(
    (nodeId: string, overParts: boolean) => {
      const placed = placementsNow.current.get(nodeId);
      const vp = viewportNow.current;
      if (!placed || !vp) return;
      if (overParts) setFaceUp(true);
      flyTo((overParts ? toSort : inHand)(placed, vp), 500);
    },
    [flyTo],
  );

  // ---- Sorting ---------------------------------------------------------------------------------
  const sorting = useSorting({
    project,
    bundles,
    turned,
    drag,
    cameraNow,
    viewportNow,
    hereNow,
    pickUp,
    putDown,
    putDownIn,
    holdUp,
    emptyHand,
    leaveFrom,
    slide,
    flyTo,
  });
  const { onOver, onDrop, onSlip, letGo, forget, onDated: goOn, onKey: onSortingKey } = sorting;

  // ---- Several at once ---------------------------------------------------------------------------
  const { marked: marks, ...marking } = useMarking({ project, putDown, slide });

  // ---- One after another -------------------------------------------------------------------------
  const looking = useLooking({ project, turned, pickUp, putDown });

  // ---- A stack fanned out ------------------------------------------------------------------------
  const fannedNow = useRef(fanned);
  fannedNow.current = fanned;
  /** The photos under this one, out from under it and beside each other. */
  const fanOut = useCallback(
    (nodeId: string) => {
      const p = projectNow.current;
      const vp = viewportNow.current;
      const ids = stackOf(p, nodeId);
      if (!vp || ids.length < 2) return;
      leaveFrom();
      forget();
      slide({ ids });
      setTurned(new Set());
      setFaceUp(false);
      setFan(ids[0] as string);
      const pose = inView([...fannedOut(ids, placeAll(p)).values()], vp);
      if (pose) flyTo(pose, 900);
    },
    [leaveFrom, forget, slide, flyTo],
  );
  /** The fan is a stack again, or nothing: back to the table. One still to be sorted is in the hand again. */
  const layDown = useCallback(
    (top: string) => {
      const p = useApp.getState().project;
      const node = p?.nodes.find((n) => n.id === top);
      if (!p || node?.groupId !== UNSURE) return putDown();
      pickUp(top, { at: placeAll(p).get(top), next: true });
    },
    [pickUp, putDown],
  );
  /** Back into a stack, with this one on top. */
  const gather = useCallback(
    (nodeId?: string) => {
      const ids = [...fannedNow.current.keys()];
      if (!ids.length) return;
      slide({ ids });
      if (nodeId && nodeId !== ids[0]) {
        commit('Put on top', () => putOnTop(projectNow.current, nodeId));
      }
      layDown(nodeId ?? (ids[0] as string));
    },
    [commit, slide, layDown],
  );
  /** One of them let go of. Away from the others it is a print of its own; among them it goes back. */
  const dropFromFan = useCallback(
    (d: Drag) => {
      const p = projectNow.current;
      const [from, lies] = [fannedNow.current.get(d.id), placeAll(p).get(d.id)];
      if (!from || !lies) return;
      const at = { ...lies, x: from.x + d.dx, y: from.y + d.dy };
      const b = unionBounds([...fannedNow.current.values()].map(placementBounds)) as Bounds;
      if (at.x > b.minX && at.x < b.maxX && at.y > b.minY && at.y < b.maxY) {
        slide({ ids: [d.id] });
        return;
      }
      const pile = pileUnder(lyingOn(p), d.id, at);
      const home = pile?.groupId ?? p.nodes.find((n) => n.id === d.id)?.groupId;
      if (!home) return;
      const left = [...fannedNow.current.keys()].filter((id) => id !== d.id);
      slide({ ids: pile?.onCard ? [...left, d.id] : left });
      const out = takeOut(p, d.id, home, at);
      commit('Take out', () => (pile?.onCard ? putIn(out, d.id, home) : out));
      const top = left.find((id) => out.nodes.some((n) => n.id === id && !under(n)));
      if (top && left.length > 1) setFan(top);
      else layDown(top ?? d.id);
    },
    [commit, slide, layDown],
  );

  /** Click something: it comes to the hand. Again: it is put down. */
  const onToggleTurn = useCallback(
    (nodeId: string) => {
      const bundle = bundles.find((b) => b.id === nodeId);
      if (marking.press(bundle?.nodeIds ?? [nodeId])) return;
      if (fannedNow.current.has(nodeId)) gather(nodeId);
      else if (nodeId.startsWith('slip-')) onSlip(nodeId);
      else if (turnedNow.current.has(nodeId)) letGo();
      else pickUp(nodeId);
    },
    [pickUp, letGo, onSlip, gather, bundles, marking.press],
  );

  // ---- Changes to the box ----------------------------------------------------------------------
  const dragNow = useRef<Drag | null>(null);
  const onDragNode = useCallback(
    (nodeId: string, dx: number, dy: number, done: boolean, hand?: Hand) => {
      const d = dragNow.current;
      if (!done) {
        flight.current += 1; // the view holds still, or the photo would slide out of the hand
        const next =
          d && d.id === nodeId
            ? { id: nodeId, dx: d.dx + dx, dy: d.dy + dy }
            : { id: nodeId, dx, dy };
        dragNow.current = next;
        setDrag(next);
        if (!fannedNow.current.has(nodeId)) onOver(next, hand);
        return;
      }
      dragNow.current = null;
      setDrag(null);
      if (d && fannedNow.current.has(d.id)) {
        dropFromFan(d);
        return;
      }
      if (!d || onDrop(d)) return;
      const p = projectNow.current;
      const node = p.nodes.find((n) => n.id === d.id);
      const placed = placeAll(p).get(d.id);
      if (!node || !placed) return;
      const at = { ...placed, x: placed.x + d.dx, y: placed.y + d.dy };
      if (node.kind === 'note') {
        // On nothing that would take its pile, a card is only moved about.
        commit('Move a card', (draft) => {
          const n = draft.nodes.find((x) => x.id === d.id);
          if (!n) return;
          n.transform.x += d.dx;
          n.transform.y += d.dy;
          n.pinned = true;
        });
        return;
      }
      // Dropped on another pile, the print joins that pile and its chapter.
      const pile = pileUnder(lyingOn(p), d.id, at);
      const home = pile?.groupId ?? node.groupId;
      const label =
        home === node.groupId
          ? 'Move a photo'
          : home === LEFT_OUT
            ? 'Leave out'
            : isLeftOut(node)
              ? 'Put back'
              : 'Move to another pile';
      if (pile?.onCard) {
        // Dropped on the pile's card it would lie under it: it slides to a free place instead.
        slide({ id: d.id });
        commit(label, () => putIn(p, d.id, home));
      } else {
        commit(label, () => moveTo(p, d.id, home, at));
      }
    },
    [commit, slide, onOver, onDrop, dropFromFan],
  );

  /** Out of the story, or back into it: the print slides over to its pile. */
  const setAside = useCallback(
    (nodeId: string) => {
      const p = useApp.getState().project;
      const node = p?.nodes.find((n) => n.id === nodeId);
      if (!p || !node) return;
      const back = isLeftOut(node);
      const next = back ? putBack(p, nodeId) : leaveOut(p, nodeId);
      const lay = new Map(p.nodes.map((n) => [n.id, n.transform]));
      const others = next.nodes.some((n) => n.id !== nodeId && lay.get(n.id) !== n.transform);
      slide(others && back ? 'all' : { id: nodeId });
      commit(back ? 'Put back' : 'Leave out', () => next);
      putDownIn(p, next);
    },
    [commit, slide, putDownIn],
  );

  /** A quarter turn, seen face up. */
  const turnPicture = useCallback(
    (nodeId: string) => {
      const p = useApp.getState().project;
      const vp = viewportNow.current;
      if (!p || !vp) return;
      const next = turnPrint(p, nodeId);
      setFaceUp(true);
      commit('Rotate', () => next);
      const placed = placeAll(next).get(nodeId);
      const sort = next.nodes.find((n) => n.id === nodeId)?.groupId === UNSURE;
      if (placed) flyTo((sort ? toSort : inHand)(placed, vp), 700);
    },
    [commit, flyTo],
  );

  const turnTools = useCallback(
    (node: Node): HandTool[] => [
      ...(node.kind === 'note'
        ? []
        : [{ label: 'Turn over', onPress: () => setFaceUp((up) => !up) }]),
      { label: 'Rotate', onPress: () => turnPicture(node.id) },
      ...(othersOf(project, node.id).length
        ? [{ label: 'Others', onPress: () => fanOut(node.id) }]
        : []),
    ],
    [turnPicture, fanOut, project],
  );

  /** Who signed last, for the next note. Only for as long as the box is open: next time it may be somebody else. */
  const [signer, setSigner] = useState<string>();
  const onBackChange = useCallback(
    (nodeId: string, change: BackChange) => {
      // With no words left there is nothing to sign, which says nothing about who is writing.
      if ('author' in change && (change.note || !('note' in change))) setSigner(change.author);
      // As the box is now, not as it was last drawn: the date may have been kept a moment ago.
      const p = useApp.getState().project;
      if (p) commit('Write on the back', () => writeBack(p, nodeId, change), `back:${nodeId}`);
    },
    [commit],
  );

  // A date is kept as soon as it is written; the print goes to its place when it leaves the hand, so
  // nothing moves under someone who is still writing. All of it is one step for Undo.
  const dated = useRef<{ id: string; groupId: string } | null>(null);
  const onWhen = useCallback(
    (nodeId: string, words: string) => {
      const p = useApp.getState().project;
      const node = p?.nodes.find((n) => n.id === nodeId);
      if (!p || !node || node.kind === 'note') return;
      const next = writeWhen(p, node.assetId, words, readingHere());
      if (next === p) return;
      dated.current = { id: nodeId, groupId: node.groupId };
      commit('Write on the back', () => next, `back:${nodeId}`);
    },
    [commit],
  );
  const toPlace = useCallback(() => {
    const { id, groupId } = dated.current ?? {};
    dated.current = null;
    const p = useApp.getState().project;
    // Put in another pile since: what they said last counts.
    if (!id || !p || p.nodes.find((n) => n.id === id)?.groupId !== groupId) return;
    const next = toItsPlace(p, id);
    if (next === p) return;
    const lay = new Map(p.nodes.map((n) => [n.id, n.transform]));
    const others = next.nodes.some((n) => n.id !== id && lay.get(n.id) !== n.transform);
    slide(others ? 'all' : { id });
    commit('Write on the back', () => next, `back:${id}`);
    // Seen whole, the table is seen whole again, with every pile on it.
    const vp = viewportNow.current;
    const at = goal.current ?? cameraNow.current;
    if (vp && at && samePose(at, wholeTable(placeAll(p), vp))) {
      flyTo(wholeTable(placeAll(next), vp), 900);
    }
  }, [commit, flyTo, slide]);
  useEffect(() => {
    if (dated.current && !turned.has(dated.current.id)) toPlace();
  }, [turned, toPlace]);
  useEffect(() => {
    // The back hears this first, and has handed over what is on it.
    window.addEventListener(SAVE_NOW, toPlace);
    return () => window.removeEventListener(SAVE_NOW, toPlace);
  }, [toPlace]);

  /** Enter on the date of a photo that is being sorted: off it goes, and the next one comes. */
  const onDated = useCallback(
    (nodeId: string) => {
      const was = useApp.getState().project;
      toPlace();
      const next = useApp.getState().project;
      if (was && next) goOn(was, nodeId, next);
    },
    [toPlace, goOn],
  );

  const onName = useCallback(
    (cardId: string, words: string | undefined) => {
      setNaming(null);
      putDown();
      const p = projectNow.current;
      const chapterId = p.nodes.find((n) => n.id === cardId)?.chapterId;
      const next = chapterId && words ? renamePart(p, chapterId, words) : p;
      if (next !== p) commit('Name a part', () => next);
    },
    [commit, putDown],
  );

  // ---- Adding photos ----------------------------------------------------------------------------
  /** The new prints fly out of the open box at the bottom of the screen. */
  const onArrived = useCallback(
    (came: Came[]) => {
      const base = useApp.getState().project;
      if (!base) return;
      // "Summer 1994" on a folder says when the photos in it are from.
      const dated = byFolder(came, localDay(new Date()));
      const assets = bundled(
        came.map((c, i) => ({ ...c, asset: dated[i] as Asset })),
        base.assets,
      );
      const before = new Set(base.nodes.map((n) => n.id));
      const built = arrangeStory({ ...base, assets: [...base.assets, ...assets] });
      const vp = viewportNow.current;
      const cam = cameraNow.current;
      const from =
        cam && vp ? screenToWorld(vp.width / 2, vp.height - 90, cam, vp, cam.zoom) : { x: 0, y: 0 };
      const placed = placeAll(built);
      const [one, ...more] = [
        ...turnedNow.current,
        ...(namingNow.current ? [namingNow.current] : []),
      ];
      const [lay, lies] = [placementsNow.current.get(one ?? ''), placed.get(one ?? '')];
      const at = goal.current ?? cam;
      if (lay && lies && !more.length && at && vp) {
        // They are writing on one: it stays before them, and the rest are there when it is put down.
        commit('Add photos', () => built);
        flight.current += 1;
        goal.current = { ...at, x: at.x + lies.x - lay.x, y: at.y + lies.y - lay.y };
        setCamera(goal.current);
        beforeTurn.current = { pose: wholeTable(placed, vp), view: 'all' };
        return;
      }
      forget();
      emptyHand();
      const fresh = built.nodes.filter((n) => !before.has(n.id));
      // A handful flies out; with a whole life in the box, some of every pile do and the rest lie there.
      const flying = fresh.filter((_, i) => i % Math.ceil(fresh.length / FLYING) === 0);
      const step = Math.min(14, 1500 / Math.max(flying.length, 1));
      setArrivals(
        new Map(
          flying.map((n, i) => [n.id, { x: from.x, y: from.y, delayMs: Math.round(i * step) }]),
        ),
      );
      if (before.size) slide('all');
      commit('Add photos', () => built);
      setTimeout(() => {
        const now = viewportNow.current;
        if (now) flyTo(wholeTable(placed, now), 1400);
      }, 250);
      setTimeout(() => setArrivals(new Map()), 3200);
    },
    [commit, flyTo, slide, forget, emptyHand],
  );
  /**
   * Only sounds were let go of. On a photo the first is a message on its back, and the photo comes to the
   * hand to show it. On the table it is a song of their own.
   */
  const onSounds = useCallback(
    async (from: (File | number)[], at?: { x: number; y: number }) => {
      const on = at && printAt(at.x, at.y);
      const [first] = from;
      if (!on || first === undefined) return addSongs(from);
      if (!(await messages.lay(on, first))) return;
      showBack(on);
      if (from.length > 1) useApp.getState().setProblem('A photo holds one message.');
    },
    [messages.lay, showBack],
  );
  const closeSheet = useCallback(() => setReading(null), []);
  const over = watching ? 'story' : lidOpen ? 'lid' : reading ? 'sheet' : null;
  const adding = useAdding(media, over, closeSheet, onArrived, onSounds);
  const { busy, addFiles } = adding;
  useKeeping(project, busy, watching !== null);

  /**
   * A very full box has more in it than its keepsake shows. Whoever misses a photo looks for it here and picks
   * it up: then it says so, and can be shown. Until all of them are in, nobody knows which ones those are.
   */
  const inTheHand = turned.size > 0;
  const outside = useMemo(
    () => (inTheHand && !busy ? notShown(project) : new Set<string>()),
    [project, inTheHand, busy],
  );
  const handSays = useCallback(
    (node: Node) => (outside.has(node.id) ? 'This one isn’t in the story yet.' : undefined),
    [outside],
  );

  /**
   * Under the print itself; for one to be sorted they lie above the row of parts instead. They are gone
   * while someone talks: "Done" is all there is to press. A photo that is to go to another part has that row, too.
   */
  const { askWhere } = sorting;
  const toMove = sorting.sorting === 'move';
  const [heldId] = turned;
  /**
   * To the only part there is, there is nowhere to go. Settled as it comes to the hand: photos that come in
   * meanwhile may bring another part, and the buttons don't slide along under whoever is writing on its back.
   */
  const movable = useMemo(() => {
    const { nodes, chapters } = projectNow.current;
    const here = nodes.find((n) => n.id === heldId)?.groupId;
    return chapters.some((c) => c.groupId !== here);
  }, [heldId]);
  const handTools = useCallback(
    (node: Node): HandTool[] =>
      looking.on || talking || scenes.open || toMove || node.groupId === UNSURE
        ? []
        : [
            ...turnTools(node),
            ...scenes.tools(node),
            ...(isLeftOut(node) || node.kind === 'note'
              ? []
              : [
                  {
                    id: 'show',
                    ...(outside.has(node.id)
                      ? { label: 'Show it' }
                      : { label: 'Show longer', on: node.picked === true }),
                    onPress: () =>
                      commit('Show longer', () => showLonger(projectNow.current, node.id)),
                  },
                  ...(movable ? [{ label: 'Move', onPress: () => askWhere(node.id) }] : []),
                ]),
            { label: isLeftOut(node) ? 'Put back' : 'Leave out', onPress: () => setAside(node.id) },
            ...(isLeftOut(node) || node.kind === 'note'
              ? []
              : [{ label: 'Mark several', onPress: () => marking.begin(node.id) }]),
          ],
    [
      looking.on,
      marking.begin,
      turnTools,
      setAside,
      commit,
      askWhere,
      toMove,
      talking,
      scenes.open,
      scenes.tools,
      outside,
      movable,
    ],
  );

  useStandIns(project, addFiles, busy);

  // ---- The keepsake's choices: the name made of photos, and the theme -----------------------------
  // Both change only what Watch shows; the table stays as it is (Decided #19).
  const spelling = project.reveal.kind === 'name';
  const toggleSpell = useCallback(() => {
    const on = projectNow.current.reveal.kind !== 'name';
    commit(on ? 'Spell the name' : 'No name', (draft) => {
      draft.reveal = { ...draft.reveal, kind: on ? 'name' : 'none', at: 'opening' };
    });
  }, [commit]);
  const chooseLook = useCallback(
    (id: string) => {
      const next = themeFor(id);
      commit('Choose a theme', (draft) => {
        draft.theme = { ...draft.theme, themeId: next.id, themeVersion: next.version };
      });
    },
    [commit],
  );

  const toggleSmall = useCallback(() => {
    commit('Small sounds', (draft) => {
      const { smallSounds, ...theme } = draft.theme;
      draft.theme = smallSounds === false ? theme : { ...theme, smallSounds: false };
    });
  }, [commit]);

  const chooseLength = useCallback(
    (minutes: number) => {
      if (projectNow.current.camera.minutes === minutes) return;
      commit('Choose how long', () => setLength(projectNow.current, minutes));
    },
    [commit],
  );
  const lastsNow = useCallback(() => lasts(project), [project]);

  // ---- The lid ----------------------------------------------------------------------------------
  const closeLid = useCallback(() => setLidOpen(null), []);
  /** The page the lid is opened from is gone when it closes. Then the cursor is on what opened both. */
  const boxName = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!lidOpen) return;
    return () =>
      queueMicrotask(() => {
        if (document.activeElement === document.body) boxName.current?.focus();
      });
  }, [lidOpen]);
  const openLid = (at: LidPlace) => {
    letGo();
    setLidOpen(at);
  };
  const writeLid = useCallback(
    async (lid: LidWords) => {
      setLidOpen(null);
      const p = useApp.getState().project;
      if (!p || sameLid(p, lid)) return;
      let next = changeLid(readAgain(p, lid.birthday, readingHere()), lid);
      // The look made for the old day gives way to the one made for the new; one chosen by hand stays.
      if (p.theme.themeId === lookFor(p.meta.occasion).id) {
        const look = lookFor(lid.occasion);
        next = { ...next, theme: { ...next.theme, themeId: look.id, themeVersion: look.version } };
      }
      const sorted = next.groups !== p.groups && next.nodes.length > 0;
      if (sorted) slide('all');
      commit('Write on the lid', () => next);
      const vp = viewportNow.current;
      if (sorted && vp) flyTo(wholeTable(placeAll(next), vp), 1500);
    },
    [commit, flyTo, slide],
  );

  // ---- Watch ------------------------------------------------------------------------------------
  const watchingNow = useRef(false);
  const saving = useSaving((s) => s.now !== null && s.now.step !== 'saved');
  const share = useCallback(async (as: SavedAs, plays?: Plays) => {
    // A note still being written goes along, and so does what is being said.
    await endMessage();
    window.dispatchEvent(new Event(SAVE_NOW));
    const now = useApp.getState().project;
    if (now) saveKeepsake(now, as, { plays });
  }, []);
  /** Asked when they are about to share it, not each time something on the table changes. */
  const inIt = useCallback(() => {
    const { size } = notShown(project);
    if (!size) return null;
    const all = storyOnly(project).nodes.filter((n) => n.kind !== 'note');
    const movies = all.some((n) => n.kind === 'video');
    return { shown: all.length - size, all: all.length, movies };
  }, [project]);
  const watch = useCallback(
    async (keep = false) => {
      // What is being said goes along.
      await messages.end();
      emptyHand();
      forget();
      marking.end();
      watchingNow.current = true;
      setWatching(keep ? 'keep' : 'once');
      void fillScreen(keep).then(() => {
        // Closed again before the screen was given: hand it straight back.
        if (!watchingNow.current) giveScreenBack();
      });
    },
    [messages.end, emptyHand, forget, marking.end],
  );
  const endWatch = useCallback(() => {
    watchingNow.current = false;
    giveScreenBack();
    setWatching(null);
  }, []);
  const watchBroke = useCallback(
    (err: unknown) => {
      fault('watch', err);
      endWatch();
      useApp.getState().setProblem('The story couldn’t be shown. Nothing is lost. Try again?');
    },
    [endWatch],
  );

  // ---- Keys -------------------------------------------------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (watching || lidOpen || reading) return;
      const typing = (e.target as HTMLElement).closest('input, textarea');
      if (typing) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if (!e.altKey && ZOOM_KEYS[e.key]) {
        e.preventDefault();
        zoomBy(ZOOM_KEYS[e.key] as number);
      } else if (messages.key(e) || scenes.key(e)) {
        e.preventDefault();
      } else if (onSortingKey(e)) {
        e.preventDefault();
      } else if (e.key === 'Escape') {
        if (marks) marking.end();
        else if (fannedNow.current.size) gather();
        else putDown();
      } else if (e.key === 'Delete' && turnedNow.current.size) {
        // Never deleted: it goes to the pile of photos left out.
        const id = [...turnedNow.current][0] as string;
        if (!isLeftOut(projectNow.current.nodes.find((n) => n.id === id))) setAside(id);
      } else if (e.key === 'Home' && viewport) {
        flyTo(overview(viewport));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    marks,
    marking.end,
    messages.key,
    scenes.key,
    watching,
    lidOpen,
    reading,
    undo,
    redo,
    viewport,
    flyTo,
    overview,
    putDown,
    gather,
    setAside,
    onSortingKey,
    zoomBy,
  ]);

  const chapters = useMemo(
    () => [...project.chapters].sort((a, b) => a.order - b.order),
    [project.chapters],
  );
  // While a print is in the hand the piles are as they were before it was picked up.
  const lying = useRef(placements);
  if (!drag) lying.current = placements;
  const piled = lying.current;
  /** The views the pills go to: the whole table, each chapter's pile, and what waits to be sorted. */
  const views = useMemo((): View[] => {
    if (!viewport) return [];
    const piles = new Map<string, Placement[]>();
    for (const n of project.nodes) {
      const p = piled.get(n.id);
      if (!p) continue;
      const pile = piles.get(n.groupId);
      if (pile) pile.push(p);
      else piles.set(n.groupId, [p]);
    }
    return [
      { id: 'all', name: 'Whole table', pose: wholeTable(piled, viewport) },
      ...chapters.map((c) => ({
        id: c.id,
        name: c.title,
        pose: inView(piles.get(c.groupId) ?? [], viewport),
        groupId: c.groupId,
        part: true,
      })),
      ...(piles.has(UNSURE)
        ? [
            {
              id: UNSURE,
              name: 'Not sure when',
              pose: inView(piles.get(UNSURE) ?? [], viewport, { slips: slipRoom(bundles) }),
              groupId: UNSURE,
            },
          ]
        : []),
    ];
  }, [viewport, project.nodes, piled, chapters, bundles]);
  // Where the camera is, or is on its way to.
  const at = goal.current ?? camera;
  const here = (at && views.find((v) => v.pose && samePose(at, v.pose))?.id) ?? undefined;
  hereNow.current = here;
  viewsNow.current = views;

  const inHandToSort =
    sorting.sorting === 'one' ? project.nodes.find((n) => turned.has(n.id)) : undefined;
  /** The part marked along the bottom: where they are, or where the photo is that they want to move. */
  const marked = toMove
    ? views.find((v) => v.groupId === project.nodes.find((n) => turned.has(n.id))?.groupId)?.id
    : here;
  /** What is over all the others: a stack fanned out, and what comes along under a print. */
  const above = useMemo(
    () =>
      fanned.size ? new Set(fanned.keys()) : drag ? withOthers(project, [drag.id]) : undefined,
    [fanned, drag, project],
  );
  // It puts every photo of the box in its order, and the table is drawn anew with every few photos that arrive.
  const opening = useMemo(() => openingOf(project), [project]);
  const empty = project.nodes.length === 0;
  const storyReady = project.camera.stops.length > 1;

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: dropping photos anywhere is a shortcut; Add Photos does the same from the keyboard.
    <div
      className={`screen table-screen table-screen--${light}`}
      onDragOver={(e) => {
        e.preventDefault();
        adding.setDropping(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) adding.setDropping(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        adding.setDropping(false);
        const { clientX: x, clientY: y } = e;
        void filesFromDrop(e.dataTransfer.items).then((files) => adding.drop(files, { x, y }));
      }}
    >
      {camera && watching ? null : camera ? (
        <Table
          project={project}
          placements={placements}
          camera={camera}
          mode="edit"
          light={light}
          srcFor={media.srcFor}
          cellFor={media.cellFor}
          mediaVersion={mediaVersion}
          movieFor={media.movieFor}
          onMovieFail={media.movieFailed}
          moviePartSec={look.motion.moviePart}
          scene={scenes.scene}
          turned={turned}
          faceUp={faceUp}
          handTools={handTools}
          handSays={handSays}
          glide={glide === 'all' && !drag}
          glideIds={glide && glide !== 'all' && !drag ? glide : undefined}
          slips={sorting.slips}
          held={sorting.held}
          carried={sorting.carried && withOthers(project, sorting.carried)}
          above={above}
          dimmed={fanned.size > 0}
          onBeside={gather}
          takerId={sorting.takerId}
          marked={marks ?? undefined}
          draggingId={drag?.id ?? null}
          arrivals={arrivals}
          onCameraChange={onCameraChange}
          zoomer={zoomer}
          onDragNode={onDragNode}
          onToggleTurn={onToggleTurn}
          onBackChange={onBackChange}
          signer={signer}
          message={messages.on}
          onWhen={onWhen}
          onDated={sorting.sorting === 'one' ? onDated : undefined}
          namingId={naming}
          onName={onName}
          onViewport={setViewport}
        />
      ) : (
        <Measure onSize={setViewport} />
      )}
      {scenes.strip}

      <TopBar
        onBoxes={() => void closeBox()}
        onChoosePhotos={() => (keptOnPC ? adding.chooseOnPC(false) : photosInput.current?.click())}
        onChooseFolder={() => (keptOnPC ? adding.chooseOnPC(true) : folderInput.current?.click())}
        onWatch={watch}
        canWatch={storyReady && !busy}
        whyNot={
          empty || busy || storyReady
            ? undefined
            : project.nodes.some((n) => n.groupId === UNSURE)
              ? 'Write a date on a photo first.'
              : 'Put a photo back first.'
        }
        onSave={keptOnPC ? share : undefined}
        saving={saving}
        inIt={inIt}
        spell={
          spelling || (canSpell(project) && !activitiesIn(project).length)
            ? {
                word: revealWord(project),
                name: revealWord(project) === nameOf(project),
                on: spelling,
                toggle: toggleSpell,
              }
            : undefined
        }
        onWords={empty || busy ? undefined : () => openLid('words')}
        onOpening={empty || busy || !opening ? undefined : () => openLid('opening')}
        length={
          empty
            ? undefined
            : {
                chosen: project.camera.minutes ?? USUAL_LENGTH,
                lasts: lastsNow,
                choose: chooseLength,
              }
        }
        onLook={
          empty || busy || !storyReady
            ? undefined
            : () => {
                marking.end();
                forget();
                looking.begin();
              }
        }
        songs={hasSongs(project)}
        small={
          !empty && hasSmallSounds(project)
            ? { on: project.theme.smallSounds !== false, toggle: toggleSmall }
            : undefined
        }
        onRead={setReading}
      />
      <button
        type="button"
        className="box-name"
        ref={boxName}
        title="Reason, theme and activities"
        disabled={busy}
        onClick={() => {
          letGo();
          setReading('levels');
        }}
      >
        <span className="box-name-title">{project.meta.title}</span> <Trail project={project} />{' '}
        <span className="box-name-change">Change</span>
      </button>

      {empty && !busy ? (
        <div className="empty">
          <p className="empty-line">Tip your photos onto the table.</p>
          <p className="empty-hint">Drop a folder here, or press Add Photos.</p>
          <button type="button" className="empty-help" onClick={() => setReading('photos')}>
            Getting your photos
          </button>
        </div>
      ) : null}

      {chapters.length > 0 && !empty ? (
        // With a photo in the hand they step back: there is only the photo, and what to do with it.
        // One that waits to be sorted needs them.
        <Pills
          views={views}
          here={marked}
          away={
            talking || (!sorting.sorting && (turned.size > 0 || naming !== null || fanned.size > 0))
          }
          sorting={sorting.sorting}
          tools={
            talking
              ? []
              : [
                  ...(inHandToSort ? turnTools(inHandToSort) : []),
                  ...sorting.tools,
                  ...(inHandToSort
                    ? [{ label: 'Mark several', onPress: () => marking.begin(inHandToSort.id) }]
                    : []),
                ]
          }
          taker={sorting.taker}
          onPress={(view, byMouse) => {
            // While several are marked, a name is only a place to go to.
            if (!marks) sorting.onPill(view, byMouse);
            else if (view.pose) flyTo(view.pose);
          }}
        />
      ) : null}

      {empty || watching ? null : (
        <Zoom
          onZoom={zoomBy}
          away={talking || turned.size > 0 || naming !== null || fanned.size > 0}
        />
      )}

      {marks && !turned.size ? (
        <div className="print-tools print-tools--low">
          <p className="print-says">What else can go?</p>
          <button
            type="button"
            className="print-tool"
            disabled={!marks.size}
            onClick={once(marking.leaveOut)}
          >
            {marks.size ? `Leave out ${marks.size}` : 'Leave out'}
          </button>
          <button type="button" className="print-tool" onClick={once(marking.end)}>
            Not now
          </button>
        </div>
      ) : null}

      {looking.on ? (
        // Always in the same place, whatever the photo's shape: the hand stays where it is.
        <div className="print-tools print-tools--low">
          <p className="print-says">
            {looking.only ? 'There is no other one from then.' : 'Show this one?'}
          </p>
          <button type="button" className="print-tool" onClick={once(looking.keep)}>
            Keep
          </button>
          <button type="button" className="print-tool" onClick={once(looking.another)}>
            Another
          </button>
          <button type="button" className="print-tool" onClick={once(putDown)}>
            Done
          </button>
        </div>
      ) : null}

      {fanned.size ? <p className="which-one">Press the one you like best.</p> : null}

      <Incoming adding={adding} />

      {adding.dropping ? <div className="drop-glow">{adding.dropping}</div> : null}

      <input
        ref={photosInput}
        type="file"
        accept="image/*,video/mp4,video/quicktime,.mp4,.m4v,.mov"
        multiple
        hidden
        onChange={(e) => {
          void addFiles([...(e.target.files ?? [])]);
          e.target.value = '';
        }}
      />
      <input
        ref={folderInput}
        type="file"
        multiple
        hidden
        {...{ webkitdirectory: '' }}
        onChange={(e) => {
          void addFiles([...(e.target.files ?? [])]);
          e.target.value = '';
        }}
      />

      {watching ? (
        <Unbroken onBreak={watchBroke}>
          <Watch
            project={project}
            media={media}
            light={light}
            keep={watching === 'keep'}
            onClose={endWatch}
          />
        </Unbroken>
      ) : null}

      {reading === 'photos' ? <GettingPhotos onClose={closeSheet} /> : null}
      {reading === 'about' ? <About onClose={closeSheet} /> : null}
      {reading === 'levels' ? (
        <Levels
          project={project}
          onReason={(occasion) => void writeLid({ ...lidOf(project), occasion })}
          onTheme={chooseLook}
          onLid={() => {
            closeSheet();
            openLid('name');
          }}
          onClose={closeSheet}
        />
      ) : null}
      {reading === 'songs' ? <Songs project={project} media={media} onClose={closeSheet} /> : null}

      {lidOpen ? (
        <Lid
          color={lidToWriteOn(project.projectId)}
          written={lidOf(project)}
          lined={favoritesOf(project) !== undefined}
          opening={opening}
          at={lidOpen}
          done="Done"
          onDone={writeLid}
          onCancel={closeLid}
          onThrowAway={throwAwayBox}
        />
      ) : null}
    </div>
  );
}

/** How much nearer a key goes. With Ctrl held down they do the same, as people know it from the internet. */
const ZOOM_KEYS: Readonly<Record<string, number>> = {
  '+': 1.6,
  '=': 1.6,
  '-': 1 / 1.6,
  _: 1 / 1.6,
};

function sameLid(p: Project, lid: LidWords): boolean {
  const { subjects, occasion, birthday, since, until } = p.meta;
  return (
    subjects.join('\n') === lid.subjects.join('\n') &&
    occasion === lid.occasion &&
    birthday === lid.birthday &&
    since === lid.since &&
    until === lid.until &&
    p.reveal.word === lid.words &&
    (lid.opening === undefined || (p.meta.opening ?? '') === lid.opening)
  );
}

function lidOf(p: Project): LidWords {
  return { ...p.meta, ...(p.reveal.word ? { words: p.reveal.word } : {}) };
}

function samePlacement(a: Placement, b: Placement): boolean {
  return (
    a.x === b.x &&
    a.y === b.y &&
    a.scale === b.scale &&
    a.rotationDeg === b.rotationDeg &&
    a.base.width === b.base.width &&
    a.base.height === b.base.height
  );
}

function Measure({ onSize }: { onSize: (s: Size) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) onSize({ width: el.clientWidth, height: el.clientHeight });
  }, [onSize]);
  return <div ref={ref} style={{ position: 'absolute', inset: 0 }} />;
}
