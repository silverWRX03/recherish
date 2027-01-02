import type { Chapter, Occasion, Project } from '@recherish/schema';
import { once } from '@recherish/table';
import {
  FAVORITE_GROUPS,
  type Favorite,
  lookFor,
  type MadeOf,
  madeInstead,
  makingsOf,
  THEMES,
  themeFor,
} from '@recherish/themes';
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import {
  activitiesIn,
  activitiesSaid,
  activityId,
  activityIn,
  colorsEverywhere,
  colorsHereOnly,
  giveColors,
  putIn,
  REASONS,
  stagesOf,
  stagesWith,
  takeOut,
} from '../app/levels.ts';
import { change } from '../app/store.ts';
import { OnItsGround, Sign } from './Activity.tsx';
import { Sheet } from './Sheet.tsx';
import { Colors, Looks } from './Theirs.tsx';
import { themePicture } from './themePicture.ts';
import '../styles/levels.css';

/** Each theme in a few words: what one would see of it. */
const LOOKS_LIKE: Readonly<Record<string, string>> = {
  celebration: 'Cream paper and confetti',
  party: 'Bright colors, foil balloons',
  'golden-hour': 'Evening sun, slow and warm',
  postcards: 'A road map and stamps',
  remembrance: 'Soft light, very quiet',
  'family-table': 'Warm wood, like this table',
};

const reasonOf = (p: Project) => REASONS.find((r) => r.id === p.meta.occasion)?.label ?? '';

/** The three levels in one line, where the box's name stands at the table. */
export function Trail({ project }: { project: Project }) {
  const said = [reasonOf(project), themeFor(project.theme.themeId).name];
  if (project.chapters.length) said.push(activitiesSaid(activitiesIn(project).map((a) => a.name)));
  return (
    <span className="box-name-levels">
      {said.map((words, i) => (
        <span key={words}>
          {i ? <i aria-hidden="true">›</i> : null}
          {words}
        </span>
      ))}
    </span>
  );
}

/** What lies on the sheet: all three levels, every activity there is, or the one in a stage. */
type Page = { kind: 'all' } | { kind: 'pick' | 'one'; stage: string };

/**
 * Reason, theme and activities, all on one page (Decided #61). Whatever is pressed counts at once. The reason and
 * the name are the lid's own business, so the table writes them.
 */
export function Levels({
  project,
  onReason,
  onTheme,
  onLid,
  onClose,
}: {
  project: Project;
  onReason: (reason: Occasion) => void;
  onTheme: (id: string) => void;
  /** The way to the name and the dates. */
  onLid: () => void;
  onClose: () => void;
}) {
  const [page, setPage] = useState<Page>({ kind: 'all' });
  // Each sheet gives the cursor back to the one before it, which is gone by then: in the end it goes where it came from.
  const [from] = useState(() => document.activeElement);
  useEffect(() => () => queueMicrotask(() => from instanceof HTMLElement && from.focus()), [from]);
  const back = () => setPage({ kind: 'all' });
  const stages = stagesOf(project);
  const stage = page.kind === 'all' ? undefined : stages.find((c) => c.id === page.stage);

  if (stage && page.kind === 'pick') {
    return (
      <Pick
        project={project}
        stage={stage}
        onBack={back}
        onPicked={() => setPage({ kind: 'one', stage: stage.id })}
      />
    );
  }
  const activity = stage && activityIn(project, stage);
  if (stage && activity) {
    return (
      <One
        project={project}
        stage={stage}
        activity={activity}
        onStage={(id) => setPage({ kind: 'one', stage: id })}
        onBack={back}
      />
    );
  }

  const suits = lookFor(project.meta.occasion);
  const theme = themeFor(project.theme.themeId);
  return (
    <Sheet
      title={project.meta.title}
      about="all"
      wide="all"
      onClose={onClose}
      beside={
        <button type="button" className="button button--line" onClick={once(onLid)}>
          Name & dates
        </button>
      }
    >
      <ol className="levels">
        <Level name="Reason">
          <div className="level-chips">
            {REASONS.map((r) => {
              const on = r.id === project.meta.occasion;
              return (
                <button
                  key={r.id}
                  type="button"
                  aria-pressed={on}
                  className={`chip ${on ? 'chip--on' : ''}`}
                  onClick={() => on || onReason(r.id)}
                >
                  {r.label}
                </button>
              );
            })}
          </div>
        </Level>
        <Level name="Theme" hint="How all of it looks">
          <div className="level-themes">
            {[suits, ...THEMES.filter((t) => t !== suits)].map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={t.id === theme.id}
                className="theme"
                data-look={t.id}
                onClick={() => t.id === theme.id || onTheme(t.id)}
              >
                <img className="theme-picture" src={themePicture(t.id)} alt="" />
                <b>{t.name}</b>
                <small>{LOOKS_LIKE[t.id]}</small>
                {t === suits ? <span className="theme-suits">Suits it</span> : null}
              </button>
            ))}
          </div>
        </Level>
        <Level
          name="Activities"
          hint={stages.length ? 'Leave a stage empty to keep the theme' : 'Add photos first'}
        >
          {stages.length ? (
            <div className="level-stages">
              {stages.map((c) => (
                <Stage
                  key={c.id}
                  stage={c}
                  activity={activityIn(project, c)}
                  theme={theme}
                  onPress={(kind) => setPage({ kind, stage: c.id })}
                />
              ))}
            </div>
          ) : null}
        </Level>
      </ol>
    </Sheet>
  );
}

