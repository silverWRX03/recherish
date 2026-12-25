import type { Plays } from '@recherish/keepsake';
import { once } from '@recherish/table';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SavedAs } from '../app/saving.ts';
import { keptOnPC } from '../app/storage.ts';
import { useApp } from '../app/store.ts';
import { Advanced } from './Advanced.tsx';
import { type InIt, ShareCards } from './ShareCards.tsx';
import { Theirs, type TheirsProps } from './Theirs.tsx';

interface TopBarProps {
  onBoxes: () => void;
  onChoosePhotos: () => void;
  onChooseFolder: () => void;
  /** `keep`: the story goes round and round, for a party. */
  onWatch: (keep?: boolean) => void;
  canWatch: boolean;
  /** Makes the TV video, or saves the keepsake folder. In a browser there is nowhere to put either. */
  onSave?: ((as: SavedAs, plays?: Plays) => void) | undefined;
  /** One is being saved now. */
  saving: boolean;
  /** How much of a very full box is in its keepsake. */
  inIt: () => InIt | null;
  /** Offered once there are enough photos to spell the name. */
  spell?: { word: string; on: boolean; toggle: () => void } | undefined;
  /** The keepsake's look: what Watch shows. */
  look?: Look | undefined;
  /** There are songs to pick from. */
  songs: boolean;
  /** What they love: the keepsake is drawn by it, all of it or part by part. */
  loves?: Loves | undefined;
  /** How what they love is dressed: team colors, figure, hair and skin. */
  theirs?: TheirsProps | undefined;
  /** Puts a sheet of paper on the table: to read, or to pick songs from. */
  onRead: (sheet: ToRead) => void;
}

/** What there is to read: how to get the photos here, who made this, and the songs. */
export type ToRead = 'photos' | 'about' | 'songs';

interface Loves {
  current: string | undefined;
  /** Each favorite, with the drawing that stands for it: outlines in a 400 by 400 box. */
  options: { id: string; name: string; sign: { strokes: string[]; fills: string[] } }[];
  choose: (id: string | undefined) => void;
  /** Each part of the life, and its own choice when it has one. */
  parts: { id: string; title: string; own: string | undefined }[];
  choosePart: (chapterId: string, id: string | undefined) => void;
}

interface Look {
  current: string;
  options: { id: string; name: string }[];
  choose: (id: string) => void;
}

/** The second press of a double-click: what the first has opened stays open. */
const twice = (e: React.MouseEvent) => e.detail === 2;

/**
 * The only bar: Boxes · Add Photos · Undo/Redo · Watch · Save & Share, plus one quiet gear. That is all
 * five (AGENTS.md): there will never be another. The arrow is a part of Watch: the other way to watch.
 */
export function TopBar(props: TopBarProps) {
  const { past, future, undo, redo } = useApp();
  const [addOpen, setAddOpen] = useState(false);
  const [waysOpen, setWaysOpen] = useState(false);
  const closeWays = useCallback(() => setWaysOpen(false), []);
  const watch = (keep: boolean) => {
    setWaysOpen(false);
    props.onWatch(keep);
  };
  const [shareOpen, setShareOpen] = useState(false);
  const closeShare = useCallback(() => setShareOpen(false), []);
  const { onSave } = props;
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
            disabled={!props.canWatch}
            onClick={() => watch(false)}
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
                disabled={!props.canWatch}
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
                disabled={!props.canWatch || props.saving}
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
      <Gear
        spell={props.spell}
        look={props.look}
        songs={props.songs}
        loves={props.loves}
        theirs={props.theirs}
        onRead={props.onRead}
      />
    </header>
  );
}

