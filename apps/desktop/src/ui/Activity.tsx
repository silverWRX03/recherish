import type { Favorite, FavoritePicture } from '@recherish/themes';
import { type CSSProperties, useId } from 'react';
import '../styles/levels.css';

/** The drawing that stands for an activity. */
export function Sign({ of }: { of: Favorite }) {
  const { set, sign } = of.drawings;
  const { strokes, fills } = set[sign] as Favorite['drawings']['set'][string];
  return (
    <svg className="sign" viewBox="0 0 400 400" aria-hidden="true">
      {strokes.map((d) => (
        <path key={d} d={d} />
      ))}
      {fills.map((d) => (
        <path key={d} d={d} className="sign-fill" />
      ))}
    </svg>
  );
}

/**
 * An activity on its own ground, about as the keepsake will draw it: whoever does it, else the jersey, else what
 * they play. It fills whatever it lies in.
 */
export function OnItsGround({ of }: { of: Favorite }) {
  const { shape } = of.runner;
  const name =
    shape.kind === 'thing' ? (shape.turns === 'swings' && shape.ends) || shape.picture : '';
  const jersey = of.drawings.set.jersey;
  const person = of.wears.skin ? of.pictures[name] : undefined;
  const picture = person ?? (jersey ? undefined : of.pictures[of.finish.picture ?? '']);
  return (
    <span className="ground" style={groundOf(of)}>
      {picture ? (
        <Picture of={picture} />
      ) : jersey ? (
        <Jersey strokes={jersey.strokes} colors={of.wears.team} />
      ) : (
        <Sign of={of} />
      )}
    </span>
  );
}

/** Its grass, its boards or its paper, as far as a small picture has to tell them apart. */
function groundOf({ ground }: Favorite): CSSProperties {
  const [light, dark] = ground.colors as [string, string];
  const background =
    ground.surface === 'grass'
      ? `repeating-linear-gradient(90deg, ${light} 0 34px, ${dark} 34px 68px)`
      : ground.surface === 'boards'
        ? `repeating-linear-gradient(0deg, ${light} 0 21px, ${dark} 21px 22.5px)`
        : ground.surface === 'squares'
          ? `repeating-conic-gradient(${light} 0 25%, ${dark} 0 50%) 0 0 / 56px 56px`
          : `linear-gradient(135deg, ${light}, ${dark})`;
  return { background, color: isLight(light) ? '#3a2a22' : '#fffaf3' };
}

function isLight(hex: string): boolean {
  const n = Number.parseInt(hex.slice(1, 7), 16);
  return (n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 > 165;
}

function Jersey({
  strokes,
  colors,
}: {
  strokes: readonly string[];
  colors: Favorite['wears']['team'];
}) {
  const [first, second] = colors ?? [];
  return (
    <svg className="jersey" viewBox="0 0 400 400" aria-hidden="true">
      {strokes.map((d, i) => (
        <path
          key={d}
          d={d}
          fill={i === 0 ? first?.[0] : 'none'}
          stroke={second?.[0]}
          strokeWidth={22}
        />
      ))}
    </svg>
  );
}

function Picture({ of }: { of: FavoritePicture }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const paint = (p: string | undefined) =>
    p === undefined ? 'none' : p.startsWith('#') ? p : `url(#${id}-${p})`;
  const [x, y, w, h] = of.box;
  return (
    <svg viewBox={`${x - 14} ${y - 14} ${w + 28} ${h + 28}`} aria-hidden="true">
      <defs>
        {Object.entries(of.blends).map(([name, b]) => {
          const stops = b.stops.map(([at, color]) => (
            <stop key={at} offset={at} stopColor={color} />
          ));
          return b.kind === 'round' ? (
            <radialGradient key={name} id={`${id}-${name}`} r="62%">
              {stops}
            </radialGradient>
          ) : (
            <linearGradient
              key={name}
              id={`${id}-${name}`}
              x2={b.kind === 'across' ? 1 : 0}
              y2={b.kind === 'across' ? 0 : 1}
            >
              {stops}
            </linearGradient>
          );
        })}
      </defs>
      {of.shapes.map((s, i) => (
        <path
          // biome-ignore lint/suspicious/noArrayIndexKey: a drawing's shapes never change places
          key={i}
          d={s.d}
          fill={paint(s.fill)}
          stroke={paint(s.stroke)}
          strokeWidth={s.width}
          strokeDasharray={s.dash?.join(' ')}
          opacity={s.opacity}
        />
      ))}
    </svg>
  );
}
