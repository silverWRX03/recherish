import {
  type Lens,
  type Moved,
  type NodeState,
  type Placement,
  PRINT_LONG_EDGE,
  toPicture,
} from '@recherish/engine';
import type { Asset, Chapter, Node, Pose } from '@recherish/schema';
import { memo } from 'react';
import { knownDate } from './days.ts';
import { wordsBuilt } from './farAway.ts';
import {
  type Arrival,
  type BackChange,
  type Cell,
  Print,
  type PrintMovie,
  SmallPrint,
} from './Print.tsx';

/** From where the prints are drawn: how large each one is seen, and so which copy of its photo is wanted. */
export interface SeenFrom {
  camera: Pose;
  /** Screen pixels to one of the table's. */
  zoom: number;
  lens: Lens;
}

export interface PrintsProps {
  /** Those in view, the lowest first. */
  nodes: readonly Node[];
  placements: ReadonlyMap<string, Placement>;
  assets: ReadonlyMap<string, Asset>;
  chapters: ReadonlyMap<string, Chapter>;
  from: SeenFrom;
  dpr: number;
  editing: boolean;
  /** They are drawn on one sheet. */
  together: boolean;
  frameNodes?: Readonly<Record<string, NodeState>> | undefined;
  /** Those that lie on an album page. */
  onPages?: ReadonlySet<string> | undefined;
  /** Movies that are shown now, by print. */
  movies: ReadonlyMap<string, PrintMovie>;
  srcFor: (assetId: string, longEdgePx: number, nodeId?: string) => string | undefined;
  cellFor?: ((assetId: string, nodeId?: string) => Cell | null | undefined) | undefined;
  /** Another one whenever photos have arrived. */
  mediaVersion: number;
  turned?: ReadonlySet<string> | undefined;
  faceUp?: boolean | undefined;
  draggingId?: string | null | undefined;
  arrivals?: ReadonlyMap<string, Arrival> | undefined;
  glideIds?: ReadonlySet<string> | undefined;
  held?: ReadonlySet<string> | undefined;
  /** Those under a slip of paper the hand is near. */
  stirred?: readonly string[] | undefined;
  carried?: ReadonlySet<string> | undefined;
  above?: ReadonlySet<string> | undefined;
  takerId?: string | undefined;
  marked?: ReadonlySet<string> | undefined;
  namingId?: string | null | undefined;
  onToggleTurn?: ((nodeId: string) => void) | undefined;
  onBackChange?: ((nodeId: string, change: BackChange) => void) | undefined;
  message?: ((node: Node) => React.ReactNode) | undefined;
  onWhen?: ((nodeId: string, words: string) => void) | undefined;
  onDated?: ((nodeId: string) => void) | undefined;
  onName?: ((nodeId: string, words: string | undefined) => void) | undefined;
}

/**
 * With so many in view each is as large as a fingernail, and is drawn as one picture with a paper edge: ten thousand
 * whole prints, each with a back, a card and a shadow that can rise, are more than any PC moves smoothly.
 */
export const SMALL_FROM = 700;

/** Where a print on the move is at this moment. */
function movedBy(p: Placement, m: Moved): Placement {
  const { x, y, scale, rotationDeg } = p;
  return {
    ...p,
    x: x + m.x,
    y: y + m.y,
    scale: scale * m.scale,
    rotationDeg: rotationDeg + m.turn,
  };
}

/** The prints on the table. While it is moved by hand nothing here changes, and none of them is gone through. */
export const Prints = memo(function Prints(props: PrintsProps) {
  const { nodes, placements, from, dpr, editing, together, frameNodes, turned, carried } = props;
  const { camera, zoom, lens } = from;
  const leans = lens.tiltDeg > 0.01;
  const small = editing && nodes.length > SMALL_FROM;
  const stirred = props.stirred?.length ? new Set(props.stirred) : undefined;
  const lifted = (id: string) => carried?.has(id) || props.held?.has(id) || stirred?.has(id);
  return nodes.map((n) => {
    const laid = placements.get(n.id) as Placement;
    const state = frameNodes?.[n.id];
    const { moved } = state ?? {};
    const p = moved ? movedBy(laid, moved) : laid;
    const near = leans ? toPicture(camera, zoom, lens, p.x, p.y).scale : 1;
    const onScreen = PRINT_LONG_EDGE * p.scale * zoom * near * dpr;
    // One of the birthdays, not in sight yet: from close by it is about to be, so it is fetched.
    if (moved && moved.shown <= 0 && onScreen < 300) return null;
    const inHand = turned?.has(n.id) ?? false;
    const dragging = props.draggingId === n.id;
    const up = lifted(n.id) ?? false;
    const above = moved !== undefined || (props.above?.has(n.id) ?? false);
    const gliding = props.glideIds?.has(n.id) ?? false;
    const marked = props.marked?.has(n.id) ?? false;
    const arrival = props.arrivals?.get(n.id);
    const plain = !(inHand || dragging || up || above || gliding || marked || arrival);
    // It is asked for only where there are so many. Whoever is taken from among them has its picture at once.
    const cell = small && n.kind !== 'note' ? props.cellFor?.(n.assetId, n.id) : undefined;
    if (small && plain && n.kind !== 'note' && !n.back?.voiceAssetId) {
      const own = cell === null || !props.cellFor;
      const src = own ? props.srcFor(n.assetId, onScreen, n.id) : undefined;
      return <SmallPrint key={n.id} node={n} placement={p} cell={cell ?? undefined} src={src} />;
    }
    const src = n.kind === 'note' ? undefined : props.srcFor(n.assetId, onScreen, n.id);
    const asset = n.kind === 'note' ? undefined : props.assets.get(n.assetId);
    const chapter = n.kind === 'note' && n.chapterId ? props.chapters.get(n.chapterId) : undefined;
    const faceUp = props.faceUp ?? false;
    const print = (
      <Print
        key={n.id}
        node={n}
        placement={p}
        src={src}
        cell={cell ?? undefined}
        title={chapter?.title}
        subtitle={chapter?.subtitle}
        lift={state?.lift ?? (inHand || up ? 1 : 0)}
        shown={moved?.shown}
        flip={state?.flip ?? (inHand && !faceUp ? 1 : 0)}
        animate={editing}
        editable={editing}
        dragging={dragging}
        gliding={gliding}
        carried={carried?.has(n.id) ?? false}
        // The birthdays are one pile, whichever of them is lifted.
        above={above}
        onPage={props.onPages?.has(n.id)}
        taking={props.takerId === n.id}
        marked={marked}
        arrival={arrival}
        movie={props.movies.get(n.id)}
        naming={props.namingId === n.id}
        onBackChange={props.onBackChange}
        message={inHand && !faceUp ? props.message?.(n) : undefined}
        when={asset?.when?.words}
        known={inHand && asset ? knownDate(asset) : undefined}
        onWhen={props.onWhen}
        onDated={inHand ? props.onDated : undefined}
        onTurn={props.onToggleTurn}
        onName={props.onName}
      />
    );
    if (editing || n.kind !== 'note') return print;
    // How many times smaller words lying there are built. On the sheet they are drawn as seen anyway.
    const k = together ? 1 : wordsBuilt(p.scale * zoom * near);
    return (
      <div
        key={n.id}
        className="table-far-words"
        style={k > 1 ? { transform: `scale(${k})`, zoom: 1 / k } : undefined}
      >
        {print}
      </div>
    );
  });
});
