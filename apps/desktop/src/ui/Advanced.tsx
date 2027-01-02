import { once } from '@recherish/table';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { fault } from '../app/faults.ts';
import { keepElsewhere, saveReport, showKept, whereKept } from '../app/onPC.ts';
import { useApp } from '../app/store.ts';

/**
 * Settings → Advanced, the trapdoor (AGENTS.md): only in the app, closed until asked for. It holds the
 * folder new boxes go in (boxes made before a change stay where they are), whether a box gets every photo or only those of
 * its keepsake, and a report of what went wrong and how smoothly stories played, for whoever helps them.
 */
export function Advanced() {
  const setProblem = useApp((s) => s.setProblem);
  const copyAll = useApp((s) => s.copyAll);
  const setCopyAll = useApp((s) => s.setCopyAll);
  const [open, setOpen] = useState(false);
  const [folder, setFolder] = useState('');
  const [choosing, setChoosing] = useState(false);
  const [saving, setSaving] = useState(false);
  /** What the report is called that was just saved. */
  const [report, setReport] = useState('');
  const kept = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) void whereKept().then(setFolder);
  }, [open]);

  // In a small window the menu is longer than there is room for, and this is at its end: it would open unseen.
  // biome-ignore lint/correctness/useExhaustiveDependencies: each of these takes a line or two when it is known.
  useLayoutEffect(() => {
    kept.current?.scrollIntoView({ block: 'nearest' });
  }, [open, folder, report]);

  const change = async () => {
    setChoosing(true);
    try {
      const chosen = await keepElsewhere();
      if (chosen) setFolder(chosen);
    } catch (err) {
      fault('elsewhere', err);
      setProblem('Boxes can’t be kept there.');
    } finally {
      setChoosing(false);
    }
  };

  const show = () =>
    void showKept().catch((err) => {
      fault('show', err);
      setProblem('That folder can’t be reached just now.');
    });

  const save = async () => {
    setSaving(true);
    try {
      setReport(await saveReport());
    } catch (err) {
      fault('report', err);
      setProblem('The report couldn’t be saved.');
    } finally {
      setSaving(false);
    }
  };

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
          <button
            type="button"
            role="menuitemcheckbox"
            aria-checked={copyAll}
            className="menu-item menu-item--check"
            onClick={() => setCopyAll(!copyAll)}
          >
            Copy every photo in
          </button>
          <span className="menu-heading">When something isn’t right</span>
          <button type="button" className="menu-item" disabled={saving} onClick={() => void save()}>
            Save report
          </button>
          <span className="menu-said" role="status">
            {report ? `“${report}” is on your desktop.` : null}
          </span>
        </div>
      ) : null}
    </fieldset>
  );
}
