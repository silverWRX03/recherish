import {
  type Aged,
  type Bounds,
  fromPicture,
  type Hands,
  handsOf,
  type Lens,
  lensFor,
  type Moved,
  type MovieState,
  moviePart,
  type NodeState,
  type Placement,
  PRINT_LONG_EDGE,
  placementBounds,
  type Size,
  toPicture,
} from '@recherish/engine';
import type { Node, Pose, Project } from '@recherish/schema';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Confetti } from './Confetti.tsx';
import { CandleLight, candleAt, type Day, WindowLight } from './DayLight.tsx';
import { knownDate } from './days.ts';
import { lettersBuilt } from './farAway.ts';
import { grainTexture } from './grain.ts';
import { type PressedFlower, PressedFlowers } from './PressedFlowers.tsx';
import type { Arrival, BackChange, Cell, MovieFile, OnMovieElement, PrintMovie } from './Print.tsx';
import { Prints, SMALL_FROM } from './Prints.tsx';
import { type Slip, SlipOfPaper } from './Slip.tsx';
import { type Drawing, LEAST_LEAN, steppedDrawing } from './stepped.ts';
import { type Light, useSurface, woodDetail, woodLevels } from './surface.ts';
import { Things } from './Things.tsx';
import { DETAIL_TILE } from './wood.ts';
import {
  type AlbumPage,
  type Corners,
  type Lettering,
  WORLDS,
  type World,
  type WorldSpec,
} from './worlds.ts';
import './table.css';

export type TableMode = 'edit' | 'watch';

/** Something a person can do with the print in their hand. */
export interface HandTool {
  label: string;
  onPress: () => void;
  /** For one that stays pressed until it is pressed again: whether it is now. */
  on?: boolean;
  /** For one that reads differently once it is pressed, and is still the same button. */
  id?: string;
}

/** A double-click is one press: the second would take back what the first has done, or do it again. */
export const once = (press: () => void) => (e: React.MouseEvent) => {
  if (e.detail !== 2) press();
};

/** Where the hand is while it drags something: in the window, and on the table under it. */
export interface Hand {
  x: number;
  y: number;
  table: { x: number; y: number };
}

/** Glides `by` so many times nearer, but never further off than `least`. */
export type Zoomer = (by: number, least?: number) => void;

export interface TableProps {
  project: Project;
  placements: ReadonlyMap<string, Placement>;
  camera: Pose;
  mode: TableMode;
  light: Light;
  /** The world the prints lie in: the family table (the default), a page, or a theme's own tuning. */
  world?: World | WorldSpec;
  /** Little paper pockets holding each photo to the surface. */
  corners?: Corners;
  /** Words lettered on the surface, under the prints: the name, the years, chapter titles. */
  words?: readonly Lettering[];
  /** Album pages among the prints, with some of them on each. */
  pages?: readonly AlbumPage[];
  /** Watch: the picture is framed for this stage and scaled to fit the window. */
  stage?: Size;
  /**
   * Watch: the zoom of the camera a print is built for while the story is with it, or on its way there. Built once for
   * all that time it needn't be drawn anew next to a movie.
   */
  builtFor?: (nodeId: string) => number | undefined;
  /** Pressed flowers lying on the page. */
  flowers?: readonly PressedFlower[] | undefined;
  /** Watch, in a look with the light of a day: how much of it has gone. */
  day?: Day | undefined;
  /** Watch: per-print lift and turn from seekTo. */
  frameNodes?: Readonly<Record<string, NodeState>>;
  /** Watch: the light of the ending, 0..1 (the open horizon, or evening in soft light). */
  horizon?: number;
  /**
   * Returns the best photo URL already loaded for a wanted size; asks for the rest. `nodeId` is the print
   * that asks: two scenes of one movie each have a still of their own.
   */
  srcFor: (assetId: string, longEdgePx: number, nodeId?: string) => string | undefined;
  /** Where a photo is on a contact sheet, for when there are thousands: see `Cell`. */
  cellFor?: ((assetId: string, nodeId?: string) => Cell | null | undefined) | undefined;
  /** Bumps when new photo URLs become available. */
  mediaVersion: number;
  /**
   * A home movie's file: undefined while it is on its way, or null when it can't be had (its print
   * then keeps showing its still).
   */
  movieFor?: (assetId: string, nodeId?: string) => MovieFile | null | undefined;
  /** The window couldn't play the file it was given for a movie. */
  onMovieFail?: ((assetId: string, nodeId?: string) => void) | undefined;
  /** Watch: each movie shown at this moment, from seekTo. */
  frameMovies?: Readonly<Record<string, MovieState>>;
  /** Watch: the clock is running, so a movie whose part is on plays. */
  running?: boolean;
  /** Watch: hands out each movie's element while it is shown, so the clock can wait for it. */
  onMovieElement?: OnMovieElement;
  /** On the table: how long a picked-up movie plays before starting its part again (the look's). */
  moviePartSec?: number;
  /** On the table: the home movie in the hand whose scene is being chosen, and what its print shows. */
  scene?: ({ nodeId: string } & Pick<PrintMovie, 'still' | 'once' | 'onElement'>) | undefined;
  /** Prints picked up by hand: turned over to their back, or face up, where a movie plays. */
  turned?: ReadonlySet<string>;
  /** The picked-up print shows its picture, not its back. */
  faceUp?: boolean;
  /** What can be done with a picked-up print: a few plain words under it. */
  handTools?: (node: Node) => readonly HandTool[];
  /** What there is to know about it first: one quiet line over those words. */
  handSays?: (node: Node) => string | undefined;
  draggingId?: string | null;
  arrivals?: ReadonlyMap<string, Arrival>;
  /** Prints glide to new places instead of jumping (when the whole table is rearranged). */
  glide?: boolean;
  /** Prints sliding over to another pile, above the others. */
  glideIds?: ReadonlySet<string> | undefined;
  /** Slips of paper on prints that came together. Dragged and pressed as prints are, by their own id. */
  slips?: readonly Slip[];
  /** Prints lifted a little: they would all come along. */
  held?: ReadonlySet<string> | undefined;
  /** Prints following the hand, a little behind it. */
  carried?: ReadonlySet<string> | undefined;
  /** Prints lying above all the others, such as a stack fanned out. Each of them is its own. */
  above?: ReadonlySet<string> | undefined;
  /** Only those above are to be chosen from: the light goes down over the rest of the table. */
  dimmed?: boolean;
  /** The card of the pile that would take what is in the hand. */
  takerId?: string | undefined;
  /** Prints that are marked, to go together. */
  marked?: ReadonlySet<string> | undefined;
  onCameraChange?: (pose: Pose) => void;
  /** Filled in with a way to zoom around the middle of the window, for a button or a key: `by` 2 is twice as near. */
  zoomer?: React.RefObject<Zoomer | null>;
  /** A press on the table itself, beside everything. */
  onBeside?: () => void;
  /** World-space movement of a print being dragged. `done` on release. */
  onDragNode?: (nodeId: string, dx: number, dy: number, done: boolean, hand?: Hand) => void;
  onToggleTurn?: (nodeId: string) => void;
  onBackChange?: (nodeId: string, change: BackChange) => void;
  /** Whose handwriting is whose. A keepsake says it, for not everybody's notes are in it. */
  hands?: Hands | undefined;
  /** Which photos look their age. A keepsake says it: it doesn't tell when each was taken. */
  aged?: ReadonlyMap<string, Aged> | undefined;
  /** Who wrote last: a new note begins with that name under it. */
  signer?: string | undefined;
  /** What lies under the words on the back in the hand: a message, and leaving one. */
  message?: (node: Node) => React.ReactNode;
  /** "When was this?", answered on the back of a photo. */
  onWhen?: (nodeId: string, words: string) => void;
  /** While photos are sorted: Enter on the date is the end of this one. */
  onDated?: ((nodeId: string) => void) | undefined;
  /** The part's card whose name is being written, and what was written. */
  namingId?: string | null;
  onName?: (nodeId: string, words: string | undefined) => void;
  onViewport?: (size: Size) => void;
}

