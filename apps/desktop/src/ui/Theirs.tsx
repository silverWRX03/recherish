import type { Dress } from '@recherish/schema';
import { FAVORITE_GROUPS, type Favorite } from '@recherish/themes';
import { type ReactNode, useEffect, useRef } from 'react';
import { dressUp } from '../app/levels.ts';
import { change } from '../app/store.ts';

/** What is played for a team. A guitar has colors too, but no team. */
const PLAYED: ReadonlySet<string> = new Set(
  FAVORITE_GROUPS.find((g) => g.id === 'sports')?.favorites.map((f) => f.id),
);

const TEAM: readonly (readonly [string, string])[] = [
  ['Red', '#c8202f'],
  ['Maroon', '#7a1f2b'],
  ['Orange', '#f07d1f'],
  ['Gold', '#f4b92e'],
  ['Yellow', '#ffe14d'],
  ['Green', '#1f8a4c'],
  ['Dark green', '#14532d'],
  ['Teal', '#0f8b8d'],
  ['Light blue', '#5aa9e6'],
  ['Blue', '#1f4fbf'],
  ['Navy', '#14284a'],
  ['Purple', '#5b2a91'],
  ['Pink', '#ec5f93'],
  ['Gray', '#9aa3ad'],
  ['Black', '#1b1d22'],
  ['White', '#ffffff'],
];

const SKIN: readonly (readonly [string, string])[] = [
  ['Very light', '#fbe0cf'],
  ['Light', '#f3cba9'],
  ['Light tan', '#e3ab80'],
  ['Tan', '#cb8f5f'],
  ['Light brown', '#a9693f'],
  ['Brown', '#8a4f2c'],
  ['Dark brown', '#643720'],
  ['Very dark', '#42251a'],
];

const HAIR: readonly (readonly [string, string])[] = [
  ['Black', '#1d1a1c'],
  ['Dark brown', '#3f281b'],
  ['Brown', '#6a4326'],
  ['Light brown', '#96683c'],
  ['Dark blonde', '#b98d4f'],
  ['Blonde', '#dcb76c'],
  ['Red', '#a8431f'],
  ['Gray', '#a5a8ad'],
];

/** Hair as it is cut from paper, where nobody has chosen a color. */
const PAPER_HAIR = '#19122a';

const WORN = [
  ['short', 'Short'],
  ['medium', 'Medium'],
  ['long', 'Long'],
  ['up', 'Up'],
] as const;

const FIGURES = [
  ['female', 'Female'],
  ['male', 'Male'],
] as const;

/** An activity's two colors: all there are to pick from, at once. */
export function Colors({
  of,
  onPick,
  children,
}: {
  /** As it is dressed now. */
  of: Favorite;
  onPick: (colors: [string, string]) => void;
  children?: ReactNode;
}) {
  const { team } = of.wears;
  if (!team) return null;
  const now: [string, string] = [team[0][0] as string, team[1][0] as string];
  return (
    <fieldset className="card-row">
      <legend>{PLAYED.has(of.id) ? 'Team colors' : 'Colors'}</legend>
      {(['First', 'Second'] as const).map((label, i) => (
        <Swatches
          key={label}
          label={label}
          says={`${label} color`}
          options={TEAM}
          now={now[i]}
          onPick={(hex) => hex && onPick(i === 0 ? [hex, now[1]] : [now[0], hex])}
        >
          <OtherColor
            value={now[i] as string}
            beside={TEAM}
            onPick={(hex) => onPick(i === 0 ? [hex, now[1]] : [now[0], hex])}
          />
        </Swatches>
      ))}
      {children}
    </fieldset>
  );
}

