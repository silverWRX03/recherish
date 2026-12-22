import type { Dress } from '@recherish/schema';
import type { Favorite, FavoritePicture } from '@recherish/themes';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';

type Hair = NonNullable<Dress['hair']>;

/** How the one drawn looks. It is one child, whatever they play, so this is chosen once for all. */
export type Looks = Pick<Dress, 'skin' | 'hair' | 'figure'>;

/** What they love, made to look like them: the team's colors, what they wear, and how they look. */
export interface TheirsProps {
  /** Each favorite in the box that has something to choose, already dressed as it is now. */
  items: { sheet: Favorite; outfit: string | undefined }[];
  looks: Looks;
  onTeam: (id: string, colors: [string, string]) => void;
  onOutfit: (id: string, outfit: string) => void;
  onSkin: (skin: string | undefined) => void;
  onHair: (change: Hair) => void;
  onFigure: (figure: 'female' | 'male') => void;
}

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

export function Theirs(props: TheirsProps) {
  const { items, looks, onTeam, onOutfit, onSkin, onHair, onFigure } = props;
  if (!items.length) return null;
  const { skin, hair } = looks;
  // What it is now, chosen or not, is what the first of them shows.
  const worn = items.find((i) => i.sheet.wears.hair)?.sheet.wears.hair?.worn;
  const figure = items.find((i) => i.sheet.wears.figure)?.sheet.wears.figure;
  return (
    <fieldset className="menu-group">
      <legend className="menu-heading">Make it theirs</legend>
      {items.map(({ sheet, outfit }) => {
        const { team, outfits } = sheet.wears;
        return (
          <div key={sheet.id} className="theirs">
            <Preview sheet={sheet} />
            <div className="theirs-choices">
              {/* Always named: these colors are this sport's, and no other's. */}
              <p className="theirs-name">{sheet.name}</p>
              {team ? (
                <TeamColors
                  colors={[team[0][0] as string, team[1][0] as string]}
                  onChange={(colors) => onTeam(sheet.id, colors)}
                />
              ) : null}
              {outfits ? (
                <Words
                  label="Suit"
                  options={outfits.map((o) => [o.id, o.name] as const)}
                  now={outfit}
                  onPick={(id) => onOutfit(sheet.id, id)}
                />
              ) : null}
            </div>
          </div>
        );
      })}
      <div className="theirs-looks">
        {figure ? <Words label="Figure" options={FIGURES} now={figure} onPick={onFigure} /> : null}
        {worn ? (
          <>
            <Words label="Hair" options={WORN} now={worn} onPick={(w) => onHair({ worn: w })} />
            <Swatches
              label="Hair color"
              options={[['Paper', undefined], ...HAIR]}
              paper="#19122a"
              now={hair?.color}
              onPick={(color) => onHair({ color })}
            >
              <OtherColor value={hair?.color ?? '#19122a'} onPick={(color) => onHair({ color })} />
            </Swatches>
          </>
        ) : null}
        {items.some((i) => i.sheet.wears.skin) ? (
          <Swatches
            label="Skin"
            options={[['Paper', undefined], ...SKIN]}
            paper="#33284d"
            now={skin}
            onPick={onSkin}
          />
        ) : null}
      </div>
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
    <fieldset className="theirs-line" aria-label={label}>
      <span className="theirs-label">{label}</span>
      {options.map(([value, name]) => (
        <button
          key={value}
          type="button"
          role="menuitemradio"
          aria-checked={value === now}
          className="theirs-word"
          onClick={() => onPick(value)}
        >
          {name}
        </button>
      ))}
    </fieldset>
  );
}

