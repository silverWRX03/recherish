import {
  type Aged,
  type Hands,
  isTooLong,
  lettersIn,
  type MoviePart,
  type MovieState,
  type Placement,
  type Size,
  sheetsOf,
} from '@recherish/engine';
import { LONGEST_NAME, type Node } from '@recherish/schema';
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { agedStyle, Stamp } from './Aged.tsx';
import { LINE, type Writing, writingFor } from './writing.ts';

/**
 * The face turned away from the camera. It is made see-through rather than hidden, so the back can
 * take the cursor the moment a photo is picked up, before it has come round: no letters are lost.
 */
const HIDDEN_FACE: React.CSSProperties = { opacity: 0, pointerEvents: 'none' };
/** The back of a print lying face up isn't drawn at all: a big box has more than a thousand of them. */
const HIDDEN_BACK: React.CSSProperties = { ...HIDDEN_FACE, visibility: 'hidden' };

export interface Arrival {
  /** Where the print starts its trip, in world units (the box it was tipped out of). */
  x: number;
  y: number;
  delayMs: number;
}

/** A home movie to play. The file may hold only a part of it. */
export interface MovieFile {
  src: string;
  /** Where in the movie the file begins, in seconds. */
  startSec: number;
}

/** A home movie's print, while its movie is shown. Otherwise the print shows a still from it. */
export interface PrintMovie {
  /** The movie itself; undefined while it is still on its way. */
  file: MovieFile | undefined;
  /** Watch: the moment of the movie `seekTo` wants shown, and whether it plays (V3). */
  follow?: MovieState;
  /** On the table: the part that plays over and over while the print is picked up. */
  loop?: MoviePart;
  /** On the table, while its scene is chosen: the moment under the hand, over the print's own still. */
  still?: string | undefined;
  /** And the scene, played once whenever `turn` is another. Until it plays, the still is seen. */
  once?: { part: MoviePart; turn: number } | undefined;
  /** On the table: nobody is to hear it ("Sound off"). In Watch the player sees to that. */
  silent?: boolean;
  /** Hands out the movie's element while it is shown, so Watch can wait for it. */
  onElement?: OnMovieElement | undefined;
  /** The window couldn't play the file after all. */
  onFail?: ((assetId: string) => void) | undefined;
}

/** A movie's element, or null once it is gone, and where in the movie its file begins. */
export type OnMovieElement = (
  nodeId: string,
  el: HTMLVideoElement | null,
  startSec: number,
) => void;

/** A photo on a contact sheet: which of its squares, counted from the upper left, and how many rows there are. */
export interface Cell {
  src: string;
  col: number;
  row: number;
  rows: number;
}
/** How many are beside each other on such a sheet. */
export const CELLS_ACROSS = 16;
/** How much of a square is shown: a little less than all of it, or its neighbor's edge would be seen. */
const INNER = 1 - 2 / 64;

/** The photo of a cell, as large as this. */
function cellStyle({ src, col, row, rows }: Cell, width: number, height: number) {
  const [w, h] = [width / INNER, height / INNER];
  return {
    backgroundImage: `url(${src})`,
    backgroundSize: `${w * CELLS_ACROSS}px ${h * rows}px`,
    backgroundPosition: `${-(col * w + (w - width) / 2)}px ${-(row * h + (h - height) / 2)}px`,
  };
}

export interface PrintFoot {
  frame: 'card' | 'instant' | 'album' | 'pinned';
  height: number;
  name: string;
  /** The age or the year; empty when nobody knows. */
  when: string;
}

/** What someone changed on a back; the rest of it stays as it is in the box by then. */
export type BackChange = {
  note?: string | undefined;
  author?: string | undefined;
  inStory?: boolean;
};

export interface PrintProps {
  node: Node;
  placement: Placement;
  src: string | undefined;
  /** Until it is here: the photo as small as it is on a contact sheet. */
  cell?: Cell | undefined;
  /** For chapter cards. */
  title?: string;
  subtitle?: string;
  lift: number;
  /** How much of it can be seen, 0..1. All of it, when nothing is said. */
  shown?: number | undefined;
  flip: number;
  /** Which sheet of a long letter lies on top, and how far it is laid aside already: 1.3 (`sheetAt`). */
  sheet?: number | undefined;
  /** Ease lift and flip with CSS (editing). Off in Watch, where every frame is computed. */
  animate: boolean;
  editable: boolean;
  dragging: boolean;
  /** Sliding over to another pile. */
  gliding?: boolean;
  /** Following the hand with the others of its bundle. */
  carried?: boolean;
  /** One of a stack that is fanned out, or that is dragged along: over the others. */
  above?: boolean;
  /** It lies on an album page, and that on the prints around it. */
  onPage?: boolean | undefined;
  /** A pile's card, when the pile would take what is in the hand. */
  taking?: boolean;
  /** One of several that are marked, to go together. */
  marked?: boolean;
  arrival: Arrival | undefined;
  /** Watch: the camera comes up to it, and its wide shadow lies round it in strips (`WideShadow`). */
  comesUp?: boolean;
  /** A home movie's print, while its movie is shown. */
  movie?: PrintMovie | undefined;
  /** In a keepsake built around a favorite: the strip under the picture, such as a player card's. */
  foot?: PrintFoot | undefined;
  /** An older print: what its paper looks like by now. The photo on it stays as it is. */
  aged?: Aged | undefined;
  /** It is so far away that only the color of old paper can be seen. */
  afar?: boolean | undefined;
  /** Whether what is printed on its edge is large enough to be read. */
  stamped?: boolean | undefined;
  /** The color of its paper when it was new, where the look has one of its own. */
  paper?: string | undefined;
  /** A part's card, with its name being written. */
  naming?: boolean;
  onBackChange?: (nodeId: string, change: BackChange) => void;
  /** Under the words, while the back is written on: leaving a message, and hearing it (`Message`). */
  message?: React.ReactNode;
  /** Whose handwriting is whose (`handsOf`): the back is in that of whoever wrote it. */
  hands?: Hands | undefined;
  /** Who wrote last, while the back is written on: a new note begins with that name under it. */
  signer?: string | undefined;
  /** The back is a postcard's: the words have only a part of it. */
  postcard?: boolean | undefined;
  /** What was written about when it was. */
  when?: string | undefined;
  /** When it was, as far as anyone knows: seen faintly on the line until something is written there. */
  known?: string | undefined;
  /** Without it, the back has no line for the date. */
  onWhen?: ((nodeId: string, words: string) => void) | undefined;
  /** While photos are sorted: the date is what is asked for first, and Enter on it is the end of this one. */
  onDated?: ((nodeId: string) => void) | undefined;
  onTurn?: (nodeId: string) => void;
  /** The name as it was written, or nothing when they thought better of it. */
  onName?: ((nodeId: string, words: string | undefined) => void) | undefined;
}

