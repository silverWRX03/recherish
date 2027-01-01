import {
  type Aged,
  fromPicture,
  growingOn,
  type Hands,
  lensFor,
  type Placement,
  placements as placeAll,
  STAGE,
  seekTo,
  smoothstep,
  toPicture,
} from '@recherish/engine';
import type { Node } from '@recherish/schema';
import { LEAST_LEAN, LIFTED, Print, type PrintFoot, type PrintMovie } from '@recherish/table';
import { type Favorite, footOf, written } from '@recherish/themes';
import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { LAND_SEC } from '../inTime.ts';
import type { KeepsakeViewProps } from '../KeepsakeView.tsx';
import { madeNow } from '../real.ts';
import { groundColors } from './colors.ts';
import { laidAs, seenRound, WHOLE } from './dim.ts';
import { useOwnDots } from './dots.ts';
import { overshoot } from './draw.ts';
import { brassPin, deckled } from './edges.ts';
import { inCapitals } from './letters.ts';
import { dressOf } from './made/dress.ts';
import { seenInside } from './nests.ts';
import { Scene } from './scene.ts';
import { shadeOver } from './shade.ts';
import { pulledBack, sightOf, stopMoments, stretchAt } from './stage.ts';
import {
  AHEAD_SEC,
  aheadOf,
  besidePicture,
  builtForLooking,
  builtPrint,
  comingAt,
  ownShare,
  waitsAt,
} from './steps.ts';
import './show.css';

/** One photo, home movie or note, and when and how it comes down. */
interface Shown {
  node: Node;
  place: Placement;
  /** The same print at the middle of its own layer: it never changes, so React never redraws it. */
  still: Placement;
  land: number;
  how: Favorite['prints']['lands'];
  /** Which side it comes in from. */
  side: number;
  foot: PrintFoot | undefined;
  /** What is written on a part's card, where the photos spell the name with their cards among them. */
  card: { title: string; subtitle?: string | undefined } | undefined;
  /** Half its corner-to-corner length, strip and shadow included. */
  reach: number;
  act: number;
  /** Inside a thing: how small the little world in it is. */
  inside: number | undefined;
  /** How it is held where it lies, in what that part is made of. */
  dress: ReturnType<typeof dressOf>;
}

/** How far out of focus everything behind a held photo is, in the picture's dots. */
const SOFT = 5;
/** Grounds that go on for ever: a tall window sees past their end, and no edge may show there. */
const ENDLESS: ReadonlySet<string> = new Set(['paper', 'plaster', 'map']);
/** The shade behind a held photo reaches so many times as far as the window, to each side, and is built this large. */
const DIM = { reach: 2.4, size: 200 };

/**
 * A keepsake drawn as one line by what they love (Decided #23): the scene draws the world and React
 * draws the photos and home movies on it, both from the same `t`.
 */
