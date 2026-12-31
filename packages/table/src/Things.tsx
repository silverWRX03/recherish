/** Draws what else lies on the table (`things.ts`). Nothing of it can be pressed, or is told to a screen reader. */
import { type Bounds, type Placement, placementBounds, unionBounds } from '@recherish/engine';
import { memo, useMemo, useRef } from 'react';
import { isFree, THING_SIZE, type Thing, type ThingKind, thingsOn } from './things.ts';

const svg = (kind: ThingKind, inside: string) => {
  const { width, height } = THING_SIZE[kind];
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${inside}</svg>`)}`;
};

/** A plain pencil: six sides, three of them seen, sharpened with a knife more than once, and its rubber worn. */
const PENCIL = svg(
  'pencil',
  `<defs><linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0cf9d"/><stop offset=".5" stop-color="#dcb179"/><stop offset="1" stop-color="#a97c48"/></linearGradient>
<linearGradient id="m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9dfc6"/><stop offset=".3" stop-color="#c9b88f"/><stop offset=".62" stop-color="#8d7a50"/><stop offset="1" stop-color="#5f4f30"/></linearGradient>
<linearGradient id="r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d79a8d"/><stop offset=".55" stop-color="#bd7768"/><stop offset="1" stop-color="#8a4f43"/></linearGradient></defs>
<path d="M5 11.4 52 3h314v16H52z" fill="none"/>
<path d="M52 3 7 10.2q-3 1 0 1.9L52 19q5-4 1-8 4-4-1-8z" fill="url(#w)"/>
<path d="M19 8.3 7 10.2q-3 1 0 1.9l12 1.8q2-2.8 0-5.6z" fill="#3c3a3a"/><path d="M8 10.4l10-1.5" stroke="#8b8988" stroke-width=".8"/>
<path d="M24 8.5l22-3.4M27 13l19 2.6M30 10.6h17" stroke="#8a6234" stroke-opacity=".35" stroke-width=".7"/>
<path d="M52 3h326v4.8H53.2Q55 5.6 52 3z" fill="#e2b04c"/><path d="M53.2 7.8H378v6H54q3-2.6-.8-6z" fill="#cb9436"/><path d="M54 13.8h324V19H52q4-2.4 2-5.2z" fill="#94681f"/>
<path d="M56 4.2h320" stroke="#fbe3a4" stroke-opacity=".75" stroke-width="1"/>
<path d="M118 9.6h3m190 6h6m-160-9 5 .6m86 3h2.4" stroke="#6d4a14" stroke-opacity=".6" stroke-width="1.1" stroke-linecap="round"/>
<path d="M378 2.6h30v16.8h-30z" fill="url(#m)"/><path d="M383 2.6v16.8M387 2.6v16.8M399 2.6v16.8M403 2.6v16.8" stroke="#463a22" stroke-opacity=".55" stroke-width="1.1"/>
<path d="M408 3.4h19q8 1.6 8.4 7.4-.6 6.6-9 7.8H408z" fill="url(#r)"/><path d="M428 5q5 2 5 6t-4 6" fill="none" stroke="#6b5a55" stroke-opacity=".45" stroke-width="2.4"/>`,
);

/** The ring a mug has left: darker at its edge, thicker where the coffee ran together, open where the foot stood dry. */
const RING = svg(
  'ring',
  `<defs><filter id="u" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="3" seed="4"/><feDisplacementMap in="SourceGraphic" scale="5"/><feGaussianBlur stdDeviation=".7"/></filter></defs>
<g fill="none" stroke="#3b1c08" filter="url(#u)" stroke-linecap="round"><path d="M176 48A92 92 0 1 0 192 128" stroke-opacity=".17" stroke-width="7"/>
<path d="M172 43A95 95 0 1 0 195 131" stroke-opacity=".34" stroke-width="1.7"/><path d="M168 54A85 85 0 1 0 185 126" stroke-opacity=".22" stroke-width="1.2"/>
<path d="M24 58A92 92 0 0 0 38 168" stroke-opacity=".2" stroke-width="8.5"/><path d="M183 66q5 10 7 21" stroke-opacity=".1" stroke-width="5"/><path d="M121 195l4 3" stroke-opacity=".3" stroke-width="5"/></g>`,
);

