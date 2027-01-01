import type { Plays } from '@recherish/keepsake';
import { once } from '@recherish/table';
import type { Favorite } from '@recherish/themes';
import { useCallback, useState } from 'react';
import type { SavedAs } from '../app/saving.ts';
import { useApp } from '../app/store.ts';
import { Gear, GearEnd, type ToRead } from './Gear.tsx';
import { HowLong, type Length } from './HowLong.tsx';
import { Sign } from './Loves.tsx';
import { lookPicture } from './lookPicture.ts';
import { Popover, twice } from './Popover.tsx';
import { type InIt, ShareCards } from './ShareCards.tsx';

interface TopBarProps {
  onBoxes: () => void;
  onChoosePhotos: () => void;
  onChooseFolder: () => void;
  /** `keep`: the story goes round and round, for a party. */
  onWatch: (keep?: boolean) => void;
  canWatch: boolean;
  /** There are photos, but none to tell of: what to do about it, for whoever presses Watch all the same. */
  whyNot?: string | undefined;
  /** Makes the TV video, or saves the keepsake folder. In a browser there is nowhere to put either. */
  onSave?: ((as: SavedAs, plays?: Plays) => void) | undefined;
  /** One is being saved now. */
  saving: boolean;
  /** How much of a very full box is in its keepsake. */
  inIt: () => InIt | null;
  /** Offered once there are enough photos to spell the name, or the words that stand there instead. */
  spell?: { word: string; name: boolean; on: boolean; toggle: () => void } | undefined;
  /** The way to what stands in the middle of the keepsake. Offered once there are photos. */
  onWords?: (() => void) | undefined;
  /** The way to what the keepsake opens with. Offered where a line draws it. */
  onOpening?: (() => void) | undefined;
  /** The keepsake's look: what Watch shows. */
  look?: Look | undefined;
  /** How long the story is to be. Offered once there are photos. */
  length?: Length | undefined;
  /** Through the photos with a moment of their own, one after another. */
  onLook?: (() => void) | undefined;
  /** There are songs to pick from. */
  songs: boolean;
  /** The small sounds under the music. Offered where the story has something to hear. */
  small?: { on: boolean; toggle: () => void } | undefined;
  /** What they love: the keepsake is drawn by it. Offered once there are photos. */
  loves?: Loves | undefined;
  /** Puts a sheet of paper on the table: to read, or to pick what they love or songs from. */
  onRead: (sheet: SheetOnTable) => void;
}

export type SheetOnTable = ToRead | 'songs' | 'loves' | 'theirs';

interface Loves {
  chosen: Favorite | undefined;
  /** It has a team, or someone drawn: they can be made to look like themselves. */
  dressed: boolean;
}

interface Look {
  current: string;
  options: { id: string; name: string }[];
  choose: (id: string) => void;
}

/**
 * The only bar: Boxes · Add Photos · Undo/Redo · Watch · Save & Share, plus one quiet gear. That is all
 * five (AGENTS.md): there will never be another. The arrow is a part of Watch: the other way to watch.
 */
