import { useEffect, useState } from 'react';
import type { Adding } from './useAdding.ts';

/** With only a few, it is over before anyone could read how many. */
const WORTH_COUNTING = 20;
/** But one movie can take minutes, and then they want to know that it goes on, and how to end it. */
const A_WHILE_MS = 10_000;

/**
 * Photos on their way in: a pile that grows as they land, and under it what is happening. When the
 * person has a say first, a slip of paper asks them; it never covers the table.
 */
export function Incoming({ adding }: { adding: Adding }) {
  const { busy, pile, count, question, stop } = adding;
  const [takesLong, setTakesLong] = useState(false);
  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => setTakesLong(true), A_WHILE_MS);
    return () => {
      clearTimeout(timer);
      setTakesLong(false);
    };
  }, [busy]);
  if (question) {
    return (
      <div className="incoming">
        <div className="ask" role="alertdialog" aria-label={question.words}>
          <p className="ask-words">{question.words}</p>
          {question.more ? <p className="ask-more">{question.more}</p> : null}
          <div className="ask-buttons">
            <button
              type="button"
              className="button button--quiet"
              onClick={() => question.answer(false)}
            >
              {question.no}
            </button>
            <button
              type="button"
              className="button button--warm"
              // biome-ignore lint/a11y/noAutofocus: they have just dropped something, and this is what comes next.
              autoFocus
              onClick={() => question.answer(true)}
            >
              {question.yes}
            </button>
          </div>
        </div>
      </div>
    );
  }
  if (!busy && !pile.length) return null;
  const many = takesLong || (count && count.total >= WORTH_COUNTING);
  return (
    <div className={`incoming ${busy ? '' : 'incoming--done'}`} aria-live="polite">
      <div className="incoming-pile">
        {pile.map((url, i) => (
          <img
            key={url}
            src={url}
            alt=""
            className="incoming-photo"
            style={{
              ['--r' as string]: `${((i * 47) % 23) - 11}deg`,
              ['--x' as string]: `${((i * 31) % 41) - 20}px`,
            }}
          />
        ))}
      </div>
      {busy ? (
        <p className="incoming-line">
          Adding photos…
          {many ? (
            <>
              {/* Not read out: it changes many times a second. */}
              {count ? (
                <span className="incoming-count" aria-hidden="true">
                  {count.done.toLocaleString('en-US')} of {count.total.toLocaleString('en-US')}
                </span>
              ) : null}
              <button type="button" className="incoming-stop" onClick={stop}>
                Stop
              </button>
            </>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
