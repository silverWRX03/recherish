/**
 * The lid of a box: who it is for, what the day is, and their birthday. A new box starts here, and
 * clicking the name on the table opens the lid again.
 */
import type { Lid as LidWords } from '@recherish/autobuilder';
import { localDay, type Occasion } from '@recherish/schema';
import { useEffect, useMemo, useState } from 'react';
import { keptOnPC } from '../app/storage.ts';
import { cardboardTexture, tapeTexture, tornEdge } from './cardboard.ts';
import '../styles/boxes.css';

const OCCASIONS: { id: Occasion; label: string }[] = [
  { id: 'graduation', label: 'Graduation' },
  { id: 'birthday', label: 'Birthday' },
  { id: 'anniversary', label: 'Anniversary' },
  { id: 'retirement', label: 'Retirement' },
  { id: 'memorial', label: 'Memorial' },
  { id: 'family_trip', label: 'Family trip' },
  { id: 'custom', label: 'Something else' },
];

/** What the person is being asked about throwing the box away, and what becomes of it. */
type Throwing = 'to the bin' | 'past the bin' | 'for good';
const THROWN: Record<Throwing, string> = {
  'to the bin': 'It goes to the Recycle Bin.',
  'past the bin': 'The Recycle Bin can’t take it.',
  'for good': 'What’s inside goes too.',
};

export function Lid({
  color,
  written,
  done,
  onDone,
  onCancel,
  onThrowAway,
}: {
  color: string;
  /** What the lid says already; nothing on a new box. */
  written?: LidWords;
  /** The word on the button that puts the lid down. */
  done: string;
  onDone: (lid: LidWords) => Promise<unknown> | undefined;
  onCancel: () => void;
  /**
   * Offered on a box that is already there. False when the Recycle Bin can't take it, and they have
   * to be asked again.
   */
  onThrowAway?: (forGood: boolean) => Promise<boolean>;
}) {
  const [who, setWho] = useState(written ? joinNames(written.subjects) : '');
  const [birthday, setBirthday] = useState(written?.birthday ?? '');
  const [occasion, setOccasion] = useState<Occasion>(written?.occasion ?? 'graduation');
  const [busy, setBusy] = useState(false);
  // In the app a box goes to the Recycle Bin, where it can be had back. A browser has none.
  const first: Throwing = keptOnPC ? 'to the bin' : 'for good';
  const [throwing, setThrowing] = useState<Throwing | null>(null);
  const names = splitNames(who);
  const torn = useMemo(
    () => [...tornEdge(0x11d, 'left', 7), ...tornEdge(0x11d, 'right', 7)].join(', '),
    [],
  );

  const finish = async () => {
    if (!names.length || busy) return;
    setBusy(true);
    try {
      await onDone({ subjects: names, occasion, ...(birthday ? { birthday } : {}) });
    } catch (err) {
      // They have been told, and the lid is still in their hands.
      console.error(err);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (throwing) setThrowing(null);
      else onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel, throwing]);

  const throwIt = async () => {
    const thrown = await onThrowAway?.(throwing !== 'to the bin');
    if (thrown === false) setThrowing('past the bin');
    else onCancel();
  };

  const board = {
    ['--board' as string]: color,
    backgroundColor: color,
    backgroundImage: `url(${cardboardTexture()})`,
  };

  if (throwing) {
    return (
      <div className="lid-scrim">
        <div
          className="lid lid--asking"
          style={board}
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="lid-ask"
          aria-describedby="lid-ask-more"
        >
          <p id="lid-ask" className="lid-question">
            {throwing === 'to the bin' ? 'Throw this box away?' : 'Throw this box away for good?'}
          </p>
          <p id="lid-ask-more" className="lid-more">
            {THROWN[throwing]} Your own files stay.
          </p>
          <div className="lid-actions">
            <button type="button" className="button button--board" onClick={() => void throwIt()}>
              Throw away
            </button>
            <button
              type="button"
              className="button button--ink"
              // biome-ignore lint/a11y/noAutofocus: the safe answer is the one under the finger.
              autoFocus
              onClick={() => setThrowing(null)}
            >
              Keep it
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="lid-scrim">
      <form
        className="lid"
        style={board}
        onSubmit={(e) => {
          e.preventDefault();
          void finish();
        }}
      >
        <label className="lid-question" htmlFor="lid-who">
          Who is it for?
        </label>
        <div className="lid-tape">
          <div
            className="lid-tape-strip"
            style={{ clipPath: `polygon(${torn})`, backgroundImage: `url(${tapeTexture()})` }}
          />
          <input
            id="lid-who"
            className="lid-name"
            value={who}
            maxLength={160}
            autoComplete="off"
            spellCheck={false}
            // biome-ignore lint/a11y/noAutofocus: the lid asks one question; the cursor belongs there.
            autoFocus
            onChange={(e) => setWho(e.target.value)}
          />
        </div>
        <div className="lid-row">
          <span className="lid-label">For their</span>
          <fieldset className="lid-occasions" aria-label="Occasion">
            {OCCASIONS.map((o) => (
              <button
                key={o.id}
                type="button"
                aria-pressed={occasion === o.id}
                className={`chip chip--board ${occasion === o.id ? 'chip--on' : ''}`}
                onClick={() => setOccasion(o.id)}
              >
                {o.label}
              </button>
            ))}
          </fieldset>
        </div>
        <div className="lid-row">
          <label className="lid-label" htmlFor="lid-birthday">
            Their birthday
          </label>
          <input
            id="lid-birthday"
            className="lid-date"
            type="date"
            value={birthday}
            max={localDay(new Date())}
            onChange={(e) => setBirthday(e.target.value)}
          />
          <span className="lid-hint">if you like</span>
        </div>
        <div className="lid-actions">
          {onThrowAway ? (
            <button
              type="button"
              className="button button--board lid-throw"
              onClick={() => setThrowing(first)}
            >
              Throw away
            </button>
          ) : null}
          <button type="button" className="button button--board" onClick={onCancel}>
            Not now
          </button>
          <button type="submit" className="button button--ink" disabled={!names.length || busy}>
            {done}
          </button>
        </div>
      </form>
    </div>
  );
}

/** "Mom and Dad", "Ana, Ben & Cy" → separate names. */
export function splitNames(text: string): string[] {
  return text
    .split(/\s*(?:,|&|\band\b)\s*/i)
    .map((s) => s.trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, 8);
}

/** The names as a person writes them; `splitNames` reads them back the same. */
export function joinNames(names: readonly string[]): string {
  if (names.length < 2) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