const NOBODY: Hands = new Map();

/** In the hand, and in Watch when the story comes to it, a print is a little nearer (`.print-lift`). */
export const LIFTED = { grow: 0.035, up: 6 };
const BORDER = 11;

function PrintImpl(props: PrintProps) {
  const { node, placement: p, lift, flip, animate, editable, dragging, arrival } = props;
  const { width: bw, height: bh } = p.base;
  const { shown = 1, aged } = props;
  const [arrived, setArrived] = useState(arrival === undefined);

  useEffect(() => {
    if (arrived) return;
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setArrived(true)));
    return () => cancelAnimationFrame(id);
  }, [arrived]);

  const lifted = useRef<HTMLDivElement>(null);
  useQuarterTurn(lifted, node.quarterTurns, flip, animate);

  const place = `translate(${p.x - bw / 2}px, ${p.y - bh / 2}px) rotate(${p.rotationDeg}deg) scale(${p.scale})`;
  const start =
    arrival && !arrived
      ? `translate(${arrival.x - bw / 2}px, ${arrival.y - bh / 2}px) rotate(${p.rotationDeg * 4}deg) scale(${p.scale * 0.55})`
      : undefined;

  const style: React.CSSProperties = {
    width: bw,
    height: bh,
    transform: start ?? place,
    opacity: start ? 0 : shown,
    visibility: shown > 0 ? undefined : 'hidden',
    transition:
      arrival && arrived
        ? `transform 900ms cubic-bezier(0.2, 0.7, 0.2, 1) ${arrival.delayMs}ms, opacity 300ms ease ${arrival.delayMs}ms`
        : undefined,
    // Lifted prints come up; chapter cards are never buried under a pile.
    zIndex:
      dragging || props.gliding || props.above || lift > 0.01
        ? 10
        : props.onPage
          ? 6
          : node.kind === 'note'
            ? 4
            : undefined,
    ['--lift' as string]: String(Math.max(lift, dragging ? 1 : 0)),
    ...(props.foot ? { ['--foot' as string]: `${props.foot.height}px` } : {}),
    ...(aged ? agedStyle(aged, props.paper, props.afar) : {}),
  };

  const cls = [
    'print',
    `print--${node.kind === 'note' ? node.style : node.kind}`,
    animate ? 'print--animate' : '',
    editable ? 'print--editable' : '',
    dragging ? 'print--dragging' : '',
    props.gliding ? 'print--gliding' : '',
    props.carried ? 'print--carried' : '',
    props.taking ? 'print--taking' : '',
    props.marked ? 'print--marked' : '',
    flip > 0.5 ? 'print--turned' : '',
    props.movie ? 'print--playing' : '',
    props.comesUp ? 'print--comes-up' : '',
    props.foot ? `print--framed print--${props.foot.frame}` : '',
    aged
      ? `print--aged ${props.afar ? 'print--aged-afar' : `print--aged-${aged.paper} print--bent`}`
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={cls} style={style} data-node-id={node.id}>
      <div className="print-lift" ref={lifted}>
        {/* A strip tucked behind it, as a page is marked: a year later it is seen which photos speak. */}
        {node.back?.voiceAssetId && editable ? <span className="print-voice">Voice</span> : null}
        <div
          className="print-card"
          style={
            // Flat until it is turned: a card that could turn costs the browser a drawing of its own.
            flip > 0 ? { transform: `perspective(1800px) rotateY(${flip * 180}deg)` } : undefined
          }
        >
          <div className="print-face print-front" style={flip < 0.5 ? undefined : HIDDEN_FACE}>
            {node.kind === 'note' ? (
              <NoteFace
                node={node}
                title={props.title}
                subtitle={props.subtitle}
                onName={props.naming ? props.onName : undefined}
                onRename={editable && !props.naming ? props.onTurn : undefined}
              />
            ) : (
              <PhotoFace
                src={props.src}
                cell={props.cell}
                quarterTurns={node.quarterTurns}
                bw={bw}
                bh={bh}
              >
                {node.kind === 'video' && props.movie ? (
                  <Movie
                    nodeId={node.id}
                    assetId={node.assetId}
                    movie={props.movie}
                    style={pictureStyle(node.quarterTurns, bw, bh)}
                  />
                ) : null}
                {/* On the table, a quiet word says this print is a movie (UI rule 6). */}
                {node.kind === 'video' && editable ? (
                  <span className="print-label">Movie</span>
                ) : null}
              </PhotoFace>
            )}
            {aged?.stamp && props.stamped !== false ? <Stamp stamp={aged.stamp} /> : null}
            {props.foot ? (
              <div className={`print-foot${props.foot.name ? '' : ' print-foot--nameless'}`}>
                <span className="print-name">{props.foot.name}</span>
                <span className="print-when">{props.foot.when}</span>
              </div>
            ) : null}
            {props.comesUp ? (
              <WideShadow width={bw} height={bh + (props.foot?.height ?? 0)} />
            ) : null}
          </div>
          {node.kind !== 'note' && (
            <div
              className="print-face print-back"
              aria-hidden={flip < 0.5}
              style={flip < 0.5 ? HIDDEN_BACK : undefined}
            >
              <BackFace
                node={node}
                paper={p.base}
                scale={p.scale}
                editable={editable && flip > 0.5}
                onSheet={!animate}
                sheet={props.sheet ?? 0}
                postcard={props.postcard ?? false}
                hands={props.hands ?? NOBODY}
                signer={props.signer}
                when={props.when}
                known={props.known}
                onWhen={props.onWhen}
                onDated={props.onDated}
                onChange={props.onBackChange}
                onTurn={props.onTurn}
                message={props.message}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * The wide shadow of a print that is up (`.print-face::after`), in strips round its card. Up close it is as large as the
 * window, and as one sheet more than half of it lay over the photo with nothing on it, painted again for every picture.
 * The strips stay as they are while it comes up and goes down: only how dark they are changes.
 */
const WideShadow = memo(function WideShadow({ width, height }: { width: number; height: number }) {
  const card = { ['--w' as string]: `${width}px`, ['--h' as string]: `${height}px` };
  return (
    <div className="print-wide" style={card} aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </div>
  );
});

/**
 * A picture given a quarter turn is seen to turn. The print is already lying the new way round, so
 * it starts from how it lay before and comes round; from its back, once it shows its face.
 */
function useQuarterTurn(
  ref: React.RefObject<HTMLDivElement | null>,
  quarterTurns: number,
  flip: number,
  animate: boolean,
) {
  const last = useRef({ quarterTurns, flip });
  useLayoutEffect(() => {
    const was = last.current;
    last.current = { quarterTurns, flip };
    const by = (quarterTurns - was.quarterTurns + 4) % 4;
    if (!by || !animate) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    ref.current?.animate([{ rotate: `${by === 3 ? 90 : by * -90}deg` }, { rotate: '0deg' }], {
      duration: 460,
      delay: was.flip > flip ? 420 : 0,
      easing: 'cubic-bezier(0.45, 0.05, 0.25, 1)',
      fill: 'backwards',
    });
  }, [ref, quarterTurns, flip, animate]);
}

/** Even once it is there, a sharper picture can take a moment before it is painted. */
const PAINTED_MS = 500;

/** The picture that is wanted, the one under it, and whether either of them is surely painted. */
interface Laid {
  src?: string;
  there: boolean;
  under?: string;
  underThere?: boolean;
}

/**
 * A picture that is swapped for a sharper one stays under it until that one is surely painted, so a
 * print is never seen empty in between.
 */
function useNeverEmpty(src: string | undefined) {
  const [seen, setSeen] = useState<Laid>({ there: false, ...(src ? { src } : {}) });
  let now = seen;
  if (seen.src !== src) {
    // One that never got as far as being painted has nothing to stay for.
    const was =
      seen.there || !seen.under
        ? { src: seen.src, there: seen.there }
        : { src: seen.under, there: seen.underThere === true };
    if (!src) now = { there: false };
    // Back to the one that is still lying there: it is there already.
    else if (src === was.src) now = { src, there: was.there };
    else
      now = {
        src,
        there: false,
        ...(was.src ? { under: was.src, underThere: was.there } : {}),
      };
    setSeen(now);
  }
  const onLoad = (one: string) => {
    // For a print that is gone by then it does nothing.
    window.setTimeout(() => {
      setSeen((s) => {
        if (s.src === one) return { src: one, there: true };
        return s.under === one ? { ...s, underThere: true } : s;
      });
    }, PAINTED_MS);
  };
  return { under: now.under, there: now.there, onLoad };
}
function PhotoFace({
  src,
  cell,
  quarterTurns,
  bw,
  bh,
  children,
}: {
  src: string | undefined;
  cell?: Cell | undefined;
  quarterTurns: number;
  bw: number;
  bh: number;
  children?: React.ReactNode;
}) {
  const style = pictureStyle(quarterTurns, bw, bh);
  const { under, there, onLoad } = useNeverEmpty(src);
  return (
    <div
      className="print-photo"
      data-changing={src && !there ? '' : undefined}
      style={{ inset: BORDER }}
    >
      {cell && !there ? (
        <i
          className="print-cell"
          style={{ ...style, ...cellStyle(cell, style.width, style.height) }}
        />
      ) : null}
      {[under, src].map((one) =>
        one ? (
          <img
            key={one}
            src={one}
            alt=""
            draggable={false}
            decoding="async"
            style={style}
            onLoad={() => onLoad(one)}
          />
        ) : null,
      )}
      {children}
    </div>
  );
}

/** The picture inside the border, turned as the person chose. */
function pictureStyle(quarterTurns: number, bw: number, bh: number) {
  const iw = bw - BORDER * 2;
  const ih = bh - BORDER * 2;
  const sideways = quarterTurns % 2 === 1;
  return {
    width: sideways ? ih : iw,
    height: sideways ? iw : ih,
    transform: `translate(-50%, -50%) rotate(${quarterTurns * 90}deg)`,
  };
}

/** A movie that has drifted more than this from where the clock says it should be is put back. */
const JUMP_SEC = 0.35;
/** A smaller drift is caught up gently, by playing a little faster or slower for a moment. */
const NUDGE_SEC = 0.06;

/**
 * The movie itself, laid over its still. In Watch it follows the clock and never leads it (V3); on
 * the table it plays its part over and over while the print is picked up. Its own sound plays.
 */
function Movie({
  nodeId,
  assetId,
  movie,
  style,
}: {
  nodeId: string;
  assetId: string;
  movie: PrintMovie;
  style: React.CSSProperties;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const { follow, loop, once, still, silent, onElement, onFail } = movie;
  const src = movie.file?.src;
  const start = movie.file?.startSec ?? 0;

  useEffect(() => {
    onElement?.(nodeId, ref.current, start);
    return () => onElement?.(nodeId, null, start);
  }, [nodeId, onElement, start]);

  // A file that didn't play is taken back, and another may come. Until then nothing is wrong: without
  // this the element would go on saying so, and Watch wouldn't wait.
  useEffect(() => {
    const v = ref.current;
    if (v?.error && !src) v.load();
  }, [src]);

  // Watch: every moment, set the movie to where the clock says it is, or nudge it back. A movie still
  // finding its last moment can't be sent to another, so what it missed waits until it is there: with
  // the clock held, nothing else would ever tell it.
  const missed = useRef<MovieState | null>(null);
  useEffect(() => {
    const v = ref.current;
    if (v && follow && src) missed.current = steer(v, follow, start) ? null : follow;
  });
  useEffect(() => {
    const v = ref.current;
    if (!v || !src) return;
    const there = () => {
      const want = missed.current;
      if (want) missed.current = steer(v, want, start) ? null : want;
    };
    v.addEventListener('seeked', there);
    return () => v.removeEventListener('seeked', there);
  }, [src, start]);

  useEffect(() => {
    if (ref.current && silent !== undefined) ref.current.muted = silent;
  }, [silent]);

  // The table: play the part, and start it again at its end, or rest there.
  const part = loop ?? once?.part;
  const from = part && Math.max(0, part.startSec - start);
  const to = part && part.endSec - start;
  const turn = once?.turn;
  /** The turn that is seen to play. */
  const [begun, setBegun] = useState<number>();
  // biome-ignore lint/correctness/useExhaustiveDependencies: another turn plays the same part again.
  useEffect(() => {
    const v = ref.current;
    if (!v || !src || from === undefined || to === undefined) return;
    const again = () => {
      v.currentTime = from;
      if (v.paused) playWithSound(v);
    };
    const onTime = () => {
      if (v.currentTime < to - 0.04 && !v.ended) return;
      if (loop) again();
      else v.pause();
    };
    if (v.readyState >= 1) again();
    else v.addEventListener('loadedmetadata', again, { once: true });
    v.addEventListener('timeupdate', onTime);
    v.addEventListener('ended', onTime);
    return () => {
      v.removeEventListener('loadedmetadata', again);
      v.removeEventListener('timeupdate', onTime);
      v.removeEventListener('ended', onTime);
      v.pause();
    };
  }, [src, from, to, turn, loop === undefined]);

  const waits = still !== undefined && (turn === undefined || begun !== turn);
  const video = (
    // biome-ignore lint/a11y/useMediaCaption: home movies come with no captions to offer; what a family wants said is written on the backs.
    <video
      ref={ref}
      className="print-movie"
      style={waits ? { ...style, opacity: 0 } : style}
      src={src}
      preload="auto"
      playsInline
      disablePictureInPicture
      disableRemotePlayback
      data-movie={nodeId}
      data-start={start}
      onPlaying={() => setBegun(turn)}
      onError={() => onFail?.(assetId)}
      // Some kinds would play as sound alone.
      onLoadedMetadata={(e) => e.currentTarget.videoWidth || onFail?.(assetId)}
    />
  );
  return (
    <>
      {still ? <img src={still} alt="" draggable={false} decoding="sync" style={style} /> : null}
      {video}
    </>
  );
}

/**
 * Puts a movie where the clock wants it: paused at an exact moment, or playing alongside it. False when
 * it needs to go to another moment but is still on its way to the last one.
 */
function steer(v: HTMLVideoElement, want: MovieState, start: number): boolean {
  const end = Number.isFinite(v.duration) ? v.duration : Number.POSITIVE_INFINITY;
  const target = Math.min(Math.max(0, want.time - start), end);
  if (!want.playing || target >= end - 0.05) {
    if (!v.paused) v.pause();
    v.playbackRate = 1;
    if (Math.abs(v.currentTime - target) <= 0.02) return true;
    if (v.seeking) return false;
    v.currentTime = target;
    return true;
  }
  const drift = v.currentTime - target;
  let sent = true;
  if (Math.abs(drift) > JUMP_SEC) {
    if (v.seeking) sent = false;
    else v.currentTime = target;
    v.playbackRate = 1;
  } else {
    // Once it goes a little faster or slower it does so until it is well in step again: back and forth between two
    // speeds many times a second can be heard, and seen.
    const nudged = v.playbackRate !== 1 && drift > 0 === v.playbackRate < 1;
    const rate =
      Math.abs(drift) > (nudged ? NUDGE_SEC / 4 : NUDGE_SEC) ? (drift > 0 ? 0.92 : 1.08) : 1;
    if (v.playbackRate !== rate) v.playbackRate = rate;
  }
  if (v.paused) playWithSound(v);
  return sent;
}

/** Plays with its sound; if the browser won't allow sound yet, the picture still moves. */
function playWithSound(v: HTMLVideoElement) {
  v.play().catch((err: unknown) => {
    if ((err as { name?: string })?.name === 'NotAllowedError' && !v.muted) {
      v.muted = true;
      v.play().catch(() => undefined);
    }
  });
}

function NoteFace({
  node,
  title,
  subtitle,
  onName,
  onRename,
}: {
  node: Extract<Node, { kind: 'note' }>;
  title: string | undefined;
  subtitle: string | undefined;
  /** Given while its name is being written. */
  onName: PrintProps['onName'];
  /** On the table: a press on the card is for writing its name again, and it says so. */
  onRename: PrintProps['onTurn'];
}) {
  if (node.style === 'chapter_card') {
    return (
      <div className="card-face">
        {onName ? (
          <NameLine was={title ?? ''} onDone={(words) => onName(node.id, words)} />
        ) : (
          <div className="card-title" style={roomFor(title)}>
            {title}
          </div>
        )}
        {subtitle ? <div className="card-subtitle">{subtitle}</div> : null}
        {onRename ? (
          // For the keyboard. The mouse goes through it, to the card: that takes a press anywhere on it.
          <button type="button" className="card-rename" onClick={() => onRename(node.id)}>
            Rename
          </button>
        ) : null}
      </div>
    );
  }
  return <div className="note-face">{node.text}</div>;
}

/** The largest letters this name fits on its card in: a long one is written smaller, as people do. */
function mostFor(name: string): number {
  const longest = Math.max(1, ...name.split(/\s+/).map((word) => word.length));
  return Math.round(Math.min(Math.sqrt(82_000 / Math.max(name.length, 1)), 740 / longest));
}
const roomFor = (name = ''): React.CSSProperties => ({
  ['--most' as string]: `${mostFor(name)}px`,
});

/** The name on a part's card, being written. Pressing anywhere else keeps it; Esc leaves it as it was. */
function NameLine({ was, onDone }: { was: string; onDone: (words: string | undefined) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const finish = useRef<(keep: boolean) => void>(() => undefined);
  const over = useRef(false);
  finish.current = (keep) => {
    if (over.current) return;
    over.current = true;
    onDone(keep ? ref.current?.value : undefined);
  };
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.select();
    const now = () => finish.current(true);
    window.addEventListener(SAVE_NOW, now);
    return () => window.removeEventListener(SAVE_NOW, now);
  }, []);
  return (
    <textarea
      ref={ref}
      className="card-title card-title--writing"
      style={roomFor(was)}
      onInput={(e) =>
        e.currentTarget.style.setProperty('--most', `${mostFor(e.currentTarget.value)}px`)
      }
      aria-label="Name"
      defaultValue={was}
      rows={1}
      maxLength={LONGEST_NAME}
      spellCheck={false}
      onBlur={() => finish.current(true)}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        // A key that ends a word being composed (Japanese, Chinese) isn't the end of the name.
        if (e.nativeEvent.isComposing) return;
        if (e.key === 'Enter') e.preventDefault();
        if (e.key === 'Enter' || e.key === 'Escape') finish.current(e.key === 'Enter');
      }}
    />
  );
}

/**
 * Sent to the window when it is about to close: whatever is half written is handed over at once.
 * (Not named after us: this file goes into keepsakes too, and our name never does. Decided #18.)
 */
export const SAVE_NOW = 'table:save-now';

/** One line on the back, for the date or the name: kept when it is left, and never lost when the app closes. */
function BackLine({
  className,
  label,
  hint = label,
  was,
  onWrite,
  onDone,
}: {
  className: string;
  /** What it asks. */
  label: string;
  /** Seen faintly until something is written there: the question, or what is known already. */
  hint?: string | undefined;
  was: string;
  onWrite: (words: string) => void;
  onDone: (key: 'Enter' | 'Escape') => void;
}) {
  const [words, setWords] = useState(was);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (document.activeElement !== ref.current) setWords(was);
  }, [was]);

  const keep = useRef(() => {});
  keep.current = () => {
    if (words !== was) onWrite(words);
  };
  useEffect(() => {
    const now = () => keep.current();
    window.addEventListener(SAVE_NOW, now);
    return () => {
      window.removeEventListener(SAVE_NOW, now);
      now();
    };
  }, []);

  return (
    <input
      ref={ref}
      className={className}
      dir="auto"
      aria-label={label}
      placeholder={hint}
      value={words}
      maxLength={80}
      autoComplete="off"
      spellCheck={false}
      onChange={(e) => setWords(e.target.value)}
      onBlur={() => keep.current()}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing || (e.key !== 'Enter' && e.key !== 'Escape')) return;
        keep.current();
        onDone(e.key);
      }}
    />
  );
}

