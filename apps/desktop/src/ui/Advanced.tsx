import { once } from '@recherish/table';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { keepElsewhere, showKept, whereKept } from '../app/onPC.ts';
import { useApp } from '../app/store.ts';

/**
 * Settings → Advanced, the trapdoor (AGENTS.md): only in the app, closed until asked for. For now it
 * holds one thing, the folder new boxes go in. Boxes made before a change stay where they are.
 */
export function Advanced() {
  const setProblem = useApp((s) => s.setProblem);
  const [open, setOpen] = useState(false);
  const [folder, setFolder] = useState('');
  const [choosing, setChoosing] = useState(false);
  const kept = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) void whereKept().then(setFolder);
  }, [open]);

  // In a small window the menu is longer than there is room for, and this is at its end: it would open unseen.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the folder takes a line or two when it is known.
  useLayoutEffect(() => {
    kept.current?.scrollIntoView({ block: 'nearest' });
  }, [open, folder]);

  const change = async () => {
    setChoosing(true);
    try {
      const chosen = await keepElsewhere();
      if (chosen) setFolder(chosen);
    } catch (err) {
      console.error(err);
      setProblem('Boxes can’t be kept there.');
    } finally {
      setChoosing(false);
    }
  };

  const show = () =>
    void showKept().catch((err) => {
      console.error(err);
      setProblem('That folder can’t be reached just now.');
    });

  return (
    <fieldset className="menu-group">
      <button
        type="button"
        className="menu-item menu-item--more"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        Advanced
      </button>
      {open ? (
        <div className="menu-kept" ref={kept}>
          <span className="menu-heading">Where boxes are kept</span>
          <span className="menu-path">{folder}</span>
          <button type="button" className="menu-item" onClick={once(show)}>
            Open folder
          </button>
          <button
            type="button"
            className="menu-item"
            disabled={choosing}
            onClick={() => void change()}
          >
            Change
          </button>
        </div>
      ) : null}
    </fieldset>
  );
}