export function TopBar(props: TopBarProps) {
  const { past, future, undo, redo, setProblem } = useApp();
  const [addOpen, setAddOpen] = useState(false);
  const [waysOpen, setWaysOpen] = useState(false);
  const closeWays = useCallback(() => setWaysOpen(false), []);
  const watch = (keep: boolean) => {
    setWaysOpen(false);
    props.onWatch(keep);
  };
  const [shareOpen, setShareOpen] = useState(false);
  const closeShare = useCallback(() => setShareOpen(false), []);
  const { onSave, canWatch } = props;
  /** As quiet as if it couldn't be pressed, but pressed all the same it says why. */
  const asleep = (can: boolean) =>
    props.whyNot ? { 'aria-disabled': !can } : ({ disabled: !can } as const);
  const orWhyNot = (then: () => void) => () => {
    if (canWatch) then();
    else if (props.whyNot) setProblem(props.whyNot);
  };
  const saveAs = (as: SavedAs, plays?: Plays) => {
    setShareOpen(false);
    onSave?.(as, plays);
  };

  return (
    <header className="topbar">
      <nav className="topbar-bar" aria-label="Main">
        <button type="button" className="bar-button" onClick={props.onBoxes}>
          <Icon d="M10 4 4 10l6 6" /> Boxes
        </button>
        <Popover
          open={addOpen}
          onClose={() => setAddOpen(false)}
          trigger={
            <button
              type="button"
              className="bar-button"
              aria-expanded={addOpen}
              onClick={(e) => setAddOpen((v) => !v || twice(e))}
            >
              <Icon d="M10 4v12M4 10h12" /> Add Photos
            </button>
          }
        >
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              setAddOpen(false);
              props.onChoosePhotos();
            }}
          >
            Choose photos
          </button>
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              setAddOpen(false);
              props.onChooseFolder();
            }}
          >
            Choose a folder
          </button>
        </Popover>
        <span className="bar-group">
          <button
            type="button"
            className="bar-button"
            disabled={!past.length}
            onClick={once(undo)}
            title={past.at(-1)?.label}
          >
            <Icon d="M7 6 3 10l4 4M3 10h9a5 5 0 0 1 0 10" /> Undo
          </button>
          <button
            type="button"
            className="bar-button"
            disabled={!future.length}
            onClick={once(redo)}
            title={future.at(-1)?.label}
          >
            Redo <Icon d="m13 6 4 4-4 4M17 10H8a5 5 0 0 0 0 10" />
          </button>
        </span>
        <span className="bar-split">
          <button
            type="button"
            className="bar-watch"
            {...asleep(canWatch)}
            onClick={orWhyNot(() => watch(false))}
          >
            <Icon d="M7 5v10l8-5z" fill /> Watch
          </button>
          <Popover
            open={waysOpen}
            onClose={closeWays}
            align="right"
            trigger={
              <button
                type="button"
                className="bar-watch bar-ways"
                aria-label="More"
                disabled={!canWatch}
                aria-expanded={waysOpen}
                onClick={(e) => setWaysOpen((v) => !v || twice(e))}
              >
                <Icon d="m6 8 4 4 4-4" />
              </button>
            }
          >
            <button type="button" className="menu-item" onClick={() => watch(false)}>
              Watch
            </button>
            <button type="button" className="menu-item" onClick={() => watch(true)}>
              Keep playing
            </button>
          </Popover>
        </span>
        {onSave ? (
          <Popover
            open={shareOpen}
            onClose={closeShare}
            align="share"
            trigger={
              <button
                type="button"
                className="bar-button"
                disabled={!canWatch || props.saving}
                aria-expanded={shareOpen}
                onClick={(e) => setShareOpen((v) => !v || twice(e))}
              >
                <Icon d="M10 3v9M6 8.5l4 4 4-4M4 16.5h12" /> Save & Share
              </button>
            }
          >
            <ShareCards
              inIt={props.inIt}
              onVideo={(plays) => saveAs('video', plays)}
              onFolder={() => saveAs('folder')}
            />
          </Popover>
        ) : null}
      </nav>
      <LookAndSongs
        spell={props.spell}
        onWords={props.onWords}
        onOpening={props.onOpening}
        look={props.look}
        length={props.length}
        onLook={props.onLook}
        songs={props.songs}
        small={props.small}
        loves={props.loves}
        onRead={props.onRead}
      />
    </header>
  );
}