/** Under a letter that is longer than the story has time for (`sheetsOf`): nobody's words end without a word. */
const THERE_IS_MORE = 'There is more on the back.';

function BackFace({
  node,
  paper,
  scale,
  editable,
  onSheet,
  sheet,
  postcard,
  hands,
  signer,
  when,
  known,
  onWhen,
  onDated,
  onChange,
  onTurn,
  message,
}: {
  node: Exclude<Node, { kind: 'note' }>;
  paper: Size;
  /** How large the print lies on the table: every photo has its own. */
  scale: number;
  editable: boolean;
  /** In a keepsake the words are on a sheet of their own, clipped to the photo. On the table they are on its back. */
  onSheet: boolean;
  /** Of a letter that is on several, the one on top. */
  sheet: number;
  postcard: boolean;
  hands: Hands;
  signer: string | undefined;
  when: string | undefined;
  known: string | undefined;
  onWhen: PrintProps['onWhen'];
  onDated: PrintProps['onDated'];
  onChange: PrintProps['onBackChange'];
  onTurn: ((nodeId: string) => void) | undefined;
  message: React.ReactNode;
}) {
  const back = node.back;
  const [draft, setDraft] = useState(back?.note ?? '');
  const ref = useRef<HTMLTextAreaElement>(null);

  // Take outside changes (Undo) only while not typing, so a save never eats new letters.
  useEffect(() => {
    if (document.activeElement !== ref.current) setDraft(back?.note ?? '');
  }, [back?.note]);
  const all = useRef<HTMLDivElement>(null);
  const dateFirst = onDated !== undefined;
  useEffect(() => {
    if (!editable) return;
    const date = dateFirst ? all.current?.querySelector<HTMLElement>('.back-when') : undefined;
    (date ?? ref.current)?.focus({ preventScroll: true });
  }, [editable, dateFirst]);

  // A new note begins with the name of whoever wrote last. One that is there already is never signed for anyone.
  const author = back?.note ? back.author : signer;
  /** Only what is different is handed over: a message may have been laid here since this was drawn. */
  const save = (change: BackChange = {}) => {
    const note = draft.trim() ? draft : undefined;
    const signed = note === undefined ? undefined : author;
    const different: BackChange = {
      ...(note === back?.note ? {} : { note }),
      ...(note === back?.note || signed === back?.author ? {} : { author: signed }),
      ...change,
    };
    if (Object.keys(different).length) onChange?.(node.id, different);
  };

  // Save a moment after typing stops, and on the way out, so a note is never lost.
  const latest = useRef(save);
  latest.current = save;
  const pending = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: restarts the wait on every keystroke.
  useEffect(() => {
    if (!pending.current) return;
    const id = setTimeout(() => {
      pending.current = false;
      latest.current();
    }, 700);
    return () => clearTimeout(id);
  }, [draft]);
  useEffect(() => {
    const now = () => {
      if (!pending.current) return;
      pending.current = false;
      latest.current();
    };
    window.addEventListener(SAVE_NOW, now);
    return () => {
      window.removeEventListener(SAVE_NOW, now);
      now();
    };
  }, []);

  useStayOn(all, editable);
  const writing = writingFor(
    editable ? { note: draft, ...(author ? { author } : {}) } : back,
    hands,
  );
  const least = paper.width / paper.height > WIDE ? 14 : 17;
  useSmallerHand(ref, draft, editable, least * writing.size);

  if (!editable) {
    const taken = when && onWhen ? DATE_HEIGHT : 0;
    const note = back?.note ?? '';
    const { sheets, more } = onSheet ? sheetsOf(note) : { sheets: [note], more: false };
    const last = sheets.length - 1;
    // What stands under the words, at the end of them.
    const under = [back?.author && `— ${back.author}`, more && THERE_IS_MORE].filter(Boolean);
    // One hand writes one size, on the last sheet as on the first.
    const fontSize = Math.min(
      ...sheets.map((words, i) =>
        noteSize([words, ...(i === last ? under : [])].join('\n'), paper, {
          taken,
          writing,
          postcard,
        }),
      ),
    );
    const words = (i: number) => (
      <div className="back-words" dir="auto" style={{ fontSize }}>
        <p className="back-note">{sheets[i]}</p>
        {i === last && back?.author ? (
          <p className="back-author">
            <bdi>{back.author}</bdi>
          </p>
        ) : null}
        {i === last && more ? <p className="back-more">{THERE_IS_MORE}</p> : null}
      </div>
    );
    const top = Math.min(Math.floor(sheet), last);
    const aside = top < last ? sheet - top : 0;
    const across = paper.width > paper.height ? ' back-sheet--across' : '';
    return (
      <div className="back-face" style={writing.style}>
        {when && onWhen ? <p className="back-when">{when}</p> : null}
        {!note ? null : onSheet ? (
          <>
            {/* The one under it is there before a hand lays this one aside. */}
            {aside > 0 ? (
              <div
                key={top + 1}
                className={`back-sheet back-sheet--next${across}`}
                style={{ ['--aside' as string]: aside.toFixed(4) }}
              >
                {words(top + 1)}
              </div>
            ) : null}
            <div
              key={top}
              className={`back-sheet${aside > 0 ? ' back-sheet--aside' : ''}${across}`}
              style={aside > 0 ? { ['--aside' as string]: aside.toFixed(4) } : undefined}
            >
              {words(top)}
            </div>
            <i className="back-clip" />
          </>
        ) : (
          words(0)
        )}
      </div>
    );
  }

  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would bring a box and a legend of its own.
    <div
      ref={all}
      role="group"
      aria-label={node.kind === 'video' ? 'The back of this movie' : 'The back of this photo'}
      className={`back-face back-face--editing${shapeOf(paper)}`}
      style={{ ...writing.style, ...roomOn(paper, scale) }}
    >
      {onWhen ? (
        <BackLine
          className="back-when"
          label="When was this?"
          hint={known}
          was={when ?? ''}
          onWrite={(words) => onWhen(node.id, words)}
          onDone={(key) => (key === 'Enter' && onDated ? onDated : onTurn)?.(node.id)}
        />
      ) : null}
      <textarea
        ref={ref}
        className="back-input"
        dir="auto"
        value={draft}
        placeholder="What do you remember?"
        maxLength={4000}
        onChange={(e) => {
          pending.current = true;
          setDraft(e.target.value);
        }}
        onBlur={() => {
          pending.current = false;
          save();
        }}
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            save();
            onTurn?.(node.id);
          }
        }}
      />
      {/* Whose words they are. With none, there is nobody to ask about. */}
      {draft.trim() ? (
        <BackLine
          className="back-sign"
          label="Who wrote this?"
          was={author ?? ''}
          onWrite={(name) => save({ author: name.trim() || undefined })}
          onDone={() => onTurn?.(node.id)}
        />
      ) : null}
      <div className="back-actions" onPointerDown={(e) => e.stopPropagation()}>
        {message}
        {/* Only words or a voice can be told: with neither, there is nothing to choose. */}
        {draft.trim() || back?.voiceAssetId ? (
          <label className="back-choice" title="Told during Watch, and in what you save">
            <input
              type="checkbox"
              checked={back?.inStory ?? true}
              onChange={(e) => save({ inStory: e.target.checked })}
            />
            In the story
          </label>
        ) : null}
        {(back?.inStory ?? true) && isTooLong(draft) ? (
          <p className="back-long">The story shows only the beginning.</p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Someone who has a lot to say writes smaller as the paper fills up, so that they see all of it. Past the
 * smallest that reads well, the words move along instead.
 */
function useSmallerHand(
  ref: React.RefObject<HTMLTextAreaElement | null>,
  words: string,
  on: boolean,
  /** The smallest it gets, in pixels of the screen. */
  smallest: number,
) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: every letter may be the one that doesn't fit.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !on) return;
    const fit = () => {
      el.style.fontSize = '';
      const css = getComputedStyle(el);
      let size = Number.parseFloat(css.fontSize);
      const near = Number(css.getPropertyValue('--zoom')) * Number(css.getPropertyValue('--own'));
      const least = smallest / (near || 1);
      while (size > least && el.scrollHeight > el.clientHeight + 1) {
        size = Math.max(least, size - 0.5);
        el.style.fontSize = `${size}px`;
      }
      fromTheStart();
    };
    // With nobody writing, it is there to be read.
    const fromTheStart = () => {
      if (document.activeElement !== el) el.scrollTop = 0;
      moved();
    };
    // Lines that don't fit fade out at the edge, and none is cut through the middle.
    const moved = () => {
      const below = el.scrollHeight - el.clientHeight - el.scrollTop > 2;
      el.classList.toggle('back-input--above', el.scrollTop > 2);
      el.classList.toggle('back-input--below', below);
    };
    fit();
    const seen = new ResizeObserver(fit);
    seen.observe(el);
    el.addEventListener('scroll', moved);
    el.addEventListener('blur', fromTheStart);
    return () => {
      seen.disconnect();
      el.removeEventListener('scroll', moved);
      el.removeEventListener('blur', fromTheStart);
    };
  }, [ref, words, on, smallest]);
}

