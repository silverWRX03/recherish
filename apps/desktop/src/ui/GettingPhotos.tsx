import { type KeyboardEvent, useId, useRef, useState } from 'react';
import { type HelpPage, PAGES } from './gettingPhotos.ts';
import { DRAWINGS, type Drawing } from './photoDrawings.ts';
import { Sheet } from './Sheet.tsx';
import '../styles/getting-photos.css';

/** How the photos get out of Google Photos, off an iPhone, and here from relatives (decision log, G1). */
export function GettingPhotos({ onClose }: { onClose: () => void }) {
  const [open, setOpen] = useState<HelpPage['id']>('google');
  const id = useId();
  const pills = useRef<HTMLDivElement>(null);

  const show = (page: HelpPage['id']) => {
    setOpen(page);
    // Another page begins at its beginning.
    pills.current?.closest('.sheet-body')?.scrollTo(0, 0);
  };
  // Tab goes to the pill of the page that lies there, and the arrows from pill to pill.
  const onKey = (e: KeyboardEvent) => {
    const at = PAGES.findIndex((p) => p.id === open);
    const to = {
      ArrowRight: at + 1,
      ArrowLeft: at - 1 + PAGES.length,
      Home: 0,
      End: PAGES.length - 1,
    }[e.key];
    const page = to === undefined ? undefined : PAGES[to % PAGES.length];
    if (!page) return;
    e.preventDefault();
    show(page.id);
    document.getElementById(`${id}-${page.id}`)?.focus();
  };

  return (
    <Sheet title="Getting your photos" onClose={onClose}>
      <div
        className="getting-pills"
        role="tablist"
        aria-label="Where they are"
        ref={pills}
        onKeyDown={onKey}
      >
        {PAGES.map((p) => (
          <button
            key={p.id}
            id={`${id}-${p.id}`}
            type="button"
            role="tab"
            aria-selected={p.id === open}
            aria-controls={`${id}-${p.id}-page`}
            tabIndex={p.id === open ? 0 : -1}
            className={`chip ${p.id === open ? 'chip--on' : ''}`}
            onClick={() => show(p.id)}
          >
            {p.name}
          </button>
        ))}
      </div>
      {/* All of them lie in one place, so the sheet is as high as the longest and doesn't jump. */}
      <div className="getting-pages">
        {PAGES.map((p) => (
          <div
            key={p.id}
            id={`${id}-${p.id}-page`}
            role="tabpanel"
            aria-labelledby={`${id}-${p.id}`}
            // So that the arrows can scroll it, in a low window.
            tabIndex={p.id === open ? 0 : -1}
            className={`getting-page ${p.id === open ? 'getting-page--open' : ''}`}
          >
            <Page page={p} />
          </div>
        ))}
      </div>
    </Sheet>
  );
}

function Page({ page }: { page: HelpPage }) {
  // Mostly two steps share a drawing. Where each has its own, they need the room.
  const own = page.steps.every((s) => s.drawing);
  return (
    <>
      <p className="getting-lead">{page.lead}</p>
      <ol className={`getting-steps ${own ? 'getting-steps--own' : ''}`}>
        {page.steps.map((s) => (
          <li key={s.words}>
            {s.words}
            {s.more ? <span className="getting-more">{s.more}</span> : null}
            {s.drawing ? <Picture of={s.drawing} /> : null}
          </li>
        ))}
      </ol>
      {page.asides?.map((words) => (
        <p key={words} className="getting-aside">
          {words}
        </p>
      ))}
      {page.checked ? <p className="getting-checked">{page.checked}</p> : null}
    </>
  );
}

/** It says nothing the words beside it don't, so a screen reader passes it by. */
function Picture({ of }: { of: Drawing }) {
  return (
    <svg className="drawing" viewBox="0 0 120 96" aria-hidden="true">
      {DRAWINGS[of].map(([stroke, d]) => (
        <path key={d} d={d} className={`drawing-${stroke}`} />
      ))}
    </svg>
  );
}