/** What hangs from the gear at the table: how the keepsake looks and sounds, and then what hangs from any gear. */
function LookAndSongs({
  spell,
  onWords,
  onOpening,
  look,
  length,
  onLook,
  songs,
  small,
  loves,
  onRead,
}: Pick<
  TopBarProps,
  | 'spell'
  | 'onWords'
  | 'onOpening'
  | 'look'
  | 'length'
  | 'onLook'
  | 'songs'
  | 'small'
  | 'loves'
  | 'onRead'
>) {
  const { light, setLight } = useApp();
  return (
    // It begins with the words on it, for whoever says them, and "settings" is what others look for.
    <Gear words="Look & songs" name="Look & songs, settings">
      {(close) => (
        <>
          <button
            type="button"
            role="menuitemcheckbox"
            aria-checked={light === 'lamp'}
            className="menu-item"
            onClick={() => setLight(light === 'lamp' ? 'day' : 'lamp')}
          >
            {light === 'lamp' ? 'Daylight' : 'Lamp light'}
          </button>
          {spell ? (
            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={spell.on}
              className="menu-item menu-item--check"
              onClick={() => {
                close();
                spell.toggle();
              }}
            >
              {!spell.word.includes(' ')
                ? `Spell ${spell.word}`
                : spell.name
                  ? 'Spell their names'
                  : 'Spell the words'}
            </button>
          ) : null}
          {onOpening ? (
            <button
              type="button"
              className="menu-item"
              onClick={() => {
                close();
                onOpening();
              }}
            >
              Words at the start
            </button>
          ) : null}
          {onWords ? (
            <button
              type="button"
              className="menu-item"
              onClick={() => {
                close();
                onWords();
              }}
            >
              Words in the middle
            </button>
          ) : null}
          {loves ? (
            <LovesItems
              loves={loves}
              go={(sheet) => {
                close();
                onRead(sheet);
              }}
            />
          ) : null}
          {look ? (
            <fieldset className="menu-group">
              <legend className="menu-heading">Look</legend>
              {look.options.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={o.id === look.current}
                  className="menu-item menu-item--radio menu-item--look"
                  data-look={o.id}
                  onClick={() => {
                    close();
                    look.choose(o.id);
                  }}
                >
                  {o.name}
                  {lookPicture(o.id) ? (
                    <img className="menu-look" src={lookPicture(o.id)} alt="" />
                  ) : null}
                </button>
              ))}
            </fieldset>
          ) : null}
          {length ? <HowLong length={length} /> : null}
          {onLook ? (
            <fieldset className="menu-group">
              <legend className="menu-heading">Photos it shows</legend>
              <button
                type="button"
                className="menu-item"
                onClick={() => {
                  close();
                  onLook();
                }}
              >
                Look through
              </button>
            </fieldset>
          ) : null}
          {songs || small ? (
            <fieldset className="menu-group">
              <legend className="menu-heading">{songs ? 'Music' : 'Sounds'}</legend>
              {songs ? (
                <button
                  type="button"
                  className="menu-item"
                  onClick={() => {
                    close();
                    onRead('songs');
                  }}
                >
                  Choose songs
                </button>
              ) : null}
              {small ? (
                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={small.on}
                  className="menu-item menu-item--check"
                  onClick={small.toggle}
                >
                  Small sounds
                </button>
              ) : null}
            </fieldset>
          ) : null}
          <GearEnd close={close} onRead={onRead} />
        </>
      )}
    </Gear>
  );
}

/** What the keepsake is built around: the way to the sheet everything is on. */
function LovesItems({ loves, go }: { loves: Loves; go: (sheet: SheetOnTable) => void }) {
  const { chosen, dressed } = loves;
  return (
    <fieldset className="menu-group">
      <legend className="menu-heading">What they love</legend>
      {chosen ? (
        <button
          type="button"
          className="menu-item menu-item--loved"
          aria-label={`Change what they love, now ${chosen.name}`}
          onClick={() => go('loves')}
        >
          <Sign of={chosen} />
          {chosen.name}
          <span>Change</span>
        </button>
      ) : (
        <button type="button" className="menu-item" onClick={() => go('loves')}>
          Choose what they love
        </button>
      )}
      {dressed ? (
        <button type="button" className="menu-item" onClick={() => go('theirs')}>
          Make it theirs
        </button>
      ) : null}
    </fieldset>
  );
}

function Icon({ d, fill = false }: { d: string; fill?: boolean }) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" className="icon">
      <path
        d={d}
        fill={fill ? 'currentColor' : 'none'}
        stroke={fill ? 'none' : 'currentColor'}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