/** The same names in the same hands stay the same ones, or every note would be drawn again with each print that moves. */
function useHands(project: Project, told: Hands | undefined): Hands {
  const last = useRef<Hands>(new Map());
  return useMemo(() => {
    const now = told ?? handsOf(project.nodes);
    const was = last.current;
    const same = now.size === was.size && [...now].every(([name, n]) => was.get(name) === n);
    if (!same) last.current = now;
    return last.current;
  }, [project.nodes, told]);
}

/** Screen pixels per world unit, after fitting the stage into the window. */
export function effectiveZoom(camera: Pose, viewport: Size, stage?: Size): number {
  const fit = stage ? Math.min(viewport.width / stage.width, viewport.height / stage.height) : 1;
  return camera.zoom * fit;
}

/** Height of the picture the lens is made for: the fitted stage in Watch, the window otherwise. */
function pictureHeight(viewport: Size, stage?: Size): number {
  if (!stage) return viewport.height;
  return stage.height * Math.min(viewport.width / stage.width, viewport.height / stage.height);
}

export function lensOf(zoom: number, viewport: Size, stage?: Size, maxTiltDeg?: number): Lens {
  return lensFor(zoom, pictureHeight(viewport, stage), maxTiltDeg);
}

/** The point of the table under a point of the window. */
export function screenToWorld(
  sx: number,
  sy: number,
  camera: Pose,
  viewport: Size,
  zoom: number,
  stage?: Size,
): { x: number; y: number } {
  const lens = lensOf(zoom, viewport, stage);
  return fromPicture(camera, zoom, lens, sx - viewport.width / 2, sy - viewport.height / 2);
}

/** The middle of a print's lower edge, on the table. */
function lowerEdge(p: Placement): { x: number; y: number } {
  const r = (p.rotationDeg * Math.PI) / 180;
  const half = (p.base.height * p.scale) / 2;
  return { x: p.x - Math.sin(r) * half, y: p.y + Math.cos(r) * half };
}

/** How many of the prints under another are seen: their corners show, and those of any more would not. */
const SEEN_UNDER = 2;

const MARGIN = 0.35;
const DRAG_THRESHOLD = 5;
/** Further off a photo is a dot, and nearer only its grain. */
const FURTHEST = 0.02;
const NEAREST = 12;
const within = (zoom: number, least = FURTHEST) => Math.min(Math.max(zoom, least), NEAREST);
/** From this zoom on, the sizes in `table.css` that go by `--zoom` no longer change. */
const NOTHING_GOES_BY_IT = 0.65;
const NO_MOVIES: ReadonlyMap<string, PrintMovie> = new Map();
/** From this many prints in view they are drawn together (fewer on a screen with small pixels). */
const TOGETHER = 100;

