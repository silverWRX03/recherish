import {
  type NodeState,
  type Placement,
  PRINT_LONG_EDGE,
  placementBounds,
  type Size,
} from '@recherish/engine';
import type { Back, Pose, Project } from '@recherish/schema';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { type Arrival, Print } from './Print.tsx';
import { type Light, TILE_WORLD, tableTexture, tableTextureFar } from './surface.ts';
import './table.css';

export type TableMode = 'edit' | 'watch';

export interface TableProps {
  project: Project;
  placements: ReadonlyMap<string, Placement>;
  camera: Pose;
  mode: TableMode;
  light: Light;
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

export function screenToWorld(
  sx: number,
  sy: number,
  camera: Pose,
  viewport: Size,
  zoom: number,
): { x: number; y: number } {
  const dx = (sx - viewport.width / 2) / zoom;
  const dy = (sy - viewport.height / 2) / zoom;
  const r = (camera.rotationDeg * Math.PI) / 180;
  return {
    x: camera.x + Math.cos(r) * dx - Math.sin(r) * dy,
    y: camera.y + Math.sin(r) * dx + Math.cos(r) * dy,
  };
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

  // Only prints near the view are drawn (virtualized DOM).
  const bounds = useMemo(() => {
    const m = new Map<string, ReturnType<typeof placementBounds>>();
    for (const [id, p] of placements) m.set(id, placementBounds(p));
    return m;
  }, [placements]);

  const r = (camera.rotationDeg * Math.PI) / 180;
  const hw = (viewport.width / 2 / zoom) * (1 + MARGIN);
  const hh = (viewport.height / 2 / zoom) * (1 + MARGIN);
  const ex = Math.abs(Math.cos(r)) * hw + Math.abs(Math.sin(r)) * hh;
  const ey = Math.abs(Math.sin(r)) * hw + Math.abs(Math.cos(r)) * hh;
  const view = {
    minX: camera.x - ex,
    maxX: camera.x + ex,
    minY: camera.y - ey,
    maxY: camera.y + ey,
  };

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
  } | null>(null);

  const editing = mode === 'edit';
  const { onCameraChange, onDragNode, onToggleTurn } = props;

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (!editing || e.button !== 0) return;
      const target = (e.target as HTMLElement).closest<HTMLElement>('[data-node-id]');
      const nodeId = target?.dataset.nodeId;
      const isTurned = nodeId ? props.turned?.has(nodeId) : false;
      if (isTurned && (e.target as HTMLElement).closest('.print-back')) return;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      gesture.current = {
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
    [editing, camera, props.turned],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      const g = gesture.current;
      if (!g) return;
      if (!g.moved && Math.hypot(e.clientX - g.startX, e.clientY - g.startY) < DRAG_THRESHOLD)
        return;
      g.moved = true;
      const cos = Math.cos(r);
      const sin = Math.sin(r);
      if (g.kind === 'pan') {
        const sdx = (e.clientX - g.startX) / zoom;
        const sdy = (e.clientY - g.startY) / zoom;
        onCameraChange?.({
          ...g.camera,
          x: g.camera.x - (cos * sdx - sin * sdy),
          y: g.camera.y - (sin * sdx + cos * sdy),
        });
      } else if (g.nodeId) {
        const sdx = (e.clientX - g.lastX) / zoom;
        const sdy = (e.clientY - g.lastY) / zoom;
        onDragNode?.(g.nodeId, cos * sdx - sin * sdy, sin * sdx + cos * sdy, false);
      }
      g.lastX = e.clientX;
      g.lastY = e.clientY;
    },
    [r, zoom, onCameraChange, onDragNode],
  );

  const onPointerUp = useCallback(() => {
    const g = gesture.current;
    gesture.current = null;
    if (!g) return;
    if (g.kind === 'print' && g.nodeId) {
      if (g.moved) onDragNode?.(g.nodeId, 0, 0, true);
      else onToggleTurn?.(g.nodeId);
    }
  }, [onDragNode, onToggleTurn]);

  // Wheel zooms around the pointer (non-passive, so the page itself never scrolls).
  const wheelState = useRef({ camera, viewport, zoom });
  wheelState.current = { camera, viewport, zoom };
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || !editing) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const { camera: cam, viewport: vp, zoom: z } = wheelState.current;
      const rect = el.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      if (e.shiftKey && !e.ctrlKey) {
        onCameraChange?.({ ...cam, x: cam.x + e.deltaY / z });
        return;
      }
      const k = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016));
      const nextZoom = Math.min(Math.max(cam.zoom * k, 0.02), 12);
      const before = screenToWorld(sx, sy, cam, vp, z);
      const nz = z * (nextZoom / cam.zoom);
      const after = screenToWorld(sx, sy, { ...cam, zoom: nextZoom }, vp, nz);
      onCameraChange?.({
        ...cam,
        zoom: nextZoom,
        x: cam.x + (before.x - after.x),
        y: cam.y + (before.y - after.y),
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [editing, onCameraChange]);

  // ---- Drawing -------------------------------------------------------------------------------
  const worldTransform = `translate(${viewport.width / 2}px, ${viewport.height / 2}px) rotate(${-camera.rotationDeg}deg) scale(${zoom}) translate(${-camera.x}px, ${-camera.y}px)`;
  const diag = Math.ceil(Math.hypot(viewport.width, viewport.height) * 1.1);
  const tile = TILE_WORLD * zoom;
  const surfaceBase: React.CSSProperties = {
    width: diag,
    height: diag,
    left: (viewport.width - diag) / 2,
    top: (viewport.height - diag) / 2,
    transform: `rotate(${-camera.rotationDeg}deg)`,
    backgroundSize: `${tile}px ${tile}px`,
    backgroundPosition: `${diag / 2 - camera.x * zoom}px ${diag / 2 - camera.y * zoom}px`,
  };
  // Fine grain shows up close; from further away only the soft planks remain.
  const grain = Math.min(Math.max((zoom - 0.16) / 0.3, 0), 1);

  return (
    <div
      ref={viewportRef}
      className={`table table--${mode} table--${light}${props.glide ? ' table--glide' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      style={{ ['--zoom' as string]: String(zoom) }}
      data-zoom={zoom.toFixed(4)}
      data-visible={visible.length}
    >
      <div
        className="table-surface"
        style={{ ...surfaceBase, backgroundImage: `url(${tableTextureFar(light)})` }}
      />
      {grain > 0 ? (
        <div
          className="table-surface"
          style={{
            ...surfaceBase,
            backgroundImage: `url(${tableTexture(light)})`,
            opacity: grain * grain * (3 - 2 * grain),
          }}
        />
      ) : null}
      <div className="table-world" style={{ transform: worldTransform }}>
        {visible.map((n) => {
          const p = placements.get(n.id) as Placement;
          const state = frameNodes?.[n.id];
          const turnedByHand = props.turned?.has(n.id) ?? false;
          const onScreen = PRINT_LONG_EDGE * p.scale * zoom * dpr;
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
      <div className="table-lamp" />
      {mode === 'watch' ? (
        <div className="table-horizon" style={{ opacity: props.horizon ?? 0 }} />
      ) : null}
      <span hidden data-media-version={props.mediaVersion} />
    </div>
  );
}
