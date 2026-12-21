import {
  fromPicture,
  type Lens,
  lensFor,
  type NodeState,
  type Placement,
  PRINT_LONG_EDGE,
  placementBounds,
  type Size,
  toPicture,
} from '@recherish/engine';
import type { Back, Pose, Project } from '@recherish/schema';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Confetti } from './Confetti.tsx';
import { grainTexture } from './grain.ts';
import { type Arrival, Print } from './Print.tsx';
import { type Light, useSurface, woodDetail, woodLevels } from './surface.ts';
import { DETAIL_TILE } from './wood.ts';
import { WORLDS, type World } from './worlds.ts';
import './table.css';

/** How the wood was last drawn: at which zoom, around which point, and how large. */
interface WoodDrawing {
  zoom: number;
  x: number;
  y: number;
  side: number;
}
export type TableMode = 'edit' | 'watch';

export interface TableProps {
  project: Project;
  placements: ReadonlyMap<string, Placement>;
  camera: Pose;
  mode: TableMode;
  light: Light;
  /** The world the prints lie in: the family table (the default), or a page. */
  world?: World;
  /**
   * On a page: a line lettered under everything, such as the years the story spans. (Until layouts
   * place their own words, Phase 1b.3.)
   */
  caption?: string;
  /** Watch: the picture is framed for this stage and scaled to fit the window. */
  stage?: Size;
  /** Watch: per-print lift and turn from seekTo. */
  frameNodes?: Readonly<Record<string, NodeState>>;
  /** Watch: warmth of the open horizon, 0..1. */
  horizon?: number;
  /** Returns the best photo URL already loaded for a wanted size; asks for the rest. */
  srcFor: (assetId: string, longEdgePx: number) => string | undefined;
  /** Bumps when new photo URLs become available. */
  mediaVersion: number;
  turned?: ReadonlySet<string>;
  draggingId?: string | null;
  arrivals?: ReadonlyMap<string, Arrival>;
  /** Prints glide to new places instead of jumping (when the whole table is rearranged). */
  glide?: boolean;
  onCameraChange?: (pose: Pose) => void;
  /** World-space movement of a print being dragged. `done` on release. */
  onDragNode?: (nodeId: string, dx: number, dy: number, done: boolean) => void;
  onToggleTurn?: (nodeId: string) => void;
  onBackChange?: (nodeId: string, back: Back) => void;
  onViewport?: (size: Size) => void;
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

const MARGIN = 0.35;
const DRAG_THRESHOLD = 5;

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
  const world = WORLDS[props.world ?? 'table'];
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

  // Everything laid out, as one box: the page's caption is lettered beneath it.
  const whole = useMemo(() => {
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    for (const b of bounds.values()) {
      minX = Math.min(minX, b.minX);
      minY = Math.min(minY, b.minY);
      maxX = Math.max(maxX, b.maxX);
      maxY = Math.max(maxY, b.maxY);
    }
    return Number.isFinite(minX) ? { minX, minY, maxX, maxY } : null;
  }, [bounds]);

  const chapterInfo = useMemo(
    () => new Map(project.chapters.map((c) => [c.id, c])),
    [project.chapters],
  );

  const visible = project.nodes.filter((n) => {
    const b = bounds.get(n.id);
    return (
      b && b.maxX >= view.minX && b.minX <= view.maxX && b.maxY >= view.minY && b.minY <= view.maxY
    );
  });

  const editing = mode === 'edit';
  const { onCameraChange, onDragNode, onToggleTurn } = props;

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

  /**
   * The table is being moved by hand (panned, coasting or gliding to a zoom). While it is, the wood
   * is stretched from its last drawing instead of drawn afresh each frame (see "Drawing").
   */
  const [moving, setMoving] = useState(false);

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