export function LineShow({
  played,
  t,
  dark = 0,
  running = false,
  srcFor,
  movieFor,
  onMovieFail,
  onMovieElement,
  mediaVersion,
}: KeepsakeViewProps) {
  const { keepsake, timeline } = played;
  const plan = keepsake.line as NonNullable<typeof keepsake.line>;
  const root = useRef<HTMLDivElement>(null);
  const under = useRef<HTMLDivElement>(null);
  const over = useRef<HTMLDivElement>(null);
  const light = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLDivElement>(null);
  const air = useRef<SVGSVGElement>(null);
  const scene = useRef<Scene | null>(null);
  const [measured, setSize] = useState<{ width: number; height: number }>();
  const size = measured ?? STAGE;

  const { own, dpr } = useOwnDots();
  // biome-ignore lint/correctness/useExhaustiveDependencies: another zoom is another size
  useLayoutEffect(() => {
    const el = root.current as HTMLDivElement;
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [own]);

  const { arrives, leaves } = useMemo(() => stopMoments(keepsake, timeline), [keepsake, timeline]);
  /** When the camera sets off from the last stop, and when it sees it all. */
  const pull = useMemo(
    () => ({
      from: leaves.get(plan.endStop) ?? timeline.duration,
      at: arrives.get(plan.revealStop) ?? timeline.duration,
    }),
    [arrives, leaves, plan, timeline],
  );

  const shown = useMemo((): Shown[] => {
    const places = placeAll(keepsake.project);
    const lands = new Map(plan.lands);
    const feet = new Map(plan.feet);
    const parts = new Map(keepsake.project.chapters.map((c) => [c.id, c]));
    const inside = new Map(
      plan.nests?.flatMap((n) => n.photos.map((id) => [id, n.inside.scale] as const)),
    );
    return keepsake.project.nodes.flatMap((node, i): Shown[] => {
      const place = places.get(node.id);
      if (!place) return [];
      const land = lands.get(node.id);
      let act = 0;
      plan.acts.forEach((a, k) => {
        if (a.left !== null && place.x >= a.left) act = k;
      });
      const fav = plan.favorites[
        (plan.acts[act] as (typeof plan.acts)[number]).favorite
      ] as Favorite;
      const words = feet.get(node.id);
      const part = node.kind === 'note' ? parts.get(node.chapterId ?? '') : undefined;
      const { frame } = fav.prints;
      const height = node.kind === 'note' ? 0 : footOf(fav, place.base);
      return [
        {
          node,
          place,
          still: { ...place, x: 0, y: 0, scale: 1, rotationDeg: 0 },
          land: land ? (arrives.get(land.stop) ?? 0) + land.after : 0,
          how: fav.prints.lands,
          side: i % 2 ? 1 : -1,
          foot:
            words && frame !== 'plain' && height > 0
              ? {
                  frame,
                  height,
                  ...words,
                  name: frame === 'card' ? inCapitals(words.name) : words.name,
                }
              : undefined,
          card: part && { title: part.title, subtitle: part.subtitle },
          reach:
            (Math.hypot(place.base.width, place.base.height + height * 2) / 2 + 40) * place.scale,
          act,
          inside: inside.get(node.id),
          dress:
            node.kind === 'note'
              ? null
              : dressOf(madeNow(plan, fav), fav, keepsake.project.seed, node.id),
        },
      ];
    });
  }, [keepsake, arrives, plan]);
  const aheadAt = useMemo(() => aheadOf(timeline, pull), [timeline, pull]);
  const lookedAt = useMemo(() => builtForLooking(timeline), [timeline]);

  // The ground is laid once the window has been measured, and anew for one that sees more or less of it.
  const ready = measured !== undefined;
  const { across, down } = sightOf(size.width, size.height);
  useLayoutEffect(() => {
    if (!ready) return;
    const made = new Scene(
      {
        under: under.current as HTMLDivElement,
        over: over.current as HTMLDivElement,
        light: light.current as HTMLDivElement,
        close: close.current as HTMLDivElement,
        air: air.current as SVGSVGElement,
      },
      keepsake,
      timeline,
      shown.map((q) => ({
        x: q.place.x,
        y: q.place.y,
        r: q.reach,
        w: q.place.base.width * q.place.scale,
        h: (q.place.base.height + (q.foot?.height ?? 0)) * q.place.scale,
        deg: q.place.rotationDeg,
        land: q.land,
        wears: q.dress?.cls,
      })),
      { across, down },
    );
    scene.current = made;
    return () => {
      made.dispose();
      (light.current as HTMLDivElement | null)?.replaceChildren();
      (close.current as HTMLDivElement | null)?.replaceChildren();
      (air.current as SVGSVGElement | null)?.replaceChildren();
      scene.current = null;
    };
  }, [keepsake, timeline, shown, ready, across, down]);

  // The picture is framed for a TV and fills whatever window it is given.
  const fit = Math.min(size.width / STAGE.width, size.height / STAGE.height);
  const frame = seekTo(timeline, t);
  const { camera } = frame;
  const zoom = camera.zoom * fit;
  const pin = useMemo(
    () =>
      plan.favorites.some((q) => q.prints.frame === 'pinned')
        ? { ['--pin' as string]: brassPin() }
        : undefined,
    [plan],
  );
  const lens = useMemo(() => lensFor(camera.zoom, STAGE.height, plan.lean), [camera.zoom, plan]);
  const seen = { ...lens, distance: lens.distance * fit };
  /** How many times smaller each print is built when it comes down: it waits built like that. */
  const landed = useMemo(
    () =>
      shown.map(({ place, land }, i) => {
        const { camera: c } = seekTo(timeline, land);
        const l = lensFor(c.zoom, STAGE.height, plan.lean);
        const there = { ...l, distance: l.distance * fit };
        const near = toPicture(c, c.zoom * fit, there, place.x, place.y).scale;
        return builtPrint(place.scale * c.zoom * fit * near, ownShare(i), aheadAt(land, c.zoom));
      }),
    [shown, timeline, plan, fit, aheadAt],
  );
  const act = frame.runner?.act ?? 0;
  const ground = plan.favorites[act]?.ground;
  /** The ground's light color at a place: a part's own, when parts have them. */
  const colorAt = (x: number): string | undefined => {
    const own = plan.stretches && stretchAt(plan.stretches, x);
    const lies = own ? plan.favorites[own.favorite]?.ground : ground;
    return lies && groundColors(lies, own?.part ?? act)[0];
  };

  // What the window can see of the world, and a little more.
  const hw = size.width / 2;
  const hh = size.height / 2;
  const edge = [
    [-hw, -hh],
    [hw, -hh],
    [-hw, hh],
    [hw, hh],
  ].map(([x, y]) => fromPicture(camera, zoom, seen, x as number, y as number));
  const view = {
    minX: Math.min(...edge.map((q) => q.x)),
    maxX: Math.max(...edge.map((q) => q.x)),
    minY: Math.min(...edge.map((q) => q.y)),
    maxY: Math.max(...edge.map((q) => q.y)),
  };
  const nearest = Math.max(
    ...[-hw, hw].map((x) => {
      const p = fromPicture(camera, zoom, seen, x, hh);
      return toPicture(camera, zoom, seen, p.x, p.y).scale;
    }),
  );

  /** How far a photo has come up to the camera, and the rest of the world has dimmed behind it. */
  const resting = Math.max(0, ...Object.values(frame.nodes).map((n) => n.lift));
  const middle = fromPicture(camera, zoom, seen, 0, 0);
  const heldId = Object.keys(frame.nodes).reduce<string | undefined>(
    (a, b) => ((frame.nodes[b]?.lift ?? 0) > (a ? (frame.nodes[a]?.lift ?? 0) : 0) ? b : a),
    undefined,
  );
  const held = shown.find((q) => q.node.id === heldId);
  const shade = colorAt(held?.place.x ?? camera.x);
  const dimHalf = DIM.reach * Math.max(hw, hh);
  const dimmed = (): typeof WHOLE => {
    const state = held && frame.nodes[held.node.id];
    // All of it, unless a card that lies there whole, and isn't being turned over, covers the rest.
    if (!held || !state || state.moved || held.inside || plan.nameOnly) return WHOLE;
    if (state.flip % 1 !== 0 || t < held.land + LAND_SEC[held.how]) return WHOLE;
    const { place, foot } = held;
    // An old print is worn at its edges.
    const rough = held.node.kind !== 'note' && keepsake.aged?.has(held.node.assetId) === true;
    const card = { ...place, ...place.base, foot: foot?.height ?? 0, lift: state.lift, rough };
    return seenRound(card, camera, zoom, middle, edge, dimHalf, SOFT * fit);
  };

  // Behind an endless ground lies its own color, by day and at dusk.
  const day = ground && ENDLESS.has(ground.surface) ? colorAt(camera.x) : undefined;
  const reveal = pulledBack(t, pull.from, pull.at);
  const ahead = aheadAt(t, camera.zoom);
  const behind =
    day && ground?.dusk && reveal > 0
      ? `color-mix(in srgb, ${ground.dusk.colors[0]} ${(reveal * 100).toFixed(1)}%, ${day})`
      : day;

  // Filled as the prints are put on the page, below, and read once they are.
  const wears = new Set<string>();
  useLayoutEffect(() => {
    scene.current?.draw({
      t,
      dark,
      camera,
      lens,
      view,
      runner: frame.runner,
      size: zoom * nearest,
      down: fit > 0 ? size.height / fit / 2 : STAGE.height / 2,
      across: fit > 0 ? size.width / fit / 2 : STAGE.width / 2,
      resting,
      held: held && {
        x: held.place.x,
        y: held.place.y,
        w: held.place.base.width * held.place.scale,
        h: (held.place.base.height + (held.foot?.height ?? 0)) * held.place.scale,
        deg: held.place.rotationDeg,
      },
      wears,
    });
  });

  const coming = comingAt(timeline, t);
  // And the birthdays: once the first lies there, the next is a second away.
  const { growing } = timeline;
  const growingSoon =
    growing !== undefined && t > growing.when.start - AHEAD_SEC * 2 && t < growing.when.end;

  const movieOf = (n: Node): PrintMovie | undefined => {
    const want = n.kind === 'video' ? frame.movies[n.id] : undefined;
    if (n.kind !== 'video' || !want || !movieFor) return undefined;
    const file = movieFor(n.assetId, n.id);
    if (file === null) return undefined;
    return {
      file,
      onFail: (assetId) => onMovieFail?.(assetId, n.id),
      follow: { time: want.time, playing: want.playing && running },
      onElement: onMovieElement,
    };
  };

  return (
    <div
      ref={root}
      className="keepsake show"
      data-look={keepsake.theme.id}
      data-chapter={frame.chapter}
      data-act={frame.runner?.act ?? 0}
      data-surface={ground?.surface}
      data-made={plan.favorites[act] && madeNow(plan, plan.favorites[act])}
      data-face={plan.favorites[act]?.titles.face}
      data-zoom={zoom.toFixed(4)}
      style={{
        perspective: `${seen.distance}px`,
        backgroundColor: behind,
        ...(own < 1 ? { zoom: own } : {}),
      }}
    >
      <div
        className="show-world"
        style={{
          transform: `translate(${hw}px,${hh}px) rotateX(${Math.max(lens.tiltDeg, LEAST_LEAN).toFixed(3)}deg) rotate(${(-camera.rotationDeg).toFixed(3)}deg) scale(${zoom.toFixed(5)}) translate(${(-camera.x).toFixed(4)}px,${(-camera.y).toFixed(4)}px)`,
        }}
      >
        <div ref={under} />
        <div className="show-prints" style={pin}>
          {resting > 0.01 &&
            dimmed().map((piece) => (
              <div
                key={piece.at}
                className="show-dim"
                style={{
                  ...laidAs(piece, DIM.size),
                  opacity: resting,
                  backgroundImage: shade && shadeOver(shade, ground?.surface),
                  ['--soft' as string]: `${((SOFT * fit * DIM.size) / 2 / dimHalf).toFixed(4)}px`,
                  transform: `translate(${middle.x.toFixed(1)}px,${middle.y.toFixed(1)}px) rotate(${camera.rotationDeg.toFixed(2)}deg) scale(${((dimHalf * 2) / DIM.size / zoom).toFixed(3)})`,
                }}
              />
            ))}
          {shown.map((q, i) => {
            const { place, node } = q;
            const inView =
              place.x + q.reach > view.minX &&
              place.x - q.reach < view.maxX &&
              place.y + q.reach > view.minY &&
              place.y - q.reach < view.maxY;
            const state = frame.nodes[node.id];
            const moved = state?.moved;
            const soon = node.id === coming || (moved !== undefined && growingSoon);
            if (t < q.land - AHEAD_SEC || (!inView && !soon)) return null;
            // One of the birthdays, with none of them on their way: only then and now are left to see.
            if (moved && !growingSoon && moved.shown <= 0) return null;
            const near = toPicture(camera, zoom, seen, place.x, place.y).scale;
            const long = Math.max(place.base.width, place.base.height) * place.scale;
            const onScreen = long * zoom * near * dpr;
            const wanted = soon ? Math.max(onScreen, STAGE.height * fit * dpr * 1.05) : onScreen;
            const k = Math.min(Math.max((t - q.land) / LAND_SEC[q.how], 0), 1);
            const lies = moved ? moved.shown > 0 && moved.lift <= 0 : k >= 1;
            const waits = !moved && inView && waitsAt(t, q.land, ownShare(i));
            const landing = moved
              ? { ...moved, opacity: moved.shown }
              : waits
                ? { ...comeDown(q, 0), opacity: 1, lift: comeDown(q, 1e-6).lift }
                : comeDown(q, k);
            const spot = waits ? besidePicture(camera, zoom, seen, place, q.reach, hw) : place;
            // Built at the size it is seen: sharp up close, small when the whole world is in view.
            // One the camera is with, or on its way to, is built once for all that time: anew on the way, a movie
            // could halt.
            const stays =
              moved || !(soon || (state?.lift ?? 0) > 0) ? undefined : lookedAt.get(node.id);
            const smaller =
              (stays !== undefined && 1 / (place.scale * stays * fit)) ||
              (waits && landed[i]) ||
              builtPrint(place.scale * zoom * near, ownShare(i), ahead);
            const fav = plan.favorites[
              (plan.acts[q.act] as (typeof plan.acts)[number]).favorite
            ] as Favorite;
            const lift = state?.lift ?? 0;
            const up = Math.max(lift, landing.lift);
            const large = place.scale * landing.scale;
            // Where only the name is seen at last, the photos are gone before the picture's edge cuts one.
            const lit =
              (plan.nameOnly ? 1 - smoothstep(0, 0.45, reveal) : 1) *
              (q.inside ? seenInside(camera.zoom, q.inside) : 1);
            if (lit <= 0) return null;
            const piled = moved !== undefined && growing !== undefined && growingOn(growing, t);
            const onPile = piled && node.id !== growing.when.prints[0]?.nodeId;
            const movie = movieOf(node);
            if (q.dress) wears.add(q.dress.cls);
            return (
              <ShownPrint
                key={node.id}
                q={q}
                hands={keepsake.hands}
                aged={node.kind === 'note' ? undefined : keepsake.aged?.get(node.assetId)}
                paper={fav.prints}
                transform={`translate(${(spot.x + landing.x).toFixed(4)}px,${(spot.y + landing.y).toFixed(4)}px) rotate(${(place.rotationDeg + landing.turn).toFixed(3)}deg) translateY(${(-LIFTED.up * up * large).toFixed(4)}px) scale(${(large * smaller * (1 + LIFTED.grow * up)).toFixed(6)}) translateZ(0)`}
                opacity={landing.opacity * lit}
                raised={lift > 0.01 || piled}
                piled={onPile}
                flat={lies && lift <= 0 && node.id !== coming}
                looked={lookedAt.has(node.id)}
                smaller={smaller}
                src={node.kind === 'note' ? undefined : srcFor(node.assetId, wanted, node.id)}
                lift={Math.ceil(up * SHADES) / SHADES}
                flip={state?.flip ?? 0}
                sheet={state?.sheet}
                movie={movie}
              />
            );
          })}
        </div>
        <div ref={over} />
      </div>
      <div ref={light} className="show-lights" />
      <div
        ref={close}
        className="show-close"
        style={{
          transform: `translate(${hw}px,${hh}px) scale(${fit.toFixed(5)}) translate(${-STAGE.width / 2}px,${-STAGE.height / 2}px)`,
        }}
      />
      <svg
        ref={air}
        className="show-air"
        viewBox={`0 0 ${STAGE.width} ${STAGE.height}`}
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
      />
      <div className="show-horizon" style={{ opacity: frame.light }} />
      <span hidden data-media-version={mediaVersion} />
    </div>
  );
}

/** One print on the world. While nothing about it changes, it isn't built again. */
const ShownPrint = memo(function ShownPrint({
  q,
  hands,
  aged,
  paper,
  transform,
  opacity,
  raised,
  piled,
  flat,
  looked,
  smaller,
  src,
  lift,
  flip,
  sheet,
  movie,
}: {
  q: Shown;
  hands: Hands | undefined;
  aged: Aged | undefined;
  paper: Favorite['prints'];
  transform: string;
  opacity: number;
  raised: boolean;
  /** On the pile of birthdays, over the first: the pile has one shadow, not one for each. */
  piled: boolean;
  /** It lies still, and isn't about to come up: it needs no lifted shadow. */
  flat: boolean;
  /** The camera comes up to it, some time. */
  looked: boolean;
  smaller: number;
  src: string | undefined;
  lift: number;
  flip: number;
  sheet: number | undefined;
  movie: PrintMovie | undefined;
}) {
  return (
    <div
      className={`show-print${paper.back === 'postcard' ? ' show-print--postcard' : ''}${flat ? ' show-print--flat' : ''}${piled ? ' show-print--piled' : ''}${q.dress ? ` ${q.dress.cls}` : ''}`}
      style={{
        transform,
        opacity,
        visibility: opacity > 0 ? 'visible' : 'hidden',
        zIndex: raised ? 2 : undefined,
        ['--card' as string]: paper.paper,
        ['--card-ink' as string]:
          paper.frame === 'card' && paper.strip ? written(paper.ink, paper.strip[0]) : paper.ink,
        ['--edge' as string]: paper.frame === 'pinned' ? deckled(paper.paper) : undefined,
        ['--strip' as string]: paper.strip?.[0],
        ['--strip-end' as string]: paper.strip?.[1],
        ['--strip-ink' as string]: paper.strip && written(paper.strip[0], paper.strip[1], 3.3),
        ...q.dress?.vars,
      }}
    >
      <div className="show-built" style={{ zoom: 1 / smaller }}>
        <Print
          node={q.node}
          placement={q.still}
          src={src}
          lift={lift}
          flip={flip}
          sheet={sheet}
          animate={false}
          editable={false}
          dragging={false}
          arrival={undefined}
          comesUp={looked && !flat && q.foot?.frame !== 'pinned'}
          movie={movie}
          foot={q.foot}
          hands={hands}
          aged={aged}
          paper={paper.paper}
          postcard={paper.back === 'postcard'}
          {...q.card}
        />
      </div>
    </div>
  );
});

/**
 * On its way up or down only its shadow goes by how high it is, and that in so many steps: nobody can see one, and for
 * each the browser goes through the whole photo.
 */
const SHADES = 24;

/** How far a photo still is from its place, `k` of the way through coming down. */
function comeDown(q: Shown, k: number) {
  if (k <= 0) return { x: 0, y: 0, turn: 0, scale: 1, opacity: 0, lift: 0 };
  if (k >= 1) return { x: 0, y: 0, turn: 0, scale: 1, opacity: 1, lift: 0 };
  const ease = 1 - (1 - k) ** 3;
  const left = 1 - ease;
  const opacity = Math.min(1, k * 3.2);
  if (q.how === 'dealt') {
    return {
      x: q.side * left * 430,
      y: -left * 260,
      turn: q.side * left * 26,
      scale: 1 + left * 0.42,
      opacity,
      lift: left,
    };
  }
  if (q.how === 'dropped') {
    // It lands, bounces once, and lies still.
    const fall = k < 0.45 ? 1 - (k / 0.45) ** 2 : Math.sin(((k - 0.45) / 0.55) * Math.PI) * 0.16;
    return {
      x: 0,
      y: -fall * 210,
      turn: q.side * fall * 11,
      scale: 1 + fall * 0.6,
      opacity,
      lift: Math.min(1, fall * 1.4),
    };
  }
  if (q.how === 'popped') {
    const big = overshoot(k);
    return {
      x: 0,
      y: 0,
      turn: 0,
      scale: Math.max(0.01, big),
      opacity: Math.min(1, k * 6),
      lift: 0,
    };
  }
  return {
    x: 0,
    y: -left * 60,
    turn: q.side * left * 5,
    scale: 1 + (1 - overshoot(k) * 0.4 - ease * 0.6) * 0.3,
    opacity: Math.min(1, k * 2),
    lift: left,
  };
}