/** A rubber band that has come off a pile, and lies in a loop and a half. */
const BAND = svg(
  'band',
  `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><g id="b"><path d="M22 58C8 30 46 6 88 12s88 8 92 36-34 42-70 34S62 44 84 34s62 2 60 24-54 36-86 28-28-14-36-28z" stroke="#2a1306" stroke-opacity=".34" stroke-width="6" transform="translate(1.6 3)"/></g>
<path d="M22 58C8 30 46 6 88 12s88 8 92 36-34 42-70 34S62 44 84 34s62 2 60 24-54 36-86 28-28-14-36-28z" stroke="#8c4a30" stroke-width="5.4"/>
<path d="M22 58C8 30 46 6 88 12s88 8 92 36-34 42-70 34S62 44 84 34s62 2 60 24-54 36-86 28-28-14-36-28z" stroke="#c27a58" stroke-width="2.6" transform="translate(-.5 -.8)"/>
<path d="M30 34C44 14 68 11 92 14" stroke="#e8b294" stroke-width="1.1"/></g>`,
);

const CLIP = svg(
  'clip',
  `<g transform="translate(1.5 0) scale(1.62 1.72)" fill="none" stroke-linecap="round"><path d="M14 9V6.6a5 5 0 0 0-10 0V36a3.4 3.4 0 0 0 6.8 0V12" stroke="#1d0d03" stroke-opacity=".42" stroke-width="1.9" transform="translate(.9 1.3)"/>
<path d="M14 9V37a5 5 0 0 1-10 0V6.6a4 4 0 0 1 7.6 0V36a2.2 2.2 0 0 1-4.6 0V12" stroke="#1d0d03" stroke-opacity=".3" stroke-width="1.7" transform="translate(.9 1.3)"/>
<path d="M14 9V37a5 5 0 0 1-10 0V6.6a4 4 0 0 1 7.6 0V36a2.2 2.2 0 0 1-4.6 0V12" stroke="#777e85" stroke-width="1.6"/><path d="M13.8 9V37a4.8 4.8 0 0 1-9.6 0V6.6" stroke="#eef1f3" stroke-width=".7"/></g>`,
);
const PICTURE: Record<ThingKind, string> = { pencil: PENCIL, ring: RING, band: BAND, clip: CLIP };

export const Things = memo(function Things({
  placements,
  seed,
  movingId,
  carried,
}: {
  placements: ReadonlyMap<string, Placement>;
  seed: number;
  /** What is in the hand, and what comes along: they make way for it before it lies on them. */
  movingId?: string | null | undefined;
  carried?: ReadonlySet<string> | undefined;
}) {
  const lain = useRef<readonly Thing[]>([]);
  const { things, hidden } = useMemo(() => {
    const still: Bounds[] = [];
    const moving: Bounds[] = [];
    for (const [id, p] of placements)
      (id === movingId || carried?.has(id) ? moving : still).push(placementBounds(p));
    // While something is carried nothing finds itself another place: that would be one more thing that moves.
    if (moving.length) {
      const all = [...still, ...moving];
      return {
        things: lain.current,
        hidden: new Set(lain.current.filter((t) => !isFree(t, all, 0.35))),
      };
    }
    const all = unionBounds(still);
    lain.current = all ? thingsOn(still, all, seed, lain.current) : [];
    return { things: lain.current, hidden: new Set<Thing>() };
  }, [placements, seed, movingId, carried]);

  return things.map((t) => {
    const { width, height } = THING_SIZE[t.kind];
    return (
      <img
        // One that finds another place fades in there, and doesn't slide across the table by itself.
        key={`${t.kind}:${t.x.toFixed(0)}:${t.y.toFixed(0)}`}
        className={`table-thing table-thing--${t.kind}${hidden.has(t) ? ' table-thing--away' : ''}`}
        src={PICTURE[t.kind]}
        alt=""
        draggable={false}
        style={{
          width,
          height,
          transform: `translate(${t.x - width / 2}px, ${t.y - height / 2}px) rotate(${t.rotationDeg}deg)`,
        }}
      />
    );
  });
});