function Gear({
  spell,
  look,
  songs,
  loves,
  theirs,
  onRead,
}: Pick<TopBarProps, 'spell' | 'look' | 'songs' | 'loves' | 'theirs' | 'onRead'>) {
  const { light, setLight } = useApp();
  const [open, setOpen] = useState(false);
  const read = (sheet: ToRead) => {
    setOpen(false);
    onRead(sheet);
  };
  return (
    <div className="gear">
      <Popover
        open={open}
        onClose={() => setOpen(false)}
        align="right"
        trigger={
          <button
            type="button"
            className="gear-button"
            // It begins with the words on it, for whoever says them, and "settings" is what others look for.
            aria-label="Look & songs, settings"
            aria-expanded={open}
            onClick={(e) => setOpen((v) => !v || twice(e))}
          >
            <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
              <path
                fill="currentColor"
                d="M11.3 1.5h-2.6l-.4 2.2a6.5 6.5 0 0 0-1.6.9l-2.1-.8-1.3 2.3 1.7 1.4a6.6 6.6 0 0 0 0 1.9l-1.7 1.4 1.3 2.3 2.1-.8c.5.4 1 .7 1.6.9l.4 2.2h2.6l.4-2.2c.6-.2 1.1-.5 1.6-.9l2.1.8 1.3-2.3-1.7-1.4a6.6 6.6 0 0 0 0-1.9l1.7-1.4-1.3-2.3-2.1.8a6.5 6.5 0 0 0-1.6-.9zM10 7a3 3 0 1 1 0 6 3 3 0 0 1 0-6z"
              />
            </svg>
            <span className="gear-word">Look & songs</span>
          </button>
        }
      >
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
              setOpen(false);
              spell.toggle();
            }}
          >
            {spell.word.includes(' ') ? 'Spell their names' : `Spell ${spell.word}`}
          </button>
        ) : null}
        {loves ? <LovesChoice loves={loves} /> : null}
        {theirs ? <Theirs {...theirs} /> : null}
        {look ? (
          <fieldset className="menu-group">
            <legend className="menu-heading">Look</legend>
            {look.options.map((o) => (
              <button
                key={o.id}
                type="button"
                role="menuitemradio"
                aria-checked={o.id === look.current}
                className="menu-item menu-item--radio"
                onClick={() => {
                  setOpen(false);
                  look.choose(o.id);
                }}
              >
                {o.name}
              </button>
            ))}
          </fieldset>
        ) : null}
        {songs ? (
          <fieldset className="menu-group">
            <legend className="menu-heading">Music</legend>
            <button type="button" className="menu-item" onClick={() => read('songs')}>
              Choose songs
            </button>
          </fieldset>
        ) : null}
        <fieldset className="menu-group" aria-label="To read">
          <button type="button" className="menu-item" onClick={() => read('photos')}>
            Getting your photos
          </button>
          <button type="button" className="menu-item" onClick={() => read('about')}>
            About
          </button>
        </fieldset>
        {keptOnPC ? <Advanced /> : null}
      </Popover>
    </div>
  );
}

/** What the keepsake is built around: one favorite for the whole story, or one for each part. */
function LovesChoice({ loves }: { loves: Loves }) {
  const [byPart, setByPart] = useState(loves.parts.some((p) => p.own !== undefined));
  const choices = [{ id: undefined, name: 'None', sign: undefined }, ...loves.options];
  return (
    <fieldset className="menu-group">
      <legend className="menu-heading">What they love</legend>
      <div className="menu-loves">
        {choices.map((o) => (
          <button
            key={o.id ?? 'none'}
            type="button"
            role="menuitemradio"
            aria-checked={o.id === loves.current}
            className="menu-love"
            // The menu stays open: what they love may have a team, or someone to make look like them.
            onClick={() => loves.choose(o.id)}
          >
            {o.sign ? (
              <svg className="menu-sign" viewBox="0 0 400 400" aria-hidden="true">
                {o.sign.strokes.map((d) => (
                  <path key={d} d={d} />
                ))}
                {o.sign.fills.map((d) => (
                  <path key={d} d={d} className="menu-sign-fill" />
                ))}
              </svg>
            ) : null}
            {o.name}
          </button>
        ))}
      </div>
      {loves.current !== undefined && loves.parts.length > 1 ? (
        <button
          type="button"
          className="menu-item menu-item--more"
          aria-expanded={byPart}
          onClick={() => setByPart((v) => !v)}
        >
          Each part
        </button>
      ) : null}
      {loves.current !== undefined && byPart
        ? loves.parts.map((p) => (
            <label key={p.id} className="menu-part">
              <span>{p.title}</span>
              <select
                value={p.own ?? ''}
                onChange={(e) => loves.choosePart(p.id, e.target.value || undefined)}
              >
                <option value="">Same</option>
                {loves.options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </label>
          ))
        : null}
    </fieldset>
  );
}

function Popover({
  open,
  onClose,
  trigger,
  children,
  align = 'left',
}: {
  open: boolean;
  onClose: () => void;
  trigger: React.ReactNode;
  children: React.ReactNode;
  align?: 'left' | 'right' | 'share';
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    // Before the table hears of the key: a photo in the hand stays there, and only the menu goes.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      if (ref.current?.contains(document.activeElement))
        ref.current.querySelector('button')?.focus();
      onClose();
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey, { capture: true });
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey, { capture: true });
    };
  }, [open, onClose]);
  return (
    <div className="popover" ref={ref}>
      {trigger}
      {open ? <div className={`popover-panel popover-panel--${align}`}>{children}</div> : null}
    </div>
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
