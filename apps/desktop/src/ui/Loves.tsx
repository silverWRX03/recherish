import type { Dress, Project } from '@recherish/schema';
import {
  FAVORITE_GROUPS,
  FAVORITES,
  type Favorite,
  type MadeOf,
  madeInstead,
  makingsOf,
  wearing,
} from '@recherish/themes';
import { type KeyboardEvent, useMemo, useRef, useState } from 'react';
import { useApp } from '../app/store.ts';
import { Sheet } from './Sheet.tsx';
import { Theirs, type TheirsProps } from './Theirs.tsx';
import '../styles/loves.css';

/** What lies on the sheet: everything there is to pick from, how it is dressed, or one for each part of the life. */
export type LovesPage = 'pick' | 'theirs' | 'parts';

const favorite = (id: string | undefined) => FAVORITES.find((f) => f.id === id);

/** What the keepsake is built around now. */
export const lovedIn = (project: Project): Favorite | undefined =>
  favorite(project.theme.favoriteId);

/** Each favorite in this box that has a team or someone drawn, dressed as it is now. */
export function dressedIn(project: Project): Favorite[] {
  const all = [project.theme.favoriteId, ...project.chapters.map((c) => c.favoriteId)];
  return [...new Set(all)]
    .flatMap((id) => favorite(id) ?? [])
    .filter((f) => f.wears.team || f.wears.skin)
    .map((f) => wearing(f, project.theme.dress));
}

/** Only what was chosen: what is left empty isn't kept in the box. */
function filledIn(dress: Dress): Dress {
  const full = (o: object) => Object.entries(o).filter(([, v]) => v !== undefined);
  return Object.fromEntries(
    full(dress)
      .map(([k, v]) => [k, v && typeof v === 'object' ? Object.fromEntries(full(v)) : v] as const)
      .filter(([, v]) => typeof v !== 'object' || Object.keys(v).length > 0),
  );
}

/** The drawing that stands for a favorite. */
export function Sign({ of }: { of: Favorite }) {
  const { set, sign } = of.drawings;
  const { strokes, fills } = set[sign] as Favorite['drawings']['set'][string];
  return (
    <svg className="menu-sign" viewBox="0 0 400 400" aria-hidden="true">
      {strokes.map((d) => (
        <path key={d} d={d} />
      ))}
      {fills.map((d) => (
        <path key={d} d={d} className="menu-sign-fill" />
      ))}
    </svg>
  );
}

/**
 * What they love (Decided #43): every favorite there is, in groups, on a sheet of paper. What is picked counts at
 * once, and the sheet stays: a sport has a team, and someone drawn can be made to look like them.
 */
export function Loves({
  project,
  first = 'pick',
  onClose,
}: {
  project: Project;
  first?: LovesPage;
  onClose: () => void;
}) {
  const [page, setPage] = useState(first);
  const chosen = lovedIn(project);
  const items = useMemo(() => dressedIn(project), [project]);
  const parts = [...project.chapters].sort((a, b) => a.order - b.order);
  // What the page was about may be gone: undone, or another favorite.
  const now = (page === 'theirs' && !items.length) || (page === 'parts' && !chosen) ? 'pick' : page;
  const groups = useRef<HTMLDivElement>(null);

  if (now !== 'pick') {
    return (
      <Sheet
        title={now === 'theirs' ? 'Make it theirs' : 'Each part'}
        onClose={onClose}
        foot={
          <div className="loves-ways">
            <button type="button" className="button" onClick={() => setPage('pick')}>
              Back
            </button>
          </div>
        }
      >
        {now === 'theirs' ? <Dressing project={project} items={items} /> : <Parts parts={parts} />}
      </Sheet>
    );
  }
  return (
    <Sheet
      title="What they love"
      wide
      onClose={onClose}
      beside={
        <nav className="loves-to" aria-label="Groups">
          {FAVORITE_GROUPS.filter((g) => g.name).map((g) => (
            <button
              key={g.id}
              type="button"
              className="chip"
              onClick={() =>
                groups.current
                  ?.querySelector(`[data-group="${g.id}"]`)
                  ?.scrollIntoView({ block: 'start', behavior: 'smooth' })
              }
            >
              {g.name}
            </button>
          ))}
        </nav>
      }
      foot={
        <div className="loves-ways">
          {items.length ? (
            <button type="button" className="button" onClick={() => setPage('theirs')}>
              Make it theirs
            </button>
          ) : null}
          {chosen && parts.length > 1 ? (
            <button type="button" className="button" onClick={() => setPage('parts')}>
              Each part
            </button>
          ) : null}
          <Made project={project} />
        </div>
      }
    >
      <Choices groups={groups} current={chosen?.id} />
    </Sheet>
  );
}

const MADE: Record<'paper' | MadeOf, string> = {
  paper: 'Paper',
  clay: 'Clay',
  watercolor: 'Watercolor',
  real: 'Real',
};

/** What each thing they love is made of. With only one there is one row, and nobody has to be told which it is for. */
function Made({ project }: { project: Project }) {
  const commit = useApp((s) => s.commit);
  const all = makingsOf(project);
  const several = all.length > 1;
  const rows = all.map(({ favorite: { id, name }, now, choices }) => (
    <fieldset key={id} className="loves-made" aria-label={several ? `${name} made of` : 'Made of'}>
      <span>{several ? name : 'Made of'}</span>
      {choices.map((made) => (
        <label key={made} className={`loves-stuff loves-stuff--${made}`}>
          <input
            type="radio"
            name={`made-of-${id}`}
            checked={made === now}
            onChange={() => {
              if (made === now) return;
              commit('Choose what it is made of', (draft) => {
                draft.theme = madeInstead(draft, id, made);
              });
            }}
          />
          {MADE[made]}
        </label>
      ))}
    </fieldset>
  ));
  if (!several) return rows;
  return (
    <div className="loves-makings">
      <p>Made of</p>
      <div>{rows}</div>
    </div>
  );
}