/**
 * Tab goes around on the back, and through what can be done with the print, for as long as the back is
 * open. It doesn't wander off to what lies in the dark behind it.
 */
function useStayOn(ref: React.RefObject<HTMLElement | null>, open: boolean) {
  useEffect(() => {
    if (!open) return;
    const onTab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey) return;
      const at = document.activeElement;
      const parts = [ref.current, ...document.querySelectorAll('.print-tools')];
      const nowhere = !at || at === document.body;
      if (!nowhere && !parts.some((part) => part?.contains(at))) return;
      const all = parts
        .flatMap((p) => [...(p?.querySelectorAll<HTMLElement>('input, textarea, button') ?? [])])
        .filter((el) => el.getClientRects().length > 0);
      const here = all.indexOf(at as HTMLElement);
      const next = e.shiftKey ? (here > 0 ? here : all.length) - 1 : (here + 1) % all.length;
      if (!all[next]) return;
      e.preventDefault();
      all[next].focus({ preventScroll: true });
    };
    window.addEventListener('keydown', onTab);
    return () => window.removeEventListener('keydown', onTab);
  }, [ref, open]);
}

/** A paper much wider than it is high has the words on the left and the rest beside them. */
const WIDE = 2;
/** One that is higher than wide has smaller margins, and a picture of a phone's screen the smallest. */
const TALL = 0.8;
const NARROW = 0.62;
const shapeOf = ({ width, height }: Size) => {
  const shape = width / height;
  if (shape > WIDE) return ' back-face--wide';
  return shape < NARROW ? ' back-face--narrow' : shape < TALL ? ' back-face--tall' : '';
};

