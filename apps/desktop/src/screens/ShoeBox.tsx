/**
 * A shoe box standing on the table, built from real faces in CSS 3D: a body, a lid that sits over it
 * with a lip, shadows on the wood, and a strip of masking tape on the front with the name written on
 * it in marker. A new box stands empty, its lid pushed back to show the inside.
 */
import { rng } from '@recherish/engine';
import type { CSSProperties, ReactNode } from 'react';
import { cardboardTexture, tapeTexture, tornEdge } from './cardboard.ts';

/** The box, in pixels on the table: about 34 × 21 × 12 cm, like a child's shoe box. */
export const BOX = { width: 300, depth: 188, height: 112 } as const;
/** How far the lid reaches past the body on each side, and how deep its lip is. */
const OVER = 5;
const LIP = 34;

interface Board {
  body: string;
  lid: string;
  /** Too dark for pencil: what is written on it is written light. */
  dark?: true;
}
/**
 * Colors shoe boxes really come in: plain board, white, and a few faded prints. Never a brand. Far
 * enough apart that warm light doesn't make two of them one.
 */
const COLORS: readonly Board[] = [
  { body: '#a98057', lid: '#ad845a' },
  { body: '#e4dccd', lid: '#e8e1d3' },
  { body: '#7690a8', lid: '#7a95ad' },
  { body: '#9f5a46', lid: '#a35e49', dark: true },
  { body: '#88937a', lid: '#8c977e' },
  { body: '#34302e', lid: '#393532', dark: true },
  { body: '#b89654', lid: '#bc9a57' },
  { body: '#c4a39a', lid: '#c8a79e' },
  { body: '#3d4c66', lid: '#42526d', dark: true },
  { body: '#a9bfc6', lid: '#aec4cb' },
  { body: '#6d4a57', lid: '#73505d', dark: true },
];
export const NEW_BOX_COLOR: Board = { body: '#b48a5e', lid: '#b88e61' };

export function seedOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function colorFor(id: string): Board {
  return COLORS[seedOf(id) % COLORS.length] as Board;
}

/** The lid held up to write on: its own color, or its plain inside when ink wouldn't show. */
export function lidToWriteOn(id: string): string {
  const { lid, dark } = colorFor(id);
  return dark ? NEW_BOX_COLOR.lid : lid;
}

/** No two boxes are quite the same size: a child's shoe box, a boot box. */
export function sizeOf(id: string) {
  const r = rng(seedOf(id), 'size');
  return {
    width: Math.round(BOX.width * r.range(0.94, 1.07)),
    depth: Math.round(BOX.depth * r.range(0.95, 1.08)),
    height: Math.round(BOX.height * r.range(0.9, 1.12)),
  };
}

