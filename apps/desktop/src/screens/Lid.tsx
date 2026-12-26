/**
 * The lid of a box: who it is for, what the day is, and the one date the story is told from: a birthday, a
 * wedding day, a first day at work. A new box starts here, and clicking the name on the table opens the lid
 * again.
 */
import type { Lid as LidWords } from '@recherish/autobuilder';
import { localDay, type Occasion } from '@recherish/schema';
import { type Opening, onTheLine } from '@recherish/themes';
import { useEffect, useMemo, useState } from 'react';
import { wholeYear } from '../app/dates.ts';
import { fault } from '../app/faults.ts';
import { keptOnPC } from '../app/storage.ts';
import { useOnlyHere } from '../ui/useOnlyHere.ts';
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

/**
 * The day the lid asks for. For a trip it asks for none: the photos know which days it was.
 */
type Asked = 'birthday' | 'wedding' | 'work';
const ASKS: Record<Occasion, Asked | undefined> = {
  graduation: 'birthday',
  birthday: 'birthday',
  anniversary: 'wedding',
  retirement: 'work',
  memorial: 'birthday',
  family_trip: undefined,
  custom: 'birthday',
};
const DAYS: Record<Asked, { label: string; hint: string }> = {
  birthday: { label: 'Their birthday', hint: 'if you like' },
  wedding: { label: 'Their wedding day', hint: 'if you like' },
  work: { label: 'Their first day', hint: 'at work, if you like' },
};

/** What the person is being asked about throwing the box away, and what becomes of it. */
type Throwing = 'to the bin' | 'past the bin' | 'for good';
const THROWN: Record<Throwing, string> = {
  'to the bin': 'It goes to the Recycle Bin.',
  'past the bin': 'The Recycle Bin can’t take it.',
  'for good': 'What’s inside goes too.',
};

/** The most the middle holds. */
const LONGEST_WORDS = 40;
/** The most it opens with: three lines that can be read from the sofa. */
const LONGEST_OPENING = 60;
/** What becomes of words that the line can't write as they are. */
const ON_THE_LINE = {
  yes: '',
  bare: 'without the little picture',
  long: 'long, so it goes under the line',
  no: 'it goes under the line',
};

/** The lines of the lid that a menu leads to. */
export type LidPlace = 'name' | 'words' | 'opening';