/**
 * Buttons are as large on the screen whatever the zoom, but never larger than the paper has room for: this is
 * the most of the paper's own units a pixel of them may take. And the size of the handwriting on it.
 */

function roomOn({ width, height }: Size, scale: number): React.CSSProperties {
  const [wide, narrow] = [width / height > WIDE, width / height < NARROW];
  const across = (width - 28) / (wide ? 108 : narrow ? 120 : 170);
  const most = Math.min(across, wide ? (height - 20) / 100 : (height - 110) / 104);
  return {
    ['--own' as string]: String(scale * (1 + LIFTED.grow)),
    ['--most' as string]: `${Math.round(Math.max(most, 0.3) * 100) / 100}px`,
    ...(wide ? { ['--pen' as string]: `${Math.round(Math.min(21, height * 0.115))}px` } : {}),
  };
}

/** What the paper leaves free: the margins of the back (`.back-face`). */
const BACK_MARGIN = { x: 26 * 2, y: 22 * 2 };
/** How much of it the date over the words takes (`.back-when`). */
const DATE_HEIGHT = 27;
/** No writing is quite even: so much wider than most of its letters one line of it may be. */
const UNEVEN = 1.05;
/** A word of this many letters is never broken, nor a shorter one, even with many wide letters in it. */
const LONG_WORD = 12;
/** The part of a postcard that is for the words, by its shape (`postcards.css`). */
const onPostcard = ({ width, height }: Size): Size =>
  width > height
    ? { width: width * 0.59 - 22, height: height - 40 }
    : { width: width - 44, height: height * 0.64 - 20 };