/** How far apart two fingers are, and the middle between them in the window. */
function between(fingers: ReadonlyMap<number, { x: number; y: number }>, el: Element) {
  const [a, b] = [...fingers.values()] as [{ x: number; y: number }, { x: number; y: number }];
  const rect = el.getBoundingClientRect();
  return {
    apart: Math.max(Math.hypot(a.x - b.x, a.y - b.y), 1),
    sx: (a.x + b.x) / 2 - rect.left,
    sy: (a.y + b.y) / 2 - rect.top,
  };
}

/** How many of the prints are at least partly in a piece of the table. */
function countIn(all: ReadonlyMap<string, Bounds>, q: Bounds): number {
  let n = 0;
  for (const b of all.values())
    if (b.maxX >= q.minX && b.minX <= q.maxX && b.maxY >= q.minY && b.minY <= q.maxY) n++;
  return n;
}

export function Table(props: TableProps) {
  const { project, placements, camera, mode, light, stage, frameNodes } = props;
  const viewportRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState<Size>({ width: 1280, height: 800 });
  const onViewport = props.onViewport;

  useLayoutEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const measure = () => {
      const size = { width: el.clientWidth, height: el.clientHeight };
      setViewport(size);
      onViewport?.(size);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [onViewport]);

  const zoom = effectiveZoom(camera, viewport, stage);
  const dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  const world = typeof props.world === 'object' ? props.world : WORLDS[props.world ?? 'table'];
  const worldName = world.surface === 'paper' ? 'page' : 'table';
  const wood = useSurface(world.surface);

  // Only prints near the view are drawn (virtualized DOM).
  const bounds = useMemo(() => {
    const m = new Map<string, ReturnType<typeof placementBounds>>();
    for (const [id, p] of placements) m.set(id, placementBounds(p));
    return m;
  }, [placements]);

  const lens = lensOf(zoom, viewport, stage, world.maxTiltDeg);
  const tilt = lens.tiltDeg;
  // What the window sees of the table: its corners, traced back through the lens.
  const hwv = viewport.width / 2;
  const hhv = viewport.height / 2;
  const seen = [
    [-hwv, -hhv],
    [hwv, -hhv],
    [-hwv, hhv],
    [hwv, hhv],
  ].map(([sx, sy]) => fromPicture(camera, zoom, lens, sx as number, sy as number));
  const seenMinX = Math.min(...seen.map((q) => q.x));
  const seenMaxX = Math.max(...seen.map((q) => q.x));
  const seenMinY = Math.min(...seen.map((q) => q.y));
  const seenMaxY = Math.max(...seen.map((q) => q.y));
  const padX = (seenMaxX - seenMinX) * (MARGIN / 2);
  const padY = (seenMaxY - seenMinY) * (MARGIN / 2);
  const view = {
    minX: seenMinX - padX,
    maxX: seenMaxX + padX,
    minY: seenMinY - padY,
    maxY: seenMaxY + padY,
  };

  /**
   * The table is moving (panned, coasting, gliding to a zoom, flying to a pile). While it is, the wood
   * is stretched from its last drawing instead of drawn afresh each frame (see "Drawing").
   */
  const [moving, setMoving] = useState(false);
  const woodDrawing = useRef<Drawing | null>(null);
  /** There were more than a thousand prints in the last drawing: a new one takes seconds, so it waits for a rest. */
  const many = useRef(false);
  const editing = mode === 'edit';
  // The wood covers what the window sees of the plane (the far side reaches further).
  const reachOf = (at: number): number => {
    const { tiltDeg, distance } = lensOf(at, viewport, stage, world.maxTiltDeg);
    const lean = (tiltDeg * Math.PI) / 180;
    const corners = [
      [-hwv, -hhv],
      [hwv, -hhv],
      [-hwv, hhv],
      [hwv, hhv],
    ] as const;
    return Math.max(
      ...corners.map(([sx, sy]) => {
        const v = (sy * distance) / (distance * Math.cos(lean) + sy * Math.sin(lean));
        const f = distance / (distance - v * Math.sin(lean));
        return Math.hypot(sx / f, v);
      }),
    );
  };
  // Drawing the leaning wood afresh is the costliest thing on screen without a graphics card. While
  // the table is moving, the last drawing is slid and stretched instead, and drawn afresh
  // only when it no longer covers the window or has stretched too far; once the table is still,
  // it is drawn exactly again. In Watch it goes in steps (see `steppedDrawing`).
  const reach = reachOf(zoom);
  const exact: Drawing = { zoom, x: camera.x, y: camera.y, side: Math.ceil(reach * 2.1) };
  let drawn = editing ? exact : steppedDrawing(camera, zoom, reachOf);
  if (editing && (moving || many.current)) {
    const b = woodDrawing.current;
    const s = b ? zoom / b.zoom : 0;
    const need = reach * 1.05;
    // At rest it is as sharp as can be, unless it lies as large as it was drawn.
    const fits = moving ? s > 0.75 && s < (many.current ? 5 : 1.5) : Math.abs(s - 1) < 1e-4;
    drawn =
      b &&
      fits &&
      Math.abs((b.x - camera.x) * zoom) + need <= (b.side / 2) * s &&
      Math.abs((b.y - camera.y) * zoom) + need <= (b.side / 2) * s
        ? b
        : { ...exact, side: Math.ceil(reach * 2.1 * 1.4) };
  }
  // Remembered for the next frame (the same inputs always give the same drawing).
  woodDrawing.current = drawn;
  // The prints are drawn from where the wood was drawn from: while the table moves both are only slid along,
  // and then what is in view, and how large, is as it was for all that was drawn.
  const [fromX, fromY, fromZoom] = [drawn.x, drawn.y, drawn.zoom];
  const seenFrom = useMemo(
    () => ({
      camera: { x: fromX, y: fromY, zoom: fromZoom, rotationDeg: camera.rotationDeg },
      zoom: fromZoom,
      lens: lensOf(fromZoom, viewport, stage, world.maxTiltDeg),
    }),
    [fromX, fromY, fromZoom, camera.rotationDeg, viewport, stage, world.maxTiltDeg],
  );
  /** In Watch each print is moved by itself, so where the camera is matters at every moment. */
  const watchedFrom = editing ? undefined : { camera, zoom, lens, fit: zoom / camera.zoom };
  const half = drawn.side / 2 / drawn.zoom;
  // In Watch, unless they are on one sheet, only what is in view: the browser has to hold every other one.
  const crowded = !editing && countIn(bounds, view) * dpr * dpr > TOGETHER;
  const { minX, maxX, minY, maxY } =
    drawn === exact || !(editing || crowded)
      ? view
      : { minX: fromX - half, maxX: fromX + half, minY: fromY - half, maxY: fromY + half };

  const chapterInfo = useMemo(
    () => new Map(project.chapters.map((c) => [c.id, c])),
    [project.chapters],
  );
  const assetInfo = useMemo(() => new Map(project.assets.map((a) => [a.id, a])), [project.assets]);

  const hands = useHands(project, props.hands);
  const onPages = useMemo(() => new Set(props.pages?.flatMap((q) => q.photos)), [props.pages]);

  /** A home movie's print, while its movie is shown: in Watch by the clock, on the table by hand. */
  const movieOf = (n: Project['nodes'][number], pickedUp: boolean): PrintMovie | undefined => {
    if (n.kind !== 'video') return undefined;
    const want = props.frameMovies?.[n.id];
    // Only a movie about to play is fetched; the rest show their still.
    // Turned over, it is quiet: someone may be talking.
    if (!want && !(mode === 'edit' && pickedUp && props.faceUp)) return undefined;
    // With nowhere to find movies, a movie print is only its still.
    const found = props.movieFor ? props.movieFor(n.assetId, n.id) : null;
    const file = found ?? undefined;
    const chosen = !want && props.scene?.nodeId === n.id ? props.scene : undefined;
    if (found === null && !chosen) return undefined;
    const onFail = (assetId: string) => props.onMovieFail?.(assetId, n.id);
    if (want) {
      return {
        file,
        onFail,
        follow: { time: want.time, playing: want.playing && props.running === true },
        onElement: props.onMovieElement,
      };
    }
    const silent = n.silent === true;
    if (chosen) return { file, onFail, silent, ...chosen };
    return {
      file,
      onFail,
      silent,
      loop: moviePart(n, assetInfo.get(n.assetId), props.moviePartSec),
    };
  };

  const { glideIds, carried, above, dimmed } = props;
  /** For each print under another, the one on top; and those too far down in a stack to be seen. */
  const [topOf, buried] = useMemo(() => {
    const tops = new Map<string, string>();
    const deep = new Set<string>();
    const lying = new Map<string, number>();
    // From the top down: what lies on another is drawn after it.
    for (const n of [...project.nodes].reverse()) {
      if (n.kind === 'note' || typeof n.under !== 'string') continue;
      const down = (lying.get(n.under) ?? 0) + 1;
      lying.set(n.under, down);
      tops.set(n.id, n.under);
      if (down > SEEN_UNDER) deep.add(n.id);
    }
    return [tops, deep];
  }, [project.nodes]);
  const visible = useMemo(
    () =>
      project.nodes.filter((n) => {
        // On its way to a pile out of sight, a print is still seen to go.
        if (glideIds?.has(n.id) || carried?.has(n.id)) return placements.has(n.id);
        if (buried.has(n.id) && !above?.has(n.id) && !frameNodes?.[n.id]?.moved) return false;
        const b = bounds.get(n.id);
        return b && b.maxX >= minX && b.minX <= maxX && b.maxY >= minY && b.minY <= maxY;
      }),
    [
      project.nodes,
      placements,
      bounds,
      buried,
      glideIds,
      carried,
      above,
      frameNodes,
      minX,
      maxX,
      minY,
      maxY,
    ],
  );
  const { turned, faceUp, frameMovies } = props;
  const shown = visible.filter((n) =>
    editing ? faceUp && turned?.has(n.id) : frameMovies?.[n.id] !== undefined,
  );
  const playing = shown.flatMap((n) => {
    const movie = movieOf(n, turned?.has(n.id) ?? false);
    return movie ? [[n.id, movie] as const] : [];
  });
  const movies = playing.length ? new Map(playing) : NO_MOVIES;
  // Many prints are drawn together on one sheet, a few each by themselves (see `.table-sheet`).
  const together = editing ? visible.length * dpr * dpr > TOGETHER : crowded;
  many.current = visible.length > SMALL_FROM;

  const { onCameraChange, onDragNode, onToggleTurn, onBeside } = props;

  // The print in the hand, and where the middle of its lower edge is on screen.
  const inHand =
    editing && props.handTools ? visible.find((n) => props.turned?.has(n.id)) : undefined;
  const handTools = inHand ? (props.handTools?.(inHand) ?? []) : [];
  const says = inHand && handTools.length ? props.handSays?.(inHand) : undefined;
  const under = inHand ? lowerEdge(placements.get(inHand.id) as Placement) : undefined;
  const toolsAt = under && toPicture(camera, zoom, lens, under.x, under.y);

  // ---- Feel: the wheel glides, and a table let go coasts --------------------------------------
  const wheelState = useRef({ camera, viewport, zoom });
  wheelState.current = { camera, viewport, zoom };
  const stageRef = useRef(stage);
  stageRef.current = stage;
  const motion = useRef<{
    raf: number;
    last: number;
    /** Where the wheel is taking the zoom, and the point of the window it zooms around. */
    zoomGoal?: number;
    anchor?: { sx: number; sy: number };
    /** How quickly the zoom catches up with the wheel, in ms (a pinch follows more tightly). */
    tau: number;
    /** Coasting speed in world units per ms. */
    vel?: { x: number; y: number };
    /** The last pose this loop set: anything else means someone else has moved the camera. */
    set?: Pose;
  } | null>(null);

  const movingNow = useRef(moving);
  movingNow.current = moving;

  const stopMotion = useCallback(() => {
    if (motion.current) cancelAnimationFrame(motion.current.raf);
    motion.current = null;
    setMoving(false);
  }, []);

  const startMotion = useCallback(
    (change: {
      zoomGoal?: number;
      anchor?: { sx: number; sy: number };
      tau?: number;
      vel?: { x: number; y: number };
    }) => {
      const running = motion.current;
      const m = running ?? { raf: 0, last: performance.now(), tau: 80 };
      Object.assign(m, change);
      if (running) return;
      motion.current = m;
      setMoving(true);
      const step = (now: number) => {
        const cur = motion.current;
        if (cur !== m) return;
        const { camera: cam, viewport: vp, zoom: z } = wheelState.current;
        // The camera was moved by something else (a flight to a chapter): let it.
        if (m.set && cam !== m.set) {
          motion.current = null;
          setMoving(false);
          return;
        }
        const dt = Math.min(now - m.last, 48);
        m.last = now;
        let next = cam;
        let busy = false;
        if (m.zoomGoal !== undefined && m.anchor) {
          const a = 1 - Math.exp(-dt / m.tau);
          let nextZoom = Math.exp(Math.log(cam.zoom) + Math.log(m.zoomGoal / cam.zoom) * a);
          if (Math.abs(Math.log(m.zoomGoal / nextZoom)) < 0.0015) {
            nextZoom = m.zoomGoal;
            m.zoomGoal = undefined;
          } else busy = true;
          const st = stageRef.current;
          const before = screenToWorld(m.anchor.sx, m.anchor.sy, cam, vp, z, st);
          const nz = z * (nextZoom / cam.zoom);
          const after = screenToWorld(
            m.anchor.sx,
            m.anchor.sy,
            { ...cam, zoom: nextZoom },
            vp,
            nz,
            st,
          );
          next = {
            ...cam,
            zoom: nextZoom,
            x: cam.x + (before.x - after.x),
            y: cam.y + (before.y - after.y),
          };
        }
        if (m.vel) {
          next = { ...next, x: next.x + m.vel.x * dt, y: next.y + m.vel.y * dt };
          const decay = Math.exp(-dt / 280);
          m.vel = { x: m.vel.x * decay, y: m.vel.y * decay };
          if (Math.hypot(m.vel.x, m.vel.y) * z < 0.012) m.vel = undefined;
          else busy = true;
        }
        m.set = next;
        wheelState.current = {
          ...wheelState.current,
          camera: next,
          zoom: z * (next.zoom / cam.zoom),
        };
        onCameraChange?.(next);
        if (busy) m.raf = requestAnimationFrame(step);
        else {
          motion.current = null;
          setMoving(false);
        }
      };
      m.raf = requestAnimationFrame(step);
    },
    [onCameraChange],
  );

  useEffect(() => stopMotion, [stopMotion]);

  // ---- Editing: pan, zoom, drag, turn over --------------------------------------------------
  const gesture = useRef<{
    kind: 'pan' | 'print';
    nodeId?: string;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
    camera: Pose;
    /** The point of the table first touched: it stays under the hand while panning. */
    grip: { x: number; y: number };
    /** Recent camera positions while panning, to let the table coast when it is let go. */
    trail: { t: number; x: number; y: number }[];
  } | null>(null);

  /** Fingers on a touch screen, and what two of them took hold of. */
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{
    apart: number;
    grip: { x: number; y: number };
    camera: Pose;
    zoom: number;
  } | null>(null);

  // A flight to a pile moves the table too. It is still again once the camera has rested a moment, and a
  // couple of frames have gone by: one slow frame is not a rest.
  const wasAt = useRef(camera);
  useEffect(() => {
    if (!editing || camera === wasAt.current) return;
    wasAt.current = camera;
    if (motion.current || gesture.current) return;
    if (!movingNow.current) setMoving(true); // asked for on every frame, React takes it for a loop
    let frame = 0;
    const settle = () => {
      if (!motion.current && !gesture.current) setMoving(false);
    };
    const rested = setTimeout(() => {
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(settle);
      });
    }, 120);
    return () => {
      clearTimeout(rested);
      cancelAnimationFrame(frame);
    };
  }, [camera, editing]);

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (!editing || e.button !== 0) return;
      const target = (e.target as HTMLElement).closest<HTMLElement>('[data-node-id]');
      const touched = target?.dataset.nodeId;
      // A corner that sticks out from under a print belongs to its stack, and that goes as one.
      const stands = touched && !above?.has(touched) ? (topOf.get(touched) ?? touched) : touched;
      const nodeId = dimmed && touched && !above?.has(touched) ? undefined : stands;
      const isTurned = nodeId ? props.turned?.has(nodeId) : false;
      if (isTurned && (e.target as HTMLElement).closest('.print-back')) return;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      stopMotion();
      if (e.pointerType === 'touch') {
        fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (fingers.current.size > 2) return;
        if (fingers.current.size === 2) {
          // The first finger let go of what it had, and turned nothing over.
          const g = gesture.current;
          if (g?.kind === 'print' && g.nodeId && g.moved) onDragNode?.(g.nodeId, 0, 0, true);
          gesture.current = null;
          const { apart, sx, sy } = between(fingers.current, e.currentTarget);
          const grip = screenToWorld(sx, sy, camera, viewport, zoom, stage);
          pinch.current = { apart, grip, camera, zoom };
          return;
        }
      }
      gesture.current = {
        trail: [],
        grip: screenToWorld(
          e.clientX - rect.left,
          e.clientY - rect.top,
          camera,
          viewport,
          zoom,
          stage,
        ),
        kind: nodeId ? 'print' : 'pan',
        ...(nodeId ? { nodeId } : {}),
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        moved: false,
        camera,
      };
    },
    [
      editing,
      camera,
      props.turned,
      viewport,
      zoom,
      stage,
      stopMotion,
      topOf,
      above,
      dimmed,
      onDragNode,
    ],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (fingers.current.has(e.pointerId))
        fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const held = pinch.current;
      if (held) {
        if (fingers.current.size !== 2) return;
        // What the two fingers took hold of stays between them.
        const { apart, sx, sy } = between(fingers.current, e.currentTarget);
        const near = within((held.camera.zoom * apart) / held.apart);
        const cam = { ...held.camera, zoom: near };
        const at = (held.zoom * near) / held.camera.zoom;
        const under = screenToWorld(sx, sy, cam, viewport, at, stage);
        setMoving(true);
        onCameraChange?.({
          ...cam,
          x: cam.x + held.grip.x - under.x,
          y: cam.y + held.grip.y - under.y,
        });
        return;
      }
      const g = gesture.current;
      if (!g) return;
      if (!g.moved && Math.hypot(e.clientX - g.startX, e.clientY - g.startY) < DRAG_THRESHOLD)
        return;
      g.moved = true;
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      if (g.kind === 'pan') {
        // Keep the point first touched under the hand (exact, whatever the lens is doing).
        const under = screenToWorld(sx, sy, g.camera, viewport, zoom, stage);
        const x = g.camera.x + (g.grip.x - under.x);
        const y = g.camera.y + (g.grip.y - under.y);
        const now = performance.now();
        g.trail.push({ t: now, x, y });
        while (g.trail.length > 2 && now - (g.trail[0] as { t: number }).t > 90) g.trail.shift();
        setMoving(true);
        onCameraChange?.({ ...g.camera, x, y });
      } else if (g.nodeId) {
        const from = screenToWorld(
          g.lastX - rect.left,
          g.lastY - rect.top,
          camera,
          viewport,
          zoom,
          stage,
        );
        const to = screenToWorld(sx, sy, camera, viewport, zoom, stage);
        const hand = { x: e.clientX, y: e.clientY, table: to };
        onDragNode?.(g.nodeId, to.x - from.x, to.y - from.y, false, hand);
      }
      g.lastX = e.clientX;
      g.lastY = e.clientY;
    },
    [camera, viewport, zoom, stage, onCameraChange, onDragNode],
  );

  const onPointerUp = useCallback(
    (e: React.PointerEvent) => {
      fingers.current.delete(e.pointerId);
      if (pinch.current) {
        // The finger that is left does nothing until it is lifted too.
        if (fingers.current.size) return;
        pinch.current = null;
        setMoving(false);
        return;
      }
      const g = gesture.current;
      gesture.current = null;
      if (!g) return;
      if (g.kind === 'print' && g.nodeId) {
        if (g.moved) onDragNode?.(g.nodeId, 0, 0, true);
        else onToggleTurn?.(g.nodeId);
      } else if (!g.moved) onBeside?.();
      // A table let go while moving coasts on, slowing, as if slid across the room.
      let coasting = false;
      if (g.kind === 'pan' && g.moved && g.trail.length >= 2) {
        const a = g.trail[0] as { t: number; x: number; y: number };
        const b = g.trail[g.trail.length - 1] as { t: number; x: number; y: number };
        const dt = b.t - a.t;
        if (dt > 8 && performance.now() - b.t < 60) {
          startMotion({ vel: { x: (b.x - a.x) / dt, y: (b.y - a.y) / dt } });
          coasting = true;
        }
      }
      if (!coasting && !motion.current) setMoving(false);
    },
    [onDragNode, onToggleTurn, onBeside, startMotion],
  );

  // Wheel zooms around the pointer (non-passive, so the page itself never scrolls).
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || !editing) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const { camera: cam, zoom: z } = wheelState.current;
      const rect = el.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      if (e.shiftKey && !e.ctrlKey) {
        stopMotion();
        onCameraChange?.({ ...cam, x: cam.x + e.deltaY / z });
        return;
      }
      // Two fingers going sideways on a touchpad take the table along.
      if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        stopMotion();
        onCameraChange?.({ ...cam, x: cam.x + e.deltaX / z });
        return;
      }
      // Two fingers apart or together on a touchpad come as a wheel with Ctrl held down.
      const k = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016));
      const from = motion.current?.zoomGoal ?? cam.zoom;
      startMotion({
        zoomGoal: within(from * k),
        anchor: { sx, sy },
        tau: e.ctrlKey ? 40 : 80,
        vel: undefined,
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [editing, onCameraChange, startMotion, stopMotion]);

  const { zoomer } = props;
  useEffect(() => {
    if (!zoomer || !editing) return;
    zoomer.current = (by, least) => {
      const { camera: cam, viewport: vp } = wheelState.current;
      const from = motion.current?.zoomGoal ?? cam.zoom;
      startMotion({
        zoomGoal: by < 1 ? within(from * by, Math.min(least ?? FURTHEST, from)) : within(from * by),
        anchor: { sx: vp.width / 2, sy: vp.height / 2 },
        tau: 110,
        vel: undefined,
      });
    };
    return () => {
      zoomer.current = null;
    };
  }, [zoomer, editing, startMotion]);

  // The hand near a slip of paper: the prints it lies on stir.
  const [reached, setReached] = useState<string | null>(null);
  const stirred = props.slips?.find((s) => s.id === reached)?.nodeIds;

  // ---- Drawing -------------------------------------------------------------------------------
  // The table is a plane, leaned back by the lens; the wood and the prints lie on it.
  const lean = editing ? tilt : Math.max(tilt, LEAST_LEAN);
  const planeTransform = `translate(${hwv}px, ${hhv}px) rotateX(${lean}deg)`;
  const tileW = wood.tileWorld.width * drawn.zoom;
  const tileH = wood.tileWorld.height * drawn.zoom;
  const stretch = zoom / drawn.zoom;
  const slideX = (drawn.x - camera.x) * zoom;
  const slideY = (drawn.y - camera.y) * zoom;
  const surfaceBase: React.CSSProperties = {
    width: drawn.side,
    height: drawn.side,
    left: -drawn.side / 2,
    top: -drawn.side / 2,
    transform:
      drawn === exact
        ? `rotate(${-camera.rotationDeg}deg)`
        : `rotate(${-camera.rotationDeg}deg) translate(${slideX}px, ${slideY}px) scale(${stretch})`,
    backgroundSize: `${tileW}px ${tileH}px`,
    backgroundPosition: `${drawn.side / 2 - drawn.x * drawn.zoom}px ${drawn.side / 2 - drawn.y * drawn.zoom}px`,
  };
  /** How many times smaller words lying at a place are built. On the sheet they are drawn as seen anyway. */
  const farBuilt = (x: number, y: number, scale: number) =>
    editing || together
      ? 1
      : lettersBuilt(scale * zoom * toPicture(camera, zoom, lens, x, y).scale);
  /** In Watch each thing on the table is held by itself, as it was drawn, unless all are on one sheet. */
  const alone = editing || together ? '' : ' translateZ(0)';
  // The prints on their sheet slide and stretch along with the wood they lie on.
  const slid = together && drawn !== exact;
  const turn = `rotate(${-camera.rotationDeg}deg)`;
  const worldTransform = slid
    ? `${turn} scale(${drawn.zoom}) translate(${-drawn.x}px, ${-drawn.y}px)`
    : `${turn} scale(${zoom}) translate(${-camera.x}px, ${-camera.y}px)`;
  const slide = slid
    ? `${turn} translate(${slideX}px, ${slideY}px) scale(${stretch}) rotate(${camera.rotationDeg}deg)`
    : undefined;
  // The wood at the size closest to how it is shown, blended with the next size down.
  const lv = woodLevels(wood, tileW * dpr);
  const detail = woodDetail(wood, tileW * dpr);
  const depth = world.maxTiltDeg > 0 ? tilt / world.maxTiltDeg : 0;

  const candle = props.day ? candleAt(props.day.gone) : 0;

  return (
    <div
      ref={viewportRef}
      className={`table table--${mode} table--${light} table--world-${worldName} table--corners-${props.corners ?? (worldName === 'page' ? 'black' : 'none')} table--light-${world.light ?? 'clear'}${props.glide ? ' table--glide' : ''}${
        editing && moving ? ' table--moving' : ''
      }${together ? ' table--many' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      style={{
        // Every print is given it, so with thousands of them it only changes with a new drawing, and in Watch from
        // near by, where nothing's size goes by it.
        ['--zoom' as string]: String(
          many.current || (!editing && zoom > NOTHING_GOES_BY_IT) ? drawn.zoom : zoom,
        ),
        perspective: `${lens.distance}px`,
      }}
      data-zoom={zoom.toFixed(4)}
      data-visible={visible.length}
      data-wood={wood.ready ? 'ready' : 'painting'}
    >
      {/*
        The wood and the prints lean together but are drawn as two layers, wood first. In one layer
        they lie at exactly the same depth, and the browser would draw the wood over some prints.
      */}
      <div className="table-plane" style={{ transform: planeTransform }}>
        <div
          className="table-surface"
          style={{ ...surfaceBase, backgroundImage: `url(${wood.levels[lv.fine]})` }}
        />
        {lv.mix > 0.001 ? (
          <div
            className="table-surface"
            style={{
              ...surfaceBase,
              backgroundImage: `url(${wood.levels[lv.coarse]})`,
              opacity: lv.mix,
            }}
          />
        ) : null}
        {detail > 0.01 ? (
          <div
            className="table-surface"
            style={{
              ...surfaceBase,
              backgroundImage: `url(${wood.detail})`,
              backgroundSize: `${DETAIL_TILE.width * drawn.zoom}px ${DETAIL_TILE.height * drawn.zoom}px`,
              opacity: detail,
            }}
          />
        ) : null}
        {props.day ? <WindowLight day={props.day} camera={camera} zoom={zoom} /> : null}
      </div>
      {props.day && candle > 0 ? <CandleLight t={props.day.t} lit={candle} /> : null}
      <div className="table-plane" style={{ transform: planeTransform }}>
        <div
          className={slid ? 'table-prints table-prints--slid' : 'table-prints'}
          style={{ transform: slide }}
        >
          {together ? (
            <div
              className="table-sheet"
              style={{
                left: -drawn.side / 2,
                top: -drawn.side / 2,
                width: drawn.side,
                height: drawn.side,
              }}
            />
          ) : null}
          <div className="table-world" style={{ transform: worldTransform }}>
            {world.confetti ? <Confetti view={view} zoom={zoom} /> : null}
            {props.words?.map((w) => {
              const k = farBuilt(w.x, w.y, 1);
              // Enlarged around its middle: what is set from the left has to come back by half of that.
              const left = w.align === 'center' ? '-50%' : k !== 1 ? `${(k - 1) * 50}%` : '0';
              const larger = k !== 1 ? ` scale(${k})` : '';
              return (
                <div
                  key={w.id}
                  className={`lettering lettering--${w.role}`}
                  style={{
                    left: w.x,
                    top: w.y,
                    fontSize: w.size / k,
                    transform: `translate(${left}, -50%) rotate(${w.rotationDeg}deg)${larger}${alone}`,
                  }}
                >
                  {w.text}
                </div>
              );
            })}
            {editing ? (
              <Things
                placements={placements}
                seed={project.seed}
                movingId={props.draggingId}
                carried={props.carried}
              />
            ) : null}
            {props.flowers ? <PressedFlowers flowers={props.flowers} alone={alone} /> : null}
            {props.pages?.map((page) => {
              const place = `translate(${page.x - page.width / 2}px, ${page.y - page.height / 2}px) rotate(${page.rotationDeg}deg)`;
              return (
                <div
                  key={page.id}
                  className="table-page"
                  style={{
                    width: page.width,
                    height: page.height,
                    transform: place + alone,
                  }}
                />
              );
            })}
            {props.slips?.map((s) => (
              <SlipOfPaper
                key={s.id}
                slip={s}
                away={(props.turned?.size ?? 0) > 0}
                dragging={props.draggingId === s.id}
                onTake={onToggleTurn}
                onReach={setReached}
              />
            ))}
            {editing ? (
              <div
                className={`table-dim${dimmed ? ' table-dim--on' : ''}`}
                style={{
                  left: minX,
                  top: minY,
                  width: maxX - minX,
                  height: maxY - minY,
                }}
              />
            ) : null}
            <Prints
              nodes={visible}
              placements={placements}
              assets={assetInfo}
              chapters={chapterInfo}
              from={seenFrom}
              dpr={dpr}
              editing={editing}
              together={together}
              frameNodes={frameNodes}
              watchedFrom={watchedFrom}
              builtFor={props.builtFor}
              onPages={onPages}
              movies={movies}
              srcFor={props.srcFor}
              cellFor={props.cellFor}
              mediaVersion={props.mediaVersion}
              turned={props.turned}
              faceUp={props.faceUp}
              draggingId={props.draggingId}
              arrivals={props.arrivals}
              glideIds={glideIds}
              held={props.held}
              stirred={stirred}
              carried={carried}
              above={above}
              takerId={props.takerId}
              marked={props.marked}
              namingId={props.namingId}
              onToggleTurn={onToggleTurn}
              hands={hands}
              aged={props.aged}
              signer={props.signer}
              onBackChange={props.onBackChange}
              message={props.turned?.size ? props.message : undefined}
              onWhen={props.onWhen}
              onDated={props.onDated}
              onName={props.onName}
            />
          </div>
        </div>
      </div>
      {/* The far side of the table: further from the lamp, and out of the lens's focus. */}
      <div className="table-far" style={{ opacity: depth }} />
      <div
        className="table-light"
        style={{ ['--grain' as string]: `url(${grainTexture(world.grain)})` }}
      />
      {inHand && toolsAt && handTools.length ? (
        <div
          key={inHand.id}
          className="print-tools"
          style={{ left: hwv + toolsAt.x, top: hhv + toolsAt.y }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {says ? (
            <p id="hand-says" className="print-says">
              {says}
            </p>
          ) : null}
          {handTools.map((tool) => (
            <button
              key={tool.id ?? tool.label}
              type="button"
              className="print-tool"
              aria-pressed={tool.on}
              aria-describedby={says && tool.id ? 'hand-says' : undefined}
              onClick={once(tool.onPress)}
            >
              {tool.label}
            </button>
          ))}
        </div>
      ) : null}
      {mode === 'watch' ? (
        <div className="table-horizon" style={{ opacity: props.horizon ?? 0 }} />
      ) : null}
      {props.day && props.horizon ? (
        <CandleLight t={props.day.t} lit={props.horizon} evening />
      ) : null}
      <span hidden data-media-version={props.mediaVersion} />
    </div>
  );
}