function Level({ name, hint, children }: { name: string; hint?: string; children: ReactNode }) {
  return (
    <li className="level">
      <h3>{name}</h3>
      {hint ? <span className="level-hint">{hint}</span> : null}
      {children}
    </li>
  );
}

/** A stage of their life, as the keepsake will show it: in its activity, or in the theme. */
function Stage({
  stage,
  activity,
  theme,
  onPress,
}: {
  stage: Chapter;
  activity: Favorite | undefined;
  theme: { id: string; name: string };
  onPress: (kind: 'pick' | 'one') => void;
}) {
  return (
    <button
      type="button"
      className={`stage ${activity ? '' : 'stage--empty'}`}
      data-stage={stage.order}
      onClick={once(() => onPress(activity ? 'one' : 'pick'))}
    >
      <b>{stage.title}</b>
      <small>{stage.subtitle}</small>
      <span className="stage-place">
        {activity ? (
          <OnItsGround of={activity} />
        ) : (
          <>
            <img className="stage-picture" src={themePicture(theme.id)} alt="" />
            <span className="stage-theme">{theme.name}</span>
          </>
        )}
      </span>
      <span className="stage-does">
        {activity ? (
          <>
            {activity.name} <i>Change</i>
          </>
        ) : (
          '+ Activity'
        )}
      </span>
    </button>
  );
}

/** Those that are alike together; the one that is no activity at all comes last. */
const GROUPS = [
  ...FAVORITE_GROUPS.filter((g) => g.name),
  ...FAVORITE_GROUPS.filter((g) => !g.name).map((g) => ({ ...g, name: 'None of these' })),
];

/** Every activity there is, with a box to type in. */
function Pick({
  project,
  stage,
  onBack,
  onPicked,
}: {
  project: Project;
  stage: Chapter;
  onBack: () => void;
  onPicked: () => void;
}) {
  const [typed, setTyped] = useState('');
  const box = useRef<HTMLInputElement>(null);
  const looked = typed.trim().toLowerCase();
  const groups = GROUPS.map((g) => ({
    ...g,
    favorites: g.favorites.filter((f) => f.name.toLowerCase().includes(looked)),
  })).filter((g) => g.favorites.length);
  const [firstOf] = groups.flatMap((g) => g.favorites);
  const pick = (of: Favorite) => {
    if (of.id !== activityId(project, stage))
      change('Add an activity', (draft) => putIn(draft, stage.id, of.id));
    onPicked();
  };
  return (
    <Sheet
      title={`An activity for ${stage.title}`}
      about="pick"
      wide="all"
      done="Back"
      first={box}
      onClose={onBack}
      beside={
        <input
          ref={box}
          className="find"
          type="search"
          value={typed}
          placeholder="Type to find"
          aria-label="Type to find"
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setTyped(e.target.value)}
          // With something typed, the first one found is what they mean.
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || !looked || !firstOf) return;
            // It is done with this press: the button that has the cursor next isn't to hear of it.
            e.preventDefault();
            pick(firstOf);
          }}
        />
      }
    >
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the arrows are a shortcut; the Tab key goes through them all. */}
      <div className="activities" onKeyDown={lookAround}>
        {groups.map((g) => (
          <section key={g.id} aria-label={g.name}>
            <h3>{g.name}</h3>
            <div className="activities-row">
              {g.favorites.map((f) => (
                <button key={f.id} type="button" className="activity" onClick={once(() => pick(f))}>
                  <Sign of={f} />
                  {f.name}
                </button>
              ))}
            </div>
          </section>
        ))}
        {groups.length ? null : <p>Nothing by that name.</p>}
      </div>
    </Sheet>
  );
}