/**
 * Short notes are written larger, as people do; long ones smaller, until all of it is on the paper, however
 * long it is and whatever shape the photo has. `taken` is the height of the date over it.
 */
export function noteSize(
  note: string,
  paper: Size,
  {
    taken = 0,
    writing = writingFor(undefined, NOBODY),
    postcard = false,
  }: { taken?: number; writing?: Writing; postcard?: boolean } = {},
): number {
  const room = postcard
    ? onPostcard(paper)
    : { width: paper.width - BACK_MARGIN.x, height: paper.height - BACK_MARGIN.y };
  const width = room.width;
  const height = Math.max(room.height - taken, 24);
  const paragraphs = note.split('\n').map((p) => Math.max(lettersIn(p), 1));
  const fits = (size: number) => {
    // The end of every line stays open, by half a word.
    const inLine = Math.max(width / (size * writing.wide * UNEVEN) - 3, 1);
    const lines = paragraphs.reduce((n, p) => n + Math.ceil(p / inLine), 0);
    return lines * size * LINE <= height;
  };
  // Nor is a word broken in two, but for one that is longer than any line.
  const longest = Math.min(Math.max(...note.split(/\s+/).map((w) => w.length)), LONG_WORD);
  const whole = (size: number) => longest * size * writing.widest * UNEVEN <= width;
  let size = Math.round(Math.min(Math.max(40 - note.length / 7, 17), 36) * writing.size * 2) / 2;
  while (size > 2 && !(fits(size) && whole(size))) size -= 0.5;
  return size;
}