  const woodDrawing = useRef<WoodDrawing | null>(null);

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

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (!editing || e.button !== 0) return;
      const target = (e.target as HTMLElement).closest<HTMLElement>('[data-node-id]');
      const nodeId = target?.dataset.nodeId;
      const isTurned = nodeId ? props.turned?.has(nodeId) : false;
      if (isTurned && (e.target as HTMLElement).closest('.print-back')) return;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      stopMotion();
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
    [editing, camera, props.turned, viewport, zoom, stage, stopMotion],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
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
        onDragNode?.(g.nodeId, to.x - from.x, to.y - from.y, false);
      }
      g.lastX = e.clientX;
      g.lastY = e.clientY;
    },
    [camera, viewport, zoom, stage, onCameraChange, onDragNode],
  );

  const onPointerUp = useCallback(() => {
    const g = gesture.current;
    gesture.current = null;
    if (!g) return;
    if (g.kind === 'print' && g.nodeId) {
      if (g.moved) onDragNode?.(g.nodeId, 0, 0, true);
      else onToggleTurn?.(g.nodeId);
    }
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
  }, [onDragNode, onToggleTurn, startMotion]);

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
      const k = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016));
      const from = motion.current?.zoomGoal ?? cam.zoom;
      startMotion({
        zoomGoal: Math.min(Math.max(from * k, 0.02), 12),
        anchor: { sx, sy },
        tau: e.ctrlKey ? 40 : 80,
        vel: undefined,
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [editing, onCameraChange, startMotion, stopMotion]);

  // ---- Drawing -------------------------------------------------------------------------------
  // The table is a plane, leaned back by the lens; the wood and the prints lie on it.
  const planeTransform = `translate(${hwv}px, ${hhv}px) rotateX(${tilt}deg)`;
  const worldTransform = `rotate(${-camera.rotationDeg}deg) scale(${zoom}) translate(${-camera.x}px, ${-camera.y}px)`;
  // The wood covers what the window sees of the plane (the far side reaches further).
  const t = (tilt * Math.PI) / 180;
  const reach = Math.max(
    ...[
      [-hwv, -hhv],
      [hwv, -hhv],
      [-hwv, hhv],
      [hwv, hhv],
    ].map(([sx, sy]) => {
      const v =
        ((sy as number) * lens.distance) /
        (lens.distance * Math.cos(t) + (sy as number) * Math.sin(t));
      const f = lens.distance / (lens.distance - v * Math.sin(t));
      return Math.hypot((sx as number) / f, v);
    }),
  );
  // Drawing the leaning wood afresh is the costliest thing on screen without a graphics card. While
  // the table is moved by hand, the last drawing is slid and stretched instead, and drawn afresh
  // only when it no longer covers the window or has stretched too far; once the table is still,
  // it is drawn exactly again. Watch always draws exactly, so every frame of it is the same each time.
  const exact: WoodDrawing = { zoom, x: camera.x, y: camera.y, side: Math.ceil(reach * 2.1) };
  let drawn = exact;
  if (editing && moving) {
    const b = woodDrawing.current;
    const s = b ? zoom / b.zoom : 0;
    const need = reach * 1.05;
    if (
      b &&
      s > 0.75 &&
      s < 1.5 &&
      Math.abs((b.x - camera.x) * zoom) + need <= (b.side / 2) * s &&
      Math.abs((b.y - camera.y) * zoom) + need <= (b.side / 2) * s
    ) {
      drawn = b;
    } else {
      drawn = { ...exact, side: Math.ceil(reach * 2.1 * 1.4) };
    }
  }
  // Remembered for the next frame (the same inputs always give the same drawing).
  woodDrawing.current = drawn;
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
  // The wood at the size closest to how it is shown, blended with the next size down.
  const lv = woodLevels(wood, tileW * dpr);
  const detail = woodDetail(wood, tileW * dpr);
  const depth = world.maxTiltDeg > 0 ? tilt / world.maxTiltDeg : 0;

  return (
    <div
      ref={viewportRef}
      className={`table table--${mode} table--${light} table--world-${props.world ?? 'table'}${props.glide ? ' table--glide' : ''}${
        editing && moving ? ' table--moving' : ''
      }`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      style={{
        ['--zoom' as string]: String(zoom),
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
      </div>
      <div className="table-plane" style={{ transform: planeTransform }}>
        <div className="table-world" style={{ transform: worldTransform }}>
          {world.confetti ? <Confetti view={view} zoom={zoom} /> : null}
          {props.caption && whole && props.world === 'page' ? (
            <div
              className="page-caption"
              style={{
                left: (whole.minX + whole.maxX) / 2,
                top: whole.maxY + (whole.maxY - whole.minY) * 0.16,
                fontSize: (whole.maxX - whole.minX) * 0.03,
              }}
            >
              {props.caption}
            </div>
          ) : null}
          {visible.map((n) => {
            const p = placements.get(n.id) as Placement;
            const state = frameNodes?.[n.id];
            const turnedByHand = props.turned?.has(n.id) ?? false;
            const near = tilt > 0.01 ? toPicture(camera, zoom, lens, p.x, p.y).scale : 1;
            const onScreen = PRINT_LONG_EDGE * p.scale * zoom * near * dpr;
            const chapter =
              n.kind === 'note' && n.chapterId ? chapterInfo.get(n.chapterId) : undefined;
            return (
              <Print
                key={n.id}
                node={n}
                placement={p}
                src={n.kind === 'note' ? undefined : props.srcFor(n.assetId, onScreen)}
                title={chapter?.title}
                subtitle={chapter?.subtitle}
                lift={state?.lift ?? (turnedByHand ? 1 : 0)}
                flip={state?.flip ?? (turnedByHand ? 1 : 0)}
                animate={editing}
                editable={editing}
                dragging={props.draggingId === n.id}
                arrival={props.arrivals?.get(n.id)}
                onBackChange={props.onBackChange}
                onTurn={onToggleTurn}
              />
            );
          })}
        </div>
      </div>
      {/* The far side of the table: further from the lamp, and out of the lens's focus. */}
      <div className="table-far" style={{ opacity: depth }} />
      <div
        className="table-light"
        style={{ ['--grain' as string]: `url(${grainTexture(world.grain)})` }}
      />
      {mode === 'watch' ? (
        <div className="table-horizon" style={{ opacity: props.horizon ?? 0 }} />
      ) : null}
      <span hidden data-media-version={props.mediaVersion} />
    </div>
  );
}