const MADE: Record<'paper' | MadeOf, string> = {
  paper: 'Paper',
  clay: 'Clay',
  watercolor: 'Watercolor',
  real: 'Real',
};

/** The activity in a stage: its colors, when they did it, what it is made of, and how whoever is drawn looks. */
function One({
  project,
  stage,
  activity,
  onStage,
  onBack,
}: {
  project: Project;
  stage: Chapter;
  activity: Favorite;
  /** The card goes on with another stage of the same activity. */
  onStage: (id: string) => void;
  onBack: () => void;
}) {
  const { id, name } = activity;
  const its = stagesWith(project, id);
  const making = makingsOf(project).find((m) => m.favorite.id === id);
  const { team } = activity.wears;
  const colors = team && ([team[0][0], team[1][0]] as [string, string]);
  /** Nobody else has these: it has its own, or all the others have. */
  const onlyHere =
    stage.colors !== undefined ||
    (its.length > 1 && its.every((c) => c.id === stage.id || c.colors !== undefined));
  /** One press for each stage they did it in. The last one it is in goes with "Remove". */
  const toggle = (to: Chapter) => {
    if (!its.some((c) => c.id === to.id)) {
      change('Add an activity', (draft) => putIn(draft, to.id, id, stage.id));
      return;
    }
    const rest = its.filter((c) => c.id !== to.id);
    if (!rest.length) return;
    change('Remove an activity', (draft) => takeOut(draft, to.id));
    if (to.id === stage.id) onStage((rest[0] as Chapter).id);
  };
  return (
    <Sheet
      title={`${name}, ${stage.title}`}
      about="one"
      wide="all"
      onClose={onBack}
      foot={
        <button
          type="button"
          className="button button--line sheet-aside"
          onClick={once(() => {
            change('Remove an activity', (draft) => takeOut(draft, stage.id));
            onBack();
          })}
        >
          Remove
        </button>
      }
    >
      <div className="card">
        <div className="card-picture">
          <OnItsGround of={activity} />
        </div>
        <div>
          <Colors
            of={activity}
            onPick={(to) => change('Choose colors', (draft) => giveColors(draft, stage.id, to))}
          >
            {colors && its.length > 1 ? (
              <span className="card-choices">
                <Chip
                  on={its.every((c) => !c.colors)}
                  onPress={() =>
                    its.some((c) => c.colors) &&
                    change('Choose colors', (draft) => colorsEverywhere(draft, stage.id, colors))
                  }
                >
                  The same everywhere
                </Chip>
                <Chip
                  on={onlyHere}
                  onPress={() =>
                    onlyHere ||
                    change('Choose colors', (draft) => colorsHereOnly(draft, stage.id, colors))
                  }
                >
                  Only here
                </Chip>
              </span>
            ) : null}
          </Colors>
          <fieldset className="card-row">
            <legend>When they did it</legend>
            <span className="card-choices">
              {stagesOf(project).map((c) => {
                const on = its.some((s) => s.id === c.id);
                const other = on ? undefined : activityIn(project, c);
                return (
                  <Chip key={c.id} on={on} onPress={() => toggle(c)}>
                    {c.title}
                    {other ? <small> now {other.name}</small> : null}
                  </Chip>
                );
              })}
            </span>
          </fieldset>
          {making ? (
            <fieldset className="card-row">
              <legend>Made of</legend>
              <span className="card-choices">
                {making.choices.map((made) => (
                  <label key={made} className={`stuff stuff--${made}`}>
                    <input
                      type="radio"
                      name="made-of"
                      checked={made === making.now}
                      onChange={() =>
                        change('Choose what it is made of', (draft) => {
                          draft.theme = madeInstead(draft, id, made);
                        })
                      }
                    />
                    {MADE[made]}
                  </label>
                ))}
              </span>
            </fieldset>
          ) : null}
          <Looks of={activity} dress={project.theme.dress} />
        </div>
      </div>
    </Sheet>
  );
}

function Chip({
  on,
  onPress,
  children,
}: {
  on: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className={`chip ${on ? 'chip--on' : ''}`}
      onClick={once(onPress)}
    >
      {children}
    </button>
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
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>('button')];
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