/** How the one drawn looks. It is one child, whatever they play, so this is chosen once for all of it. */
export function Looks({ of, dress }: { of: Favorite; dress: Dress | undefined }) {
  const { figure, hair, skin } = of.wears;
  if (!figure && !hair && !skin) return null;
  const dressed = (label: string, to: (dress: Dress) => Dress) =>
    change(label, (draft) => dressUp(draft, to));
  const onHair = (to: NonNullable<Dress['hair']>) =>
    dressed('Choose hair', (d) => ({ ...d, hair: { ...d.hair, ...to } }));
  return (
    <fieldset className="card-row">
      <legend>How they look</legend>
      {figure ? (
        <Words
          label="Figure"
          options={FIGURES}
          now={figure}
          onPick={(to) => dressed('Choose a figure', (d) => ({ ...d, figure: to }))}
        />
      ) : null}
      {hair ? (
        <>
          <Words label="Hair" options={WORN} now={hair.worn} onPick={(worn) => onHair({ worn })} />
          <Swatches
            label="Hair color"
            options={[['Paper', undefined], ...HAIR]}
            paper={PAPER_HAIR}
            now={dress?.hair?.color}
            onPick={(color) => onHair({ color })}
          >
            <OtherColor
              value={dress?.hair?.color ?? PAPER_HAIR}
              beside={[['Paper', PAPER_HAIR], ...HAIR]}
              onPick={(color) => onHair({ color })}
            />
          </Swatches>
        </>
      ) : null}
      {skin ? (
        <Swatches
          label="Skin"
          options={[['Paper', undefined], ...SKIN]}
          paper="#33284d"
          now={dress?.skin}
          onPick={(hex) => dressed('Choose skin', (d) => ({ ...d, skin: hex }))}
        />
      ) : null}
    </fieldset>
  );
}

/** A line of words, one of them chosen. */
function Words<T extends string>({
  label,
  options,
  now,
  onPick,
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  now: T | undefined;
  onPick: (value: T) => void;
}) {
  return (
    <fieldset className="card-line" aria-label={label}>
      <span className="card-label">{label}</span>
      <span className="card-choices">
        {options.map(([value, name]) => (
          <button
            key={value}
            type="button"
            aria-pressed={value === now}
            className={`chip ${value === now ? 'chip--on' : ''}`}
            onClick={() => value === now || onPick(value)}
          >
            {name}
          </button>
        ))}
      </span>
    </fieldset>
  );
}

/** A line of colors, one of them chosen; the one without a color is as it was cut from paper. */
function Swatches({
  label,
  says = label,
  options,
  paper,
  now,
  onPick,
  children,
}: {
  label: string;
  /** What the line is called to whoever can't see what is above it. */
  says?: string;
  options: readonly (readonly [string, string | undefined])[];
  paper?: string;
  now: string | undefined;
  onPick: (hex: string | undefined) => void;
  children?: ReactNode;
}) {
  return (
    <fieldset className="card-line" aria-label={says}>
      <span className="card-label">{label}</span>
      <span className="card-choices">
        {options.map(([name, hex]) => (
          <button
            key={name}
            type="button"
            aria-pressed={now === hex}
            aria-label={name}
            title={name}
            className="swatch"
            style={{ background: hex ?? paper }}
            onClick={() => now === hex || onPick(hex)}
          />
        ))}
        {children}
      </span>
    </fieldset>
  );
}

/**
 * Any other color at all. It counts once, when it has been chosen, not at every step on the way. The one it has now is
 * on it, when it is none of those beside it.
 */
function OtherColor({
  value,
  beside,
  onPick,
}: {
  value: string;
  beside: readonly (readonly [string, string | undefined])[];
  onPick: (hex: string) => void;
}) {
  const own = !beside.some(([, hex]) => hex === value);
  const input = useRef<HTMLInputElement>(null);
  const latest = useRef(onPick);
  latest.current = onPick;
  useEffect(() => {
    const e = input.current;
    if (!e) return;
    const done = () => latest.current(e.value.toLowerCase());
    e.addEventListener('change', done);
    return () => e.removeEventListener('change', done);
  }, []);
  return (
    <label className="other-color">
      {own ? <span className="swatch swatch--own" style={{ background: value }} /> : null}
      Other
      <input ref={input} key={value} type="color" defaultValue={value} />
    </label>
  );
}
