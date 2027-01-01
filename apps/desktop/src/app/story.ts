/**
 * The story a box tells: what Watch plays, and what a saved keepsake holds. One place, so they agree.
 *
 * Working it out takes a moment, in a long story on a slow PC a whole second, and nobody is to wait for that after
 * pressing "Watch". So while nothing is going on at the table it is worked out ahead, a little at a time.
 */
import { atOnce, type InTurns } from '@recherish/engine';
import { type Played, paintedAhead, play, preparing, realFetched } from '@recherish/keepsake';
import type { Project } from '@recherish/schema';
import { type OurMusic, themeFor } from '@recherish/themes';
import { lettersFor } from './letters.ts';
import { ourMusic, songsOf } from './songs.ts';
import { useApp } from './store.ts';

/** The story of a box as it was at one moment: done, or begun. */
interface Telling {
  project: Project;
  music: OurMusic;
  work: InTurns<Played>;
  told?: Played;
}

/** The last ones asked for: the box as it is, and as it would be with one photo changed. */
const MOST = 3;
let stories: Telling[] = [];

function begun(project: Project): Telling {
  const music = ourMusic();
  let story = stories.find((s) => s.project === project && s.music === music);
  if (!story) {
    const spelled = project.reveal.kind === 'name';
    const work = preparing(
      project,
      themeFor(project.theme.themeId),
      spelled ? lettersFor(project) : undefined,
      songsOf(project),
    );
    story = { project, music, work };
  }
  stories = [story, ...stories.filter((s) => s !== story)].slice(0, MOST);
  return story;
}

/** What went wrong is not kept: the next one who asks begins anew, and hears of it. */
const forget = (story: Telling) => {
  stories = stories.filter((s) => s !== story);
};

/** The same box as it is now always gives the very same story. */
export function storyOf(project: Project): Played {
  const story = begun(project);
  try {
    story.told ??= atOnce(story.work);
    return story.told;
  } catch (err) {
    forget(story);
    throw err;
  }
}

/** Does a little more of a story. True when there is nothing left to do. */
export function tellOn(project: Project): boolean {
  const story = begun(project);
  if (story.told) return true;
  try {
    const turn = story.work.next();
    if (turn.done) story.told = turn.value;
    return turn.done === true;
  } catch {
    forget(story);
    return true;
  }
}

/** One turn takes hardly longer than this. With less time than that left it waits, or the table would jerk. */
const A_TURN_MS = 12;

/** Whether somebody just pressed or moved something, and the page hasn't been told yet. Only Edge and Chrome know. */
const touched = (): boolean => {
  const { scheduling } = navigator as Navigator & {
    scheduling?: { isInputPending?: (asked: { includeContinuous: boolean }) => boolean };
  };
  return scheduling?.isInputPending?.({ includeContinuous: true }) ?? false;
};

/** Does a little each time the PC has nothing else to do. `turn` says when to go on later. Gives back how to stop. */
function inQuiet(turn: () => 'on' | 'later' | 'done'): () => void {
  const go = (left: IdleDeadline) => {
    let now: ReturnType<typeof turn> = 'on';
    while (now === 'on' && left.timeRemaining() > A_TURN_MS && !touched()) now = turn();
    if (now !== 'done') idle = requestIdleCallback(go);
  };
  let idle = requestIdleCallback(go);
  return () => cancelIdleCallback(idle);
}

/** So long nobody has touched the table before its story is begun: whoever sorts photos or writes isn't done yet. */
const QUIET_MS = 1200;
let quiet: ReturnType<typeof setTimeout> | undefined;
let stop: (() => void) | undefined;
/** The box for which there is nothing more to be done ahead. */
let ready: Project | undefined;

/** Nothing is done ahead under somebody's hands. What was begun is kept, and goes on once it is quiet again. */
function wait(): void {
  clearTimeout(quiet);
  stop?.();
  quiet = stop = undefined;
  const { project, screen } = useApp.getState();
  if (screen !== 'table' || !project || project === ready) return;
  const mine = setTimeout(() => {
    stop = inQuiet(() => {
      if (!tellOn(project)) return 'on';
      const told = stories.find((s) => s.project === project)?.told;
      // A box that can't be told says so when they press "Watch".
      if (told)
        void realFetched(told.keepsake.line).then(() => {
          if (quiet === mine) stop = paintAhead(told, project);
        });
      return 'done';
    });
  }, QUIET_MS);
  quiet = mine;
}

/** What the story can't begin without. */
function paintAhead(told: Played, project: Project): () => void {
  const work = paintedAhead(told.keepsake.line);
  return inQuiet(() => {
    try {
      const turn = work.next();
      if (!turn.done) return turn.value === 'long' ? 'later' : 'on';
    } catch {
      // What can't be painted ahead is painted when it is needed.
    }
    ready = project;
    return 'done';
  });
}

if (typeof requestIdleCallback === 'function') {
  useApp.subscribe((state, was) => {
    const { project, screen } = state;
    if (project === was.project && screen === was.screen) return;
    if (screen !== 'table' || !project) {
      stories = [];
      ready = undefined;
    }
    wait();
  });
  const heard = { capture: true, passive: true };
  for (const touch of ['pointerdown', 'keydown', 'wheel']) addEventListener(touch, wait, heard);
  // Only while something is held: whoever goes to "Watch" shall find it there.
  const held = (e: PointerEvent) => {
    if (e.buttons) wait();
  };
  addEventListener('pointermove', held, heard);
}

/** Which of its songs a story has room for: `told` is the same story, to whatever songs. */
export function songsWithRoom(project: Project, told: Played): Set<string> {
  const { sounds } = play({ ...told.keepsake, songs: songsOf(project) }).timeline;
  return new Set(sounds.flatMap((s) => (s.kind === 'song' ? [s.source] : [])));
}