/** One face of the box. Faces are placed around the centre of the box's footprint. */
function Face({
  frame,
  className,
  width,
  height,
  transform,
  style,
  children,
}: {
  frame: { width: number; depth: number };
  className: string;
  width: number;
  height: number;
  transform: string;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  return (
    <div
      className={`sb-face ${className}`}
      style={{
        left: frame.width / 2 - width / 2,
        top: frame.depth / 2 - height / 2,
        width,
        height,
        transform,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/** Transforms that stand a face up from the table, facing out of one side of a box. */
const standing = {
  front: (z: number, out: number) => `translateZ(${z}px) rotateX(-90deg) translateZ(${out}px)`,
  right: (z: number, out: number) =>
    `translateZ(${z}px) rotateZ(-90deg) rotateX(-90deg) translateZ(${out}px)`,
  left: (z: number, out: number) =>
    `translateZ(${z}px) rotateZ(90deg) rotateX(-90deg) translateZ(${out}px)`,
};

/** The width of a name written in marker at a given size, to fit it on its tape. */
let measure: CanvasRenderingContext2D | null = null;
function markerWidth(text: string, sizePx: number): number {
  if (typeof document === 'undefined') return text.length * sizePx * 0.5;
  measure ??= document.createElement('canvas').getContext('2d');
  if (!measure) return text.length * sizePx * 0.5;
  measure.font = `${sizePx}px "Ink Free", "Segoe Print", cursive`;
  return measure.measureText(text).width;
}

/** A name too long to read on one line of tape is written on two, as a person would. */
function written(text: string, size: number, room: number): { lines: string[]; fontSize: number } {
  const fits = (line: string) => (size * room) / markerWidth(line, size);
  let lines = [text];
  let fit = fits(text);
  const words = text.split(' ');
  if (fit < TWO_LINES && words.length > 2) {
    // "For" stays with what comes after it.
    for (let i = 2; i < words.length; i++) {
      const two = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
      const smaller = Math.min(TWO_LINES, ...two.map(fits));
      if (smaller > fit) {
        lines = two;
        fit = smaller;
      }
    }
  }
  return { lines, fontSize: Math.max(11, Math.min(size, fit)) };
}
/** Below this size one line is hard to read; two lines of it just fit the tape. */
const TWO_LINES = 19;

export function Tape({
  seed,
  text,
  maxWidth,
  size = 28,
  style,
}: {
  seed: number;
  text: string;
  maxWidth: number;
  size?: number;
  style?: CSSProperties;
}) {
  const r = rng(seed, 'tape');
  const pad = 22;
  const { lines, fontSize } = written(text, size, maxWidth - pad * 2);
  const longest = Math.max(...lines.map((line) => markerWidth(line, fontSize)));
  const width = Math.min(maxWidth, longest + pad * 2 + r.range(0, 18));
  const clip = [...tornEdge(seed, 'left', 5), ...tornEdge(seed, 'right', 5)].join(', ');
  return (
    <div
      className="tape"
      style={{
        width,
        transform: `translate(-50%, -50%) rotate(${r.range(-3.2, 2.4).toFixed(2)}deg)`,
        ...style,
      }}
    >
      <div
        className="tape-strip"
        style={{
          clipPath: `polygon(${clip})`,
          backgroundImage: `url(${tapeTexture()})`,
          backgroundPosition: `${Math.round(r.range(0, 256))}px ${Math.round(r.range(0, 96))}px`,
        }}
      >
        <span
          className="tape-ink"
          style={{
            fontSize,
            transform: `rotate(${r.range(-1.6, 1.2).toFixed(2)}deg) translateY(${r.range(-1, 1.5).toFixed(1)}px)`,
          }}
        >
          {lines.join('\n')}
        </span>
      </div>
    </div>
  );
}

interface Props {
  id: string;
  /** Written on the tape. */
  name: string;
  /** Written in pencil on the lid. */
  note?: string;
  /** A photo from the box, caught under the lid and showing at the front. */
  peek?: string | undefined;
  /** Quarter turns the person gave that photo. */
  peekTurns?: number;
  /** How many photos are in it: a full box shows prints in the gap when its lid lifts. */
  full: boolean;
  open?: boolean;
  /** It is on a drive that can't be reached: it stands paler, and its lid stays on. */
  away?: boolean;
  /** The lid is coming off: the box is being opened. */
  opening?: boolean;
  colors: Board;
  /** Where it stands on the table, and how it is turned. */
  x: number;
  y: number;
  rotationDeg: number;
  /** Which way its shadow falls, in table pixels (before the box is turned). */
  shadow: { x: number; y: number };
  onOpen: () => void;
}

export function ShoeBox(props: Props) {
  const { id, open, colors, rotationDeg } = props;
  const seed = seedOf(id);
  const r = rng(seed, 'box');
  const size = sizeOf(id);
  const { width: W, depth: D, height: H } = size;
  /** The lid sits a little proud of the body's top edge. */
  const LID_TOP = H + 2;
  const board = cardboardTexture();
  // The shadow is cast in the room's directions; turn it back into the box's own.
  const turn = (-rotationDeg * Math.PI) / 180;
  const sx = props.shadow.x * Math.cos(turn) - props.shadow.y * Math.sin(turn);
  const sy = props.shadow.x * Math.sin(turn) + props.shadow.y * Math.cos(turn);
  const body = {
    backgroundColor: colors.body,
    backgroundImage: `url(${board})`,
    backgroundPosition: `${Math.round(r.range(0, 384))}px ${Math.round(r.range(0, 384))}px`,
  };
  const lid = {
    backgroundColor: colors.lid,
    backgroundImage: `url(${board})`,
    backgroundPosition: `${Math.round(r.range(0, 384))}px ${Math.round(r.range(0, 384))}px`,
  };
  const peekTurn = r.range(-13, -8);
  const peekX = r.range(0.84, 0.88);

  return (
    <button
      type="button"
      className={`shoebox${open ? ' shoebox--open' : ''}${colors.dark ? ' shoebox--dark' : ''}${props.opening ? ' shoebox--opening' : ''}${props.away ? ' shoebox--away' : ''}`}
      data-box={id}
      style={{
        left: props.x - W / 2,
        top: props.y - D / 2,
        width: W,
        height: D,
        transform: `rotateZ(${rotationDeg.toFixed(2)}deg)`,
        ['--shadow-x' as string]: `${sx.toFixed(1)}px`,
        ['--shadow-y' as string]: `${sy.toFixed(1)}px`,
      }}
      onClick={props.onOpen}
    >
      {/* On the table: the shadow, and a ring that shows where the keyboard is. */}
      <Face frame={size} className="sb-shadow" width={W} height={D} transform="translateZ(0.5px)" />
      <Face
        frame={size}
        className="sb-ring"
        width={W + 34}
        height={D + 34}
        transform="translateZ(0.8px)"
      />

      {/* The body. */}
      <Face
        frame={size}
        className="sb-side sb-front"
        width={W}
        height={H}
        transform={standing.front(H / 2, D / 2)}
        style={body}
      >
        <Tape
          seed={seed}
          text={props.name}
          maxWidth={props.peek ? W * 0.58 : W * 0.8}
          style={{ left: props.peek ? W * 0.34 : W * 0.5, top: LIP + (H - LIP) * 0.47 }}
        />
      </Face>
      <Face
        frame={size}
        className="sb-side sb-right"
        width={D}
        height={H}
        transform={standing.right(H / 2, W / 2)}
        style={body}
      />
      <Face
        frame={size}
        className="sb-side sb-left"
        width={D}
        height={H}
        transform={standing.left(H / 2, W / 2)}
        style={body}
      />

      {/* Inside: the back and side walls, and the floor (or the photos standing in it). */}
      <Face
        frame={size}
        className="sb-inner sb-inner-back"
        width={W - 4}
        height={H - 2}
        transform={standing.front(H / 2, -D / 2 + 2)}
        style={body}
      />
      <Face
        frame={size}
        className="sb-inner sb-inner-left"
        width={D - 4}
        height={H - 2}
        transform={standing.right(H / 2, -W / 2 + 2)}
        style={body}
      />
      <Face
        frame={size}
        className="sb-inner sb-inner-right"
        width={D - 4}
        height={H - 2}
        transform={standing.left(H / 2, -W / 2 + 2)}
        style={body}
      />
      {open ? (
        <>
          <Face
            frame={size}
            className="sb-floor"
            width={W - 4}
            height={D - 4}
            transform="translateZ(2px)"
            style={body}
          />
          <Face
            frame={size}
            className="sb-rim"
            width={W}
            height={2.5}
            transform={`translate3d(0, ${D / 2 - 1.25}px, ${H}px)`}
            style={body}
          />
          <Face
            frame={size}
            className="sb-rim"
            width={W}
            height={2.5}
            transform={`translate3d(0, ${-D / 2 + 1.25}px, ${H}px)`}
            style={body}
          />
          <Face
            frame={size}
            className="sb-rim"
            width={2.5}
            height={D}
            transform={`translate3d(${W / 2 - 1.25}px, 0, ${H}px)`}
            style={body}
          />
          <Face
            frame={size}
            className="sb-rim"
            width={2.5}
            height={D}
            transform={`translate3d(${-W / 2 + 1.25}px, 0, ${H}px)`}
            style={body}
          />
        </>
      ) : props.full ? (
        <Face
          frame={size}
          className="sb-contents"
          width={W - 6}
          height={D - 6}
          transform={`translateZ(${H - 12}px)`}
          style={body}
        >
          {/* The photos inside, loose: the box's own photo on top. */}
          <div
            className="sb-print"
            style={{
              left: '47%',
              top: '53%',
              transform: `translate(-50%, -50%) rotate(${r.range(5, 9).toFixed(1)}deg)`,
            }}
          />
          <div
            className="sb-print"
            style={{
              left: '53%',
              top: '47%',
              transform: `translate(-50%, -50%) rotate(${r.range(-7, -3).toFixed(1)}deg)`,
            }}
          />
          <div
            className="sb-print sb-print--top"
            style={{
              left: '50%',
              top: '50%',
              transform: `translate(-50%, -50%) rotate(${r.range(-2, 2).toFixed(1)}deg)`,
            }}
          >
            {props.peek ? <Peek src={props.peek} turns={props.peekTurns} /> : null}
          </div>
        </Face>
      ) : null}

      {/* A photo caught under the lid, hanging down the front. */}
      {props.peek && !open ? (
        <Face
          frame={size}
          className="sb-peek-sheet"
          width={W}
          height={H}
          transform={standing.front(H / 2, D / 2 + 2.4)}
        >
          <div
            className="sb-peek"
            style={{
              left: W * peekX,
              top: 10,
              transform: `translate(-50%, 0) rotate(${peekTurn.toFixed(2)}deg)`,
            }}
          >
            <Peek src={props.peek} turns={props.peekTurns} />
          </div>
        </Face>
      ) : null}

      {/* The lid: on the box, or pushed back on a new, empty one. */}
      <div className="sb-lid">
        <Face
          frame={size}
          className="sb-lid-top"
          width={W + OVER * 2}
          height={D + OVER * 2}
          transform={`translateZ(${LID_TOP}px)`}
          style={lid}
        >
          {props.note ? (
            <span
              className="sb-pencil"
              style={{ transform: `rotate(${r.range(-4, -1).toFixed(2)}deg)` }}
            >
              {props.note}
            </span>
          ) : null}
        </Face>
        <Face
          frame={size}
          className="sb-lip sb-front"
          width={W + OVER * 2}
          height={LIP}
          transform={standing.front(LID_TOP - LIP / 2, D / 2 + OVER)}
          style={lid}
        />
        <Face
          frame={size}
          className="sb-lip sb-right"
          width={D + OVER * 2}
          height={LIP}
          transform={standing.right(LID_TOP - LIP / 2, W / 2 + OVER)}
          style={lid}
        />
        <Face
          frame={size}
          className="sb-lip sb-left"
          width={D + OVER * 2}
          height={LIP}
          transform={standing.left(LID_TOP - LIP / 2, W / 2 + OVER)}
          style={lid}
        />
      </div>
    </button>
  );
}

/** The photo itself, the way up the person turned it, filling its print. */
function Peek({ src, turns = 0 }: { src: string; turns?: number | undefined }) {
  // Turned a quarter, it is as wide as the print is tall; a little larger, it fills it.
  const style = turns
    ? { transform: `rotate(${turns * 90}deg) scale(${turns % 2 ? 1.4 : 1})` }
    : undefined;
  return (
    <span className="sb-photo">
      <img src={src} alt="" draggable={false} style={style} />
    </span>
  );
}