export function Lid({
  color,
  written,
  lined,
  opening,
  at = 'name',
  done,
  onDone,
  onCancel,
  onThrowAway,
}: {
  color: string;
  /** What the lid says already; nothing on a new box. */
  written?: LidWords;
  /** The keepsake is drawn as one line, and the line writes what stands in the middle. */
  lined?: boolean;
  /** What it opens with, and what else there is to pick. Nothing where it opens without words. */
  opening?: Opening;
  /** Where the cursor is when the lid opens. */
  at?: LidPlace;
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
  const [words, setWords] = useState(written?.words ?? '');
  const [start, setStart] = useState(opening?.chosen ?? '');
  const [occasion, setOccasion] = useState<Occasion>(written?.occasion ?? 'graduation');
  // Each day keeps to its own words: choosing another occasion never makes a wedding day of a birthday, and
  // one that isn't asked for just now is still there when they come back to it.
  const [days, setDays] = useState<Record<Asked | 'died', string>>(() => {
    const since = written?.since ?? '';
    return {
      birthday: written?.birthday ?? '',
      wedding: written?.occasion === 'retirement' ? '' : since,
      work: written?.occasion === 'anniversary' ? '' : since,
      died: written?.until ?? '',
    };
  });
  const asked = ASKS[occasion];
  const [busy, setBusy] = useState(false);
  // In the app a box goes to the Recycle Bin, where it can be had back. A browser has none.
  const first: Throwing = keptOnPC ? 'to the bin' : 'for good';
  const [throwing, setThrowing] = useState<Throwing | null>(null);
  const names = splitNames(who);
  // The name typed once more is no other words.
  const typed = words.replace(/\s+/g, ' ').trim();
  const other = typed === names.join(' & ') || typed === joinNames(names) ? '' : typed;
  // What is picked is kept with its number open, so that it still counts right in a year.
  const said = start.replace(/\s+/g, ' ').trim();
  const others = (opening?.others ?? []).filter((o) => !o.playful || occasion !== 'memorial');
  const begins =
    !opening || said === opening.own
      ? ''
      : (opening.others.find((o) => o.says === said)?.keeps ?? said.replace(/[{}]/g, ''));
  const scrim = useOnlyHere<HTMLDivElement>();
  const torn = useMemo(
    () => [...tornEdge(0x11d, 'left', 7), ...tornEdge(0x11d, 'right', 7)].join(', '),
    [],
  );

  const finish = async () => {
    if (!names.length || busy) return;
    setBusy(true);
    try {
      // Enter was pressed with the cursor still in the date.
      const [birthday, wedding, work, died] = [
        days.birthday,
        days.wedding,
        days.work,
        days.died,
      ].map((day) => wholeYear(day)) as [string, string, string, string];
      const since = asked === 'wedding' ? wedding : asked === 'work' ? work : wedding || work;
      await onDone({
        subjects: names,
        occasion,
        ...(birthday ? { birthday } : {}),
        ...(since ? { since } : {}),
        ...(died ? { until: died } : {}),
        ...(other ? { words: other } : {}),
        ...(opening ? { opening: begins } : {}),
      });
    } catch (err) {
      // They have been told, and the lid is still in their hands.
      fault('lid', err);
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
    if (busy) return;
    setBusy(true);
    const thrown = await onThrowAway?.(throwing !== 'to the bin');
    setBusy(false);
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
      <div className="lid-scrim" ref={scrim}>
        <div
          // Asked again, it is another question: the second press of a double-click doesn't answer it.
          key={throwing}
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
    <div className="lid-scrim" ref={scrim}>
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
            autoFocus={at === 'name'}
            onChange={(e) => setWho(e.target.value)}
          />
        </div>
        {written ? (
          <div className="lid-row">
            <label className="lid-label" htmlFor="lid-words">
              In the middle
            </label>
            <input
              id="lid-words"
              className="lid-date lid-words"
              value={words}
              // Left empty it is the name, and says so.
              placeholder={names.join(' & ')}
              maxLength={LONGEST_WORDS}
              autoComplete="off"
              aria-describedby="lid-words-hint"
              // biome-ignore lint/a11y/noAutofocus: they came to write these.
              autoFocus={at === 'words'}
              onChange={(e) => setWords(e.target.value)}
            />
            <span id="lid-words-hint" className="lid-hint">
              {(lined && other && ON_THE_LINE[onTheLine(other)]) || 'their name, or other words'}
            </span>
          </div>
        ) : null}
        {opening ? (
          <div className="lid-row lid-row--opening">
            <label className="lid-label" htmlFor="lid-opening">
              At the start
            </label>
            <div className="lid-opening">
              <input
                id="lid-opening"
                className="lid-date"
                value={start}
                // Left empty it is what they love that speaks, and says so.
                placeholder={opening.own || 'A few words'}
                maxLength={LONGEST_OPENING}
                autoComplete="off"
                // biome-ignore lint/a11y/noAutofocus: they came to write these.
                autoFocus={at === 'opening'}
                onChange={(e) => setStart(e.target.value)}
              />
              {others.length ? (
                <fieldset className="lid-occasions" aria-label="Or one of these">
                  {others.map((o) => (
                    <button
                      key={o.keeps}
                      type="button"
                      aria-pressed={said === o.says}
                      className={`chip chip--board ${said === o.says ? 'chip--on' : ''}`}
                      // Pressed once more, it is the favorite's own words again.
                      onClick={() => setStart(said === o.says ? '' : o.says)}
                    >
                      {o.says}
                    </button>
                  ))}
                </fieldset>
              ) : null}
            </div>
          </div>
        ) : null}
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
        <div className="lid-days">
          {asked ? (
            <DayLine
              key={asked}
              id={`lid-${asked}`}
              {...DAYS[asked]}
              day={days[asked]}
              onDay={(day) => setDays({ ...days, [asked]: day })}
            />
          ) : null}
          {occasion === 'memorial' ? (
            <DayLine
              id="lid-died"
              label="The day they died"
              hint={
                days.died && days.died < days.birthday ? 'before their birthday' : 'if you like'
              }
              day={days.died}
              onDay={(died) => setDays({ ...days, died })}
            />
          ) : null}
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

/** One date on the lid, with a word beside it. */
function DayLine(line: {
  id: string;
  label: string;
  hint: string;
  day: string;
  onDay: (day: string) => void;
}) {
  return (
    <div className="lid-row">
      <label className="lid-label" htmlFor={line.id}>
        {line.label}
      </label>
      <input
        id={line.id}
        className="lid-date"
        type="date"
        value={line.day}
        max={localDay(new Date())}
        aria-describedby={`${line.id}-hint`}
        onChange={(e) => line.onDay(e.target.value)}
        onBlur={(e) => line.onDay(wholeYear(e.target.value))}
      />
      <span id={`${line.id}-hint`} className="lid-hint">
        {line.hint}
      </span>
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