function Choices({
  groups,
  current,
}: {
  groups: React.RefObject<HTMLDivElement | null>;
  current: string | undefined;
}) {
  const commit = useApp((s) => s.commit);
  const choose = (id: string | undefined) => {
    if (id === current) return;
    commit('Choose what they love', (draft) => {
      const { favoriteId: _was, ...theme } = draft.theme;
      draft.theme = id ? { ...theme, favoriteId: id } : theme;
      // Without one for the story, no part keeps its own either.
      if (!id) for (const c of draft.chapters) delete c.favoriteId;
    });
  };
  const one = (id: string | undefined, name: string, of?: Favorite) => (
    // biome-ignore lint/a11y/useSemanticElements: the arrows only look around here; a browser's own would choose at every step
    <button
      key={id ?? 'none'}
      type="button"
      role="radio"
      aria-checked={id === current}
      // The Tab key goes to the one that is chosen, and the arrows from there.
      tabIndex={id === current ? 0 : -1}
      className="menu-love"
      onClick={() => choose(id)}
    >
      {of ? <Sign of={of} /> : null}
      {name}
    </button>
  );
  return (
    <div
      ref={groups}
      className="loves"
      role="radiogroup"
      aria-label="What they love"
      onKeyDown={(e) => lookAround(e)}
    >
      {FAVORITE_GROUPS.map((g) => (
        <section key={g.id} data-group={g.id} aria-label={g.name}>
          {g.name ? <h3>{g.name}</h3> : null}
          <div className="menu-loves">
            {g.name ? null : one(undefined, 'None')}
            {g.favorites.map((f) => one(f.id, f.name, f))}
          </div>
        </section>
      ))}
    </div>
  );
}

const WAYS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** The arrow keys go to the next one that way, also from one group into the next. Space or Enter picks it. */
function lookAround(e: KeyboardEvent<HTMLElement>): void {
  const way = WAYS[e.key];
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')];
  const from = all.indexOf(e.target as HTMLElement);
  if (!way || from < 0) return;
  e.preventDefault();
  const [x] = way;
  const next = x ? all[from + x] : above(all, from, way[1]);
  next?.focus();
  next?.scrollIntoView({ block: 'nearest' });
}

/** The one nearest to it in the next row up or down. */
function above(all: readonly HTMLElement[], from: number, down: number): HTMLElement | undefined {
  const place = all.map((e) => e.getBoundingClientRect());
  const here = place[from] as DOMRect;
  let best: number | undefined;
  const far = (r: DOMRect) => Math.abs(r.top - here.top) * 100 + Math.abs(r.left - here.left);
  place.forEach((r, i) => {
    if ((r.top - here.top) * down < 4) return;
    if (best === undefined || far(r) < far(place[best] as DOMRect)) best = i;
  });
  return best === undefined ? undefined : all[best];
}

/** How whoever is drawn looks, and the colors of each team. */
function Dressing({ project, items }: { project: Project; items: Favorite[] }) {
  const commit = useApp((s) => s.commit);
  const { dress } = project.theme;
  /** What is left empty isn't kept. */
  const dressUp = (label: string, change: (dress: Dress) => Dress) => {
    commit(label, (draft) => {
      const { dress, ...theme } = draft.theme;
      const next = filledIn(change({ ...dress }));
      draft.theme = Object.keys(next).length ? { ...theme, dress: next } : theme;
    });
  };
  const props: TheirsProps = {
    items,
    looks: { skin: dress?.skin, hair: dress?.hair, figure: dress?.figure },
    onTeam: (id, colors) =>
      dressUp('Choose team colors', (d) => ({ ...d, teams: { ...d.teams, [id]: colors } })),
    onSkin: (skin) => dressUp('Choose skin', (d) => ({ ...d, skin })),
    onHair: (change) => dressUp('Choose hair', (d) => ({ ...d, hair: { ...d.hair, ...change } })),
    onFigure: (figure) => dressUp('Choose a figure', (d) => ({ ...d, figure })),
  };
  return <Theirs {...props} />;
}

/** One favorite for each part of the life; a part without one has the story's. */
function Parts({ parts }: { parts: Project['chapters'] }) {
  const commit = useApp((s) => s.commit);
  const choose = (chapterId: string, id: string | undefined) => {
    commit('Choose what they love', (draft) => {
      const c = draft.chapters.find((q) => q.id === chapterId);
      if (!c) return;
      if (id) c.favoriteId = id;
      else delete c.favoriteId;
    });
  };
  return (
    <div className="loves-parts">
      {parts.map((p) => (
        <label key={p.id} className="menu-part">
          <span>{p.title}</span>
          <select
            value={p.favoriteId ?? ''}
            onChange={(e) => choose(p.id, e.target.value || undefined)}
          >
            <option value="">Same</option>
            {FAVORITE_GROUPS.map((g) =>
              g.name ? (
                <optgroup key={g.id} label={g.name}>
                  {g.favorites.map(option)}
                </optgroup>
              ) : (
                g.favorites.map(option)
              ),
            )}
          </select>
        </label>
      ))}
    </div>
  );
}

const option = (f: Favorite) => (
  <option key={f.id} value={f.id}>
    {f.name}
  </option>
);