/** A line of colors, one of them chosen; the one without a color is as it was cut from paper. */
function Swatches({
  label,
  options,
  paper,
  now,
  onPick,
  children,
}: {
  label: string;
  options: readonly (readonly [string, string | undefined])[];
  paper: string;
  now: string | undefined;
  onPick: (hex: string | undefined) => void;
  children?: ReactNode;
}) {
  return (
    <fieldset className="theirs-line" aria-label={label}>
      <span className="theirs-label">{label}</span>
      {options.map(([name, hex]) => (
        <button
          key={name}
          type="button"
          role="menuitemradio"
          aria-checked={now === hex}
          aria-label={name}
          title={name}
          className="swatch"
          style={{ background: hex ?? paper }}
          onClick={() => onPick(hex)}
        />
      ))}
      {children}
    </fieldset>
  );
}

/** Two colors to press; pressing one lays out the colors it could be. */
function TeamColors({
  colors,
  onChange,
}: {
  colors: [string, string];
  onChange: (colors: [string, string]) => void;
}) {
  const [open, setOpen] = useState<0 | 1 | null>(null);
  const pick = (hex: string) => {
    if (open === null) return;
    onChange(open === 0 ? [hex, colors[1]] : [colors[0], hex]);
  };
  return (
    <>
      <div className="theirs-line">
        <span className="theirs-label">Team colors</span>
        {([0, 1] as const).map((i) => (
          <button
            key={i}
            type="button"
            className="swatch swatch--big"
            aria-label={i === 0 ? 'First color' : 'Second color'}
            aria-expanded={open === i}
            style={{ background: colors[i] }}
            onClick={() => setOpen(open === i ? null : i)}
          />
        ))}
      </div>
      {open !== null ? (
        <div className="theirs-palette">
          {TEAM.map(([name, hex]) => (
            <button
              key={hex}
              type="button"
              className="swatch"
              aria-label={name}
              aria-pressed={colors[open] === hex}
              title={name}
              style={{ background: hex }}
              onClick={() => pick(hex)}
            />
          ))}
          <OtherColor value={colors[open]} onPick={pick} />
        </div>
      ) : null}
    </>
  );
}

/** Any other color at all. It counts once, when it has been chosen, not at every step on the way. */
function OtherColor({ value, onPick }: { value: string; onPick: (hex: string) => void }) {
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
    <label className="theirs-other">
      Other
      <input ref={input} key={value} type="color" defaultValue={value} />
    </label>
  );
}

/** Them, on their own ground, as the keepsake will draw them; a jersey, or what they
 * play for, when nobody is drawn. */
function Preview({ sheet }: { sheet: Favorite }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const { shape } = sheet.runner;
  const name =
    shape.kind === 'thing' ? (shape.turns === 'swings' && shape.ends) || shape.picture : '';
  const jersey = sheet.drawings.set.jersey;
  const picture = sheet.wears.skin
    ? sheet.pictures[name]
    : jersey
      ? undefined
      : sheet.pictures[sheet.finish.picture ?? ''];
  const [first, second] = sheet.wears.team ?? [];
  return (
    <div className="theirs-preview" style={{ background: sheet.ground.colors[0] }}>
      {picture ? (
        <SheetPicture picture={picture} id={id} />
      ) : jersey ? (
        <svg viewBox="0 0 400 400" aria-hidden="true">
          {jersey.strokes.map((d, i) => (
            <path
              key={d}
              d={d}
              fill={i === 0 ? first?.[0] : 'none'}
              stroke={second?.[0]}
              strokeWidth={22}
            />
          ))}
        </svg>
      ) : null}
    </div>
  );
}

function SheetPicture({ picture, id }: { picture: FavoritePicture; id: string }) {
  const paint = (p: string | undefined) =>
    p === undefined ? 'none' : p.startsWith('#') ? p : `url(#${id}-${p})`;
  const [x, y, w, h] = picture.box;
  return (
    <svg viewBox={`${x - 14} ${y - 14} ${w + 28} ${h + 28}`} aria-hidden="true">
      <defs>
        {Object.entries(picture.blends).map(([name, b]) => {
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
      {picture.shapes.map((s, i) => (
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
