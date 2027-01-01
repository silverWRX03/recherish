import type { MoviePart } from '@recherish/engine';
import {
  type KeyboardEvent as Key,
  type PointerEvent as Pointer,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  around,
  between,
  brought,
  type Held,
  type Limits,
  lasts,
  momentAt,
  momentsOf,
  movedTo,
  openedAt,
  placeOf,
  stepFor,
  tilesOf,
  WHOLE_SEC,
  widened,
} from './stretches.ts';
import type { HandTool } from './Table.tsx';
import './strip.css';

/** How high its pictures are on screen, and how much of one is left out so that more of them fit. */
const HIGH = 84;
const CUT = 0.86;
/** How long it takes to open up. */
const OPENS_MS = 420;
/** This near the edge of the strip, an end that is held there lets more of the movie in. */
const EDGE = 0.004;
/** So long after the last key the scene is what they wanted. */
const RESTS_MS = 700;
/** A press that moves less than this, in dots, isn't a drag. */
const STILL = 4;

export interface StripProps {
  /** How long the movie is, in seconds. */
  long: number;
  scene: MoviePart;
  /** Somebody has chosen this scene before: the strip of a long movie is opened up around it at once. */
  chosen: boolean;
  limits: Limits;
  /** Width by height of its pictures as they lie on the table, and the turns they were given there. */
  shape: number;
  quarterTurns: number;
  /** The picture nearest to a moment that is there already. */
  stillAt: (sec: number) => string | undefined;
  /** The moments whose pictures are wanted now, in rounds: the first round first. */
  onWant: (rounds: readonly number[][]) => void;
  /** The moment under the finger, for the print to show. Null when nothing is held any more. */
  onShow: (sec: number | null) => void;
  /** A scene was chosen. `byKey`: more small steps may follow. */
  onScene: (scene: MoviePart, byKey: boolean) => void;
  /** The scene was pressed, to see it again. */
  onAgain: () => void;
  /** Where in the movie it is, while the scene plays. */
  playingAt?: () => number | null;
  /** What else can be done with it. */
  tools: readonly HandTool[];
}

/** A moment in plain words, for those who hear the strip instead of seeing it. */
export function spoken(sec: number): string {
  const all = Math.round(sec);
  const parts = [
    [Math.floor(all / 3600), 'hour'],
    [Math.floor(all / 60) % 60, 'minute'],
    [all % 60, 'second'],
  ] as const;
  const said = parts.filter(([n]) => n > 0).map(([n, what]) => `${n} ${what}${n > 1 ? 's' : ''}`);
  return said.join(' ') || 'The very start';
}

/**
 * A home movie as a strip of its pictures, lying under it on the table (V1). The scene that will play
 * lies in a frame, with an end on each side to drag. A long movie lies there whole first: pressed near a
 * place, the strip opens up around it.
 */
