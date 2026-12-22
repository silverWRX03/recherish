/**
 * The lid of a box: who it is for, what the day is, and their birthday. A new box starts here, and
 * clicking the name on the table opens the lid again.
 */
import type { Lid as LidWords } from '@recherish/autobuilder';
import type { Occasion } from '@recherish/schema';
import { useEffect, useMemo, useState } from 'react';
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
  /** Offered on a box that is already there. */
  onThrowAway?: () => void;
}) {
  const [who, setWho] = useState(written ? joinNames(written.subjects) : '');
  const [birthday, setBirthday] = useState(written?.birthday ?? '');
  const [occasion, setOccasion] = useState<Occasion>(written?.occasion ?? 'graduation');
  const [busy, setBusy] = useState(false);
  const [throwing, setThrowing] = useState(false);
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
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (throwing) setThrowing(false);
      else onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel, throwing]);

  const board = { backgroundColor: color, backgroundImage: `url(${cardboardTexture()})` };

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
            Throw this box away for good?
          </p>
          <p id="lid-ask-more" className="lid-more">
            What’s inside goes too. Your own files stay.
          </p>
          <div className="lid-actions">
            <button type="button" className="button button--board" onClick={onThrowAway}>
              Throw away
            </button>
            <button
              type="button"
              className="button button--ink"
              // biome-ignore lint/a11y/noAutofocus: the safe answer is the one under the finger.
              autoFocus
              onClick={() => setThrowing(false)}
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
            max={new Date().toISOString().slice(0, 10)}
            onChange={(e) => setBirthday(e.target.value)}
          />
          <span className="lid-hint">if you like</span>
        </div>
        <div className="lid-actions">
          {onThrowAway ? (
            <button
              type="button"
              className="button button--board lid-throw"
              onClick={() => setThrowing(true)}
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