export const Print = memo(PrintImpl);

/**
 * A print among thousands, as large as a fingernail on the screen: a paper with one picture on it, from a contact
 * sheet. Picked up, moved or marked it is a whole print again.
 */
export const SmallPrint = memo(function SmallPrint({
  node,
  placement: p,
  cell,
  src,
}: {
  node: Exclude<Node, { kind: 'note' }>;
  placement: Placement;
  cell: Cell | undefined;
  /** Where it is on no sheet. */
  src: string | undefined;
}) {
  // Its paper is the same all around, so a picture that was turned is turned with its paper.
  const sideways = node.quarterTurns % 2 === 1;
  const width = sideways ? p.base.height : p.base.width;
  const height = sideways ? p.base.width : p.base.height;
  const turn = p.rotationDeg + node.quarterTurns * 90;
  const inner = { width: width - BORDER * 2, height: height - BORDER * 2 };
  const photo = cell && !src ? { ...inner, ...cellStyle(cell, inner.width, inner.height) } : inner;
  return (
    <div
      className={`print print--${node.kind} print--editable print--small`}
      data-node-id={node.id}
      style={{
        width,
        height,
        transform: `translate(${p.x - width / 2}px, ${p.y - height / 2}px) rotate(${turn}deg) scale(${p.scale})`,
      }}
    >
      {src ? (
        <img src={src} alt="" draggable={false} decoding="async" style={photo} />
      ) : (
        <i style={photo} />
      )}
    </div>
  );
});