export function Strip(props: StripProps) {
  const { long, limits, shape, stillAt, onWant, onShow, onScene, onAgain } = props;
  const isLong = long > WHOLE_SEC;
  const whole = useMemo<MoviePart>(() => ({ startSec: 0, endSec: long }), [long]);

  /** Where the strip is opened up. Null: all of a long movie lies there, and has no ends to drag. */
  const [opened, setOpened] = useState<MoviePart | null>(() =>
    isLong && !props.chosen ? null : around(long, props.scene),
  );
  /** The scene while it is being dragged. */
  const [draft, setDraft] = useState<MoviePart | null>(null);
  const scene = draft ?? props.scene;
  const goal = opened ?? whole;
  const [view, settle] = useOpening(goal, draft !== null);

  const film = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(0);
  useLayoutEffect(() => {
    const el = film.current;
    if (!el) return;
    const measure = () => setWide(el.clientWidth);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const across = Math.min(Math.max((wide || 900) / (HIGH * shape * CUT), 5), 22);

  // A change from elsewhere, such as Undo: the strip goes to where the scene is now.
  const { startSec, endSec } = props.scene;
  useEffect(() => {
    setOpened((was) => (was ? around(long, { startSec, endSec }, was) : was));
  }, [long, startSec, endSec]);

  // The pictures for where the strip is going, not for every step on the way there.
  const asked = `${goal.startSec} ${goal.endSec} ${stepFor(goal, across)}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `asked` says all of it.
  useEffect(() => {
    if (wide) onWant(momentsOf(goal, long, across));
  }, [asked, wide > 0, long, onWant]);

  // ---- The hand on it ----------------------------------------------------------------------------
  const hold = useRef<{
    id: number;
    /** `place`: nothing of the scene, a place in a long movie is being looked for. */
    what: Held | 'place';
    /** How far from what is held the finger took hold, in places. */
    off: number;
    x: number;
    from: number;
    moved: boolean;
    raf: number;
  } | null>(null);
  const now = useRef({ view, scene, opened });
  now.current = { view, scene, opened };
  /** The place in a long movie under the finger, or under the keys. */
  const [mark, setMark] = useState<number | null>(null);

  const placeUnder = useCallback((x: number) => {
    const box = film.current?.getBoundingClientRect();
    return box?.width ? (x - box.left) / box.width : 0;
  }, []);

  const bring = useCallback(
    (what: Held, to: number) => {
      const next = brought(now.current.scene, what, to, long, limits);
      now.current.scene = next;
      setDraft(next);
      onShow(what === 'end' ? next.endSec : next.startSec);
      return next;
    },
    [long, limits, onShow],
  );

  /** Follows the finger, and lets more of a long movie in for as long as an end is held at the edge. */
  const follow = useCallback(() => {
    const h = hold.current;
    if (!h || h.what === 'place') return;
    cancelAnimationFrame(h.raf);
    let last: number | undefined;
    const step = (at?: number) => {
      const held = hold.current;
      if (held !== h || h.what === 'place') return;
      const place = placeUnder(h.x) - h.off;
      const shown = Math.min(Math.max(place, 0), 1);
      const was = now.current.scene;
      const next = bring(h.what, momentAt(shown, now.current.view));
      const end = place >= 1 - EDGE ? 'end' : place <= EDGE ? 'start' : undefined;
      if (!isLong || !end || h.what !== end) return;
      // Ten minutes are the most: then nothing more has to come in.
      if (lasts(next) >= limits.most - 0.01 && lasts(was) >= limits.most - 0.01) return;
      if (at !== undefined && last !== undefined && at > last) {
        const more = widened(now.current.view, long, end, Math.min(at - last, 60) / 1000);
        if (lasts(more) - lasts(now.current.view) < 1e-6) return;
        now.current.view = more;
        settle(more);
      }
      last = at;
      h.raf = requestAnimationFrame(step);
    };
    step();
  }, [bring, isLong, limits.most, long, placeUnder, settle]);

  const open = useCallback(
    (sec: number, place: number) => {
      const { scene: was } = now.current;
      // Pressed on the scene that is there, it only opens up around it.
      const here = Math.abs(placeOf((was.startSec + was.endSec) / 2, whole) - place) < 0.012;
      const next = here && props.chosen ? was : movedTo(was, sec, long);
      setOpened(here && props.chosen ? around(long, was) : openedAt(long, next.startSec, place));
      if (next === was) onAgain();
      else onScene(next, false);
    },
    [long, onAgain, onScene, props.chosen, whole],
  );

  const down = (e: Pointer) => {
    if (e.button !== 0 || hold.current) return;
    e.preventDefault();
    const place = placeUnder(e.clientX);
    const grip = (e.target as HTMLElement).closest<HTMLElement>('[data-end]');
    let what: Held | 'place' = 'place';
    let off = 0;
    let beside = false;
    if (opened) {
      const [a, b] = [placeOf(scene.startSec, view), placeOf(scene.endSec, view)];
      if (grip) {
        what = grip.dataset.end as Held;
        off = place - (what === 'start' ? a : b);
      } else {
        // Beside the scene, it comes to the finger, as it does on all of a long movie.
        what = 'scene';
        off = place >= a && place <= b ? place - a : 0;
        beside = off === 0;
      }
    }
    film.current?.setPointerCapture(e.pointerId);
    grip?.focus({ preventScroll: true });
    hold.current = {
      id: e.pointerId,
      what,
      off,
      x: e.clientX,
      from: e.clientX,
      moved: false,
      raf: 0,
    };
    if (what === 'place') {
      const at = Math.min(Math.max(place, 0), 1);
      setMark(at);
      onShow(momentAt(at, view));
    } else if (beside) {
      hold.current.moved = true;
      follow();
    }
  };
  const move = (e: Pointer) => {
    const h = hold.current;
    if (h?.id !== e.pointerId) return;
    h.x = e.clientX;
    h.moved ||= Math.abs(h.x - h.from) >= STILL;
    if (h.what === 'place') {
      const at = Math.min(Math.max(placeUnder(h.x), 0), 1);
      setMark(at);
      onShow(momentAt(at, view));
    } else if (h.moved) follow();
  };
  /** Lets go of it. `kept`: it is where they wanted it. */
  const letGo = useCallback(
    (kept: boolean) => {
      const h = hold.current;
      if (!h) return;
      cancelAnimationFrame(h.raf);
      hold.current = null;
      setMark(null);
      onShow(null);
      setDraft(null);
      if (h.what === 'place') {
        const place = Math.min(Math.max(placeUnder(h.x), 0), 1);
        if (kept) open(momentAt(place, whole), place);
      } else if (!kept) {
        settle(now.current.opened ?? whole);
      } else if (h.moved) {
        const { scene: next, view: seen } = now.current;
        // First where it lies now, so that it goes on from there.
        setOpened(around(long, next, seen));
        onScene(next, false);
      } else if (h.what === 'scene') onAgain();
    },
    [long, onAgain, onScene, onShow, open, placeUnder, settle, whole],
  );
  useEffect(() => () => cancelAnimationFrame(hold.current?.raf ?? 0), []);
  // Escape while something is held: it goes back to where it was, and nothing else happens.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !hold.current) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      letGo(false);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [letGo]);

  // ---- The keys ----------------------------------------------------------------------------------
  const steps = (e: Key): number | undefined => {
    const side = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
    if (side) return side * (e.shiftKey ? 5 : 0.5);
    return { PageDown: -5, PageUp: 5 }[e.key];
  };
  const resting = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(resting.current), []);
  const onEndKey = (end: 'start' | 'end') => (e: Key) => {
    const by = steps(e);
    if (by === undefined || hold.current) return;
    e.preventDefault();
    e.stopPropagation();
    const was = end === 'start' ? scene.startSec : scene.endSec;
    const next = brought(scene, end, was + by, long, limits);
    setOpened(around(long, next, opened ?? undefined));
    onScene(next, true);
    // The print shows where this end is now, until the keys rest: then the scene plays.
    onShow(end === 'start' ? next.startSec : next.endSec);
    clearTimeout(resting.current);
    resting.current = setTimeout(() => onShow(null), RESTS_MS);
  };
  const onPlaceKey = (e: Key) => {
    if (hold.current) return;
    const by = steps(e);
    const at = mark ?? placeOf(scene.startSec, whole);
    if (e.key === 'Enter' || e.key === ' ') {
      setMark(null);
      onShow(null);
      open(momentAt(at, whole), at);
    } else if (by !== undefined) {
      const next = Math.min(Math.max(at + (Math.abs(by) > 1 ? 0.05 : 0.005) * Math.sign(by), 0), 1);
      setMark(next);
      onShow(momentAt(next, whole));
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };

  // ---- Where it plays ----------------------------------------------------------------------------
  const head = useRef<HTMLSpanElement>(null);
  const { playingAt } = props;
  useEffect(() => {
    if (!playingAt) return;
    let raf = 0;
    const step = () => {
      const at = playingAt();
      const e = head.current;
      if (e) {
        e.style.opacity = at === null || hold.current ? '0' : '1';
        if (at !== null) e.style.left = `${placeOf(at, now.current.view) * 100}%`;
      }
      raf = requestAnimationFrame(step);
    };
    step();
    return () => cancelAnimationFrame(raf);
  }, [playingAt]);

  // ---- What lies there ---------------------------------------------------------------------------
  /** They have set it, here or another time: then nobody has to be told how. */
  const [known, setKnown] = useState(props.chosen);
  useEffect(() => setKnown((was) => was || props.chosen || draft !== null), [props.chosen, draft]);
  const hint = opened
    ? 'Drag the frame to the moment you want.'
    : 'Press near the moment you want.';
  const left = placeOf(scene.startSec, view);
  const right = placeOf(scene.endSec, view);
  const percent = (n: number) => `${n * 100}%`;
  const back = () => setOpened(null);
  const tools: readonly HandTool[] =
    isLong && opened ? [{ label: 'Other moment', onPress: back }, ...props.tools] : props.tools;
  const end = (which: 'start' | 'end', sec: number) => (
    <div
      className={`strip-end strip-end--${which}`}
      role="slider"
      tabIndex={0}
      data-end={which}
      aria-label={which === 'start' ? 'Start of the scene' : 'End of the scene'}
      aria-valuemin={0}
      aria-valuemax={Math.round(long)}
      aria-valuenow={Math.round(sec)}
      aria-valuetext={spoken(sec)}
      style={{ left: percent(placeOf(sec, view)) }}
      onKeyDown={onEndKey(which)}
    />
  );

  return (
    <div className="strip" onPointerDown={(e) => e.stopPropagation()}>
      {isLong ? (
        // Where the opened piece lies in all of the movie. Pressed, all of it lies there again, as with
        // the words below.
        <button
          type="button"
          className={`strip-whole${opened ? '' : ' strip-whole--away'}`}
          aria-hidden
          tabIndex={-1}
          disabled={!opened}
          onClick={back}
        >
          <span
            className="strip-piece"
            style={{
              left: percent(placeOf(view.startSec, whole)),
              width: percent(lasts(view) / long),
            }}
          />
        </button>
      ) : null}
      <div className="strip-paper">
        {opened ? (
          <p className="strip-long">
            <span style={{ left: percent(Math.min(Math.max((left + right) / 2, 0.05), 0.95)) }}>
              {spoken(Math.max(lasts(scene), 1))}
            </span>
          </p>
        ) : null}
        <div
          ref={film}
          className={`strip-film${opened ? '' : ' strip-film--whole'}${draft ? ' strip-film--held' : ''}`}
          style={{ height: HIGH }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={(e) => hold.current?.id === e.pointerId && letGo(true)}
          onPointerCancel={() => letGo(false)}
          {...(opened
            ? {}
            : {
                role: 'slider',
                tabIndex: 0,
                'aria-label': 'Place in the movie',
                'aria-valuemin': 0,
                'aria-valuemax': Math.round(long),
                'aria-valuenow': Math.round(momentAt(mark ?? left, whole)),
                'aria-valuetext': spoken(momentAt(mark ?? left, whole)),
                onKeyDown: onPlaceKey,
              })}
        >
          <div className="strip-pictures">
            {tilesOf(view, across, long).map((t) => (
              <span
                key={t.key}
                className="strip-tile"
                style={{ left: percent(t.left), width: percent(t.width) }}
              >
                <Picture
                  src={stillAt(t.at)}
                  quarterTurns={props.quarterTurns}
                  width={t.width * wide}
                />
              </span>
            ))}
            <span className="strip-shade" style={{ left: 0, width: percent(Math.max(left, 0)) }} />
            <span className="strip-shade" style={{ left: percent(right), right: 0 }} />
          </div>
          <span
            className="strip-scene"
            style={{ left: percent(left), width: percent(right - left) }}
          />
          {opened && playingAt ? <span ref={head} className="strip-head" /> : null}
          {mark === null ? null : <span className="strip-mark" style={{ left: percent(mark) }} />}
          {opened ? (
            <>
              {end('start', scene.startSec)}
              {end('end', scene.endSec)}
            </>
          ) : null}
        </div>
      </div>
      <div className="strip-tools">
        {tools.map((tool) => (
          <button
            key={tool.label}
            type="button"
            className="print-tool"
            aria-pressed={tool.on}
            onClick={tool.onPress}
          >
            {tool.label}
          </button>
        ))}
      </div>
      <p
        className={`strip-hint${isLong ? '' : ' strip-hint--above'}${opened && (isLong || known) ? ' strip-hint--away' : ''}`}
        aria-hidden={opened !== null && (isLong || known)}
      >
        {hint}
      </p>
    </div>
  );
}

function Picture({
  src,
  quarterTurns,
  width,
}: {
  src: string | undefined;
  quarterTurns: number;
  width: number;
}) {
  if (!src) return null;
  const sideways = quarterTurns % 2 === 1;
  return (
    <img
      src={src}
      alt=""
      draggable={false}
      decoding="sync"
      style={{
        width: sideways ? HIGH : width,
        height: sideways ? width : HIGH,
        transform: `translate(-50%, -50%) rotate(${quarterTurns * 90}deg)`,
      }}
    />
  );
}

/**
 * The stretch that is seen on the way to `goal`. The second one puts it somewhere at once, as a hand
 * does; while it is `held`, it stays there.
 */
function useOpening(goal: MoviePart, held: boolean): [MoviePart, (view: MoviePart) => void] {
  const [view, setView] = useState(goal);
  const seen = useRef(view);
  const settle = useCallback((next: MoviePart) => {
    seen.current = next;
    setView(next);
  }, []);
  const { startSec, endSec } = goal;
  useEffect(() => {
    if (held) return;
    const [from, to] = [seen.current, { startSec, endSec }];
    if (from.startSec === startSec && from.endSec === endSec) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const begun = performance.now();
    let raf = 0;
    const step = (at: number) => {
      const k = still ? 1 : Math.min(Math.max(at - begun, 0) / OPENS_MS, 1);
      settle(between(from, to, 1 - (1 - k) ** 3));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    step(begun);
    return () => cancelAnimationFrame(raf);
  }, [startSec, endSec, held, settle]);
  return [view, settle];
}
