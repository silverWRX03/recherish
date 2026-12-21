import type { Occasion } from '@recherish/schema';
import { tableTexture } from '@recherish/table';
import { useEffect, useState } from 'react';
import { useApp } from '../app/store.ts';

const OCCASIONS: { id: Occasion; label: string }[] = [
  { id: 'graduation', label: 'Graduation' },
  { id: 'birthday', label: 'Birthday' },
  { id: 'anniversary', label: 'Anniversary' },
  { id: 'retirement', label: 'Retirement' },
  { id: 'memorial', label: 'Memorial' },
  { id: 'family_trip', label: 'Family trip' },
  { id: 'custom', label: 'Something else' },
];

const LAMP = {
  day: 'radial-gradient(ellipse 70% 65% at 50% 42%, rgba(255, 228, 190, 0.16), rgba(20, 10, 4, 0.42))',
  lamp: 'radial-gradient(ellipse 55% 55% at 50% 44%, rgba(255, 210, 140, 0.14), rgba(8, 4, 2, 0.78))',
} as const;

export function BoxesScreen() {
  const { boxes, refreshBoxes, openBox, light } = useApp();
  const [lidOpen, setLidOpen] = useState(false);

  useEffect(() => {
    void refreshBoxes();
  }, [refreshBoxes]);

  return (
    <div
      className={`boxes-screen boxes-screen--${light}`}
      style={{ backgroundImage: `${LAMP[light]}, url(${tableTexture(light)})` }}
    >
      {lidOpen ? (
        <NewBoxLid onCancel={() => setLidOpen(false)} />
      ) : (
        <div className="boxes-shelf">
          <h1 className="boxes-heading">Your boxes</h1>
          <div className="boxes-grid">
            <button type="button" className="box-lid box-lid--new" onClick={() => setLidOpen(true)}>
              <span className="box-lid-name">New box</span>
            </button>
            {boxes.map((b) => (
              <button
                key={b.id}
                type="button"
                className="box-lid"
                onClick={() => void openBox(b.id)}
              >
                <span className="box-lid-name">{b.title}</span>
                <span className="box-lid-count">
                  {b.photoCount === 1 ? '1 photo' : `${b.photoCount} photos`}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function NewBoxLid({ onCancel }: { onCancel: () => void }) {
  const newBox = useApp((s) => s.newBox);
  const [who, setWho] = useState('');
  const [birthday, setBirthday] = useState('');
  const [occasion, setOccasion] = useState<Occasion>('graduation');
  const [busy, setBusy] = useState(false);
  const names = splitNames(who);

  const open = async () => {
    if (!names.length || busy) return;
    setBusy(true);
    try {
      await newBox({ subjects: names, occasion, ...(birthday ? { birthday } : {}) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="lid"
      onSubmit={(e) => {
        e.preventDefault();
        void open();
      }}
    >
      <label className="lid-question" htmlFor="lid-who">
        Who is it for?
      </label>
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
      <div className="lid-row">
        <span className="lid-label">For their</span>
        <fieldset className="lid-occasions" aria-label="Occasion">
          {OCCASIONS.map((o) => (
            <button
              key={o.id}
              type="button"
              aria-pressed={occasion === o.id}
              className={`chip ${occasion === o.id ? 'chip--on' : ''}`}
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
        <button type="button" className="button button--quiet" onClick={onCancel}>
          Not now
        </button>
        <button type="submit" className="button button--warm" disabled={!names.length || busy}>
          Open box
        </button>
      </div>
    </form>
  );
}

/** "Mom and Dad", "Ana, Ben & Cy" → separate names. */
export function splitNames(text: string): string[] {
  return text
    .split(/\s*(?:,|&|\band\b)\s*/i)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 8);
}
