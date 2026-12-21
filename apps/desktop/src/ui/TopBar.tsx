import { useEffect, useRef, useState } from 'react';
import { useApp } from '../app/store.ts';

interface TopBarProps {
  onBoxes: () => void;
  onChoosePhotos: () => void;
  onChooseFolder: () => void;
  onWatch: () => void;
  canWatch: boolean;
  /** Offered once there are enough photos to spell the name. */
  spell?: { word: string; on: boolean; toggle: () => void } | undefined;
  /** The keepsake's look: what Watch shows. */
  look?: Look | undefined;
}

interface Look {
  current: string;
  options: { id: string; name: string }[];
  choose: (id: string) => void;
}

/**
 * The only bar: Boxes · Add Photos · Undo/Redo · Watch, plus one quiet gear. Four controls
 * (AGENTS.md: at most five). Save & Share joins when it works (Phase 4).
 */
export function TopBar(props: TopBarProps) {
  const { past, future, undo, redo } = useApp();
  const [addOpen, setAddOpen] = useState(false);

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
              onClick={() => setAddOpen((v) => !v)}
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
            onClick={undo}
            title={past.at(-1)?.label}
          >
            <Icon d="M7 6 3 10l4 4M3 10h9a5 5 0 0 1 0 10" /> Undo
          </button>
          <button
            type="button"
            className="bar-button"
            disabled={!future.length}
            onClick={redo}
            title={future.at(-1)?.label}
          >
            Redo <Icon d="m13 6 4 4-4 4M17 10H8a5 5 0 0 0 0 10" />
          </button>
        </span>
        <button
          type="button"
          className="bar-watch"
          disabled={!props.canWatch}
          onClick={props.onWatch}
        >
          <Icon d="M7 5v10l8-5z" fill /> Watch
        </button>
      </nav>
      <Gear spell={props.spell} look={props.look} />
    </header>
  );
}

function Gear({ spell, look }: { spell: TopBarProps['spell']; look: Look | undefined }) {
  const { light, setLight } = useApp();
  const [open, setOpen] = useState(false);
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
            aria-label="Settings"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
              <path
                fill="currentColor"
                d="M11.3 1.5h-2.6l-.4 2.2a6.5 6.5 0 0 0-1.6.9l-2.1-.8-1.3 2.3 1.7 1.4a6.6 6.6 0 0 0 0 1.9l-1.7 1.4 1.3 2.3 2.1-.8c.5.4 1 .7 1.6.9l.4 2.2h2.6l.4-2.2c.6-.2 1.1-.5 1.6-.9l2.1.8 1.3-2.3-1.7-1.4a6.6 6.6 0 0 0 0-1.9l1.7-1.4-1.3-2.3-2.1.8a6.5 6.5 0 0 0-1.6-.9zM10 7a3 3 0 1 1 0 6 3 3 0 0 1 0-6z"
              />
            </svg>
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
      </Popover>
    </div>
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
  align?: 'left' | 'right';
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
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
