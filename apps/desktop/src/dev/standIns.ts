/**
 * Development only. Stand-in photos drawn in code, clearly marked as stand-ins, so the table can be
 * tried and tested without anyone's real family photos. Open the app with `?standins=240`, and add
 * `&movies=3` for a few stand-in home movies too (`standInMovies.ts`). `&loves=soccer` chooses what
 * the keepsake is built around, `&loves=soccer,soccer,guitar` one for each part of the life, and
 * `&name=Jackson` another made-up name, `&words=Class of 2026` other words in the middle. `&life=work`
 * is a working life, `&life=baby` a first year, and so on (`standInLives.ts`). `&years=-43` is the same life so
 * many years earlier, and `&wrote=7` has notes from more people. `&undated=40` makes that many old scans nobody dated instead of six, and
 * `&bundles=12,8` says which of them came together: the first twelve, and the next eight.
 *
 * They follow a made-up child, Emma, from before she was born to 18 (`scenes.ts`): she grows taller
 * from photo to photo, birthdays have a cake with the right number of candles, and a few backs carry
 * a note.
 */
import { rng } from '@recherish/engine';
import type { Dress, Project } from '@recherish/schema';
import { useEffect, useRef } from 'react';
import { arrangeStory } from '../app/letters.ts';
import { useApp } from '../app/store.ts';
import { PH, PW } from './people.ts';
import { type Child, SCENES, type Scene, type SceneName } from './scenes.ts';
import { momentsOf, standInLife } from './standInLives.ts';

export const STAND_IN_BIRTHDAY = '2008-05-12';
/**
 * When a made-up box was begun: today, but never after this day. A graduation's box says "Class of 2027" from January
 * on and nothing in the fall before, so with the day of today the same made-up life told another story every year.
 */
const LATEST = '2026-12-01T18:00:00.000Z';
const begun = (): string => {
  const now = new Date().toISOString();
  return now < LATEST ? now : LATEST;
};
const FLAG = 'recherish.standins.done';

/** The same life in another time: so many years later, or earlier. */
const movedYears = (): number => Number(new URLSearchParams(location.search).get('years')) || 0;

export function standInCount(): number {
  if (!import.meta.env.DEV) return 0;
  const n = Number(new URLSearchParams(location.search).get('standins'));
  return Number.isFinite(n) && n > 0 ? Math.min(n, 2000) : 0;
}

/** On the boxes screen: make Emma's box once per browser tab. */
export function useStandInBox() {
  const { screen, newBox } = useApp();
  useEffect(() => {
    if (!standInCount() || screen !== 'boxes' || sessionStorage.getItem(FLAG)) return;
    sessionStorage.setItem(FLAG, 'box');
    const asked = new URLSearchParams(location.search);
    const name = asked.get('name') ?? 'Emma';
    const words = asked.get('words');
    const life = standInLife();
    if (life) {
      void newBox({ ...life.lid, ...(words ? { words } : {}) }, begun());
      return;
    }
    void newBox(
      {
        subjects: name.split('&').map((q) => q.trim()),
        occasion: 'graduation',
        birthday: inItsYear(STAND_IN_BIRTHDAY),
        ...(words ? { words } : {}),
      },
      begun(),
    );
  }, [screen, newBox]);
}

/** On an empty table: tip the stand-ins out, then write a few notes on their backs. */
export function useStandIns(
  project: Project,
  addFiles: (files: File[]) => Promise<void>,
  busy: boolean,
) {
  const started = useRef(false);
  useEffect(() => {
    const n = standInCount();
    if (!n || started.current || busy || project.assets.length) return;
    if (sessionStorage.getItem(FLAG) !== 'box') return;
    started.current = true;
    sessionStorage.setItem(FLAG, 'photos');
    void (async () => {
      // Home movies too, when asked for (`&movies=3`): recording them takes as long as they last.
      // Loaded only then, so the app itself never carries them.
      const movieCount = Number(new URLSearchParams(location.search).get('movies')) || 0;
      const [photos, movies] = await Promise.all([
        makeStandIns(n),
        movieCount > 0
          ? import('./standInMovies.ts').then((m) => m.makeStandInMovies(m.standInMovieCount()))
          : [],
      ]);
      await addFiles([...photos, ...movies]);
      writeSampleNotes();
      // For the tests: all of them are in the box now, and so are the notes.
      document.documentElement.dataset.standIns = 'there';
    })();
  }, [project.assets.length, addFiles, busy]);
}

/** `2008-05-12`, or `IMG_20080512`, in the year it is moved to. */
const inItsYear = (day: string): string =>
  day.replace(/\d{4}/, (y) => String(Number(y) + movedYears()));

interface SampleNote {
  match: string;
  note: string;
  author?: string;
}

const NOTES: SampleNote[] = [
  { match: 'IMG_20080210', note: 'The week we found out about you.', author: 'Dad' },
  {
    match: 'IMG_20090512',
    note: 'You put your whole hand in the cake, then looked at us to see if that was allowed.',
    author: 'Mom',
  },
  {
    match: 'IMG_20130903',
    note: 'First day of school. You didn’t look back once. I sat in the car for ten minutes.',
    author: 'Dad',
  },
  {
    match: 'IMG_20240617',
    note: 'Your first drive alone. I watched the corner long after you turned.',
    author: 'Mom',
  },
];

/** With `&wrote=7`: so many of them as well, each by somebody else, and the first by nobody who said so. */
const MORE_NOTES: SampleNote[] = [
  { match: 'IMG_20100512', note: 'Two candles, and three tries.' },
  {
    match: 'IMG_20110512',
    note: 'I baked that cake at five in the morning and drove two hours with it on my lap.',
    author: 'Grandma',
  },
  {
    match: 'IMG_20120512',
    note: 'You asked me if I was ever four. I said yes, but only for a year.',
    author: 'Grandpa',
  },
  {
    match: 'IMG_20140512',
    note: 'Six already! You taught me the card game, and then you beat me at it.',
    author: 'Aunt Rosa',
  },
  {
    match: 'IMG_20160512',
    note: 'You wanted a real toolbox. I still have the birdhouse you made with it.',
    author: 'Uncle Ben',
  },
  { match: 'IMG_20180512', note: 'I let you win. (I did not.)', author: 'Sam' },
  {
    match: 'IMG_20200512',
    note: 'We sang through the window that year, and you sang back.',
    author: 'Nana Jo',
  },
];

function writeSampleNotes() {
  const { project, commit } = useApp.getState();
  if (!project) return;
  const byName = new Map(project.assets.map((a) => [a.originalName ?? '', a.id]));
  commit('Write on the back', (draft) => {
    const more = Number(new URLSearchParams(location.search).get('wrote')) || 0;
    for (const s of [...NOTES, ...MORE_NOTES.slice(0, more)]) {
      const name = [...byName.keys()].find((k) => k.startsWith(inItsYear(s.match)));
      const assetId = name ? byName.get(name) : undefined;
      const node = draft.nodes.find((x) => x.kind !== 'note' && x.assetId === assetId);
      if (node && node.kind !== 'note') {
        node.back = {
          note: s.note,
          ...(s.author ? { author: s.author } : {}),
          writtenAt: '2026-12-20',
          inStory: true,
        };
      }
    }
  });
  // Which of the old scans came together, for sorting them.
  const bundles = new URLSearchParams(location.search).get('bundles');
  if (bundles) {
    const came = bundles.split(',').flatMap((n, i) => Array<number>(Number(n)).fill(i + 1));
    commit('Which came together', (draft) => {
      const scans = draft.assets.filter((a) => a.originalName?.startsWith('scan_'));
      scans.sort((a, b) => (a.originalName ?? '').localeCompare(b.originalName ?? ''));
      scans.forEach((a, i) => {
        const bundle = came[i];
        if (bundle) a.bundle = bundle;
        else delete a.bundle;
      });
    });
  }
  // The notes are in the story now: rebuild stops so each one gets its moment.
  const p = useApp.getState().project;
  if (p) useApp.getState().commit('Arrange the story', () => arrangeStory(p));
  const asked = new URLSearchParams(location.search);
  const loves = asked.get('loves')?.split(',') ?? [];
  if (!loves.length) return;
  commit('What they love', (draft) => {
    if (loves[0]) draft.theme.favoriteId = loves[0];
    // ?made=clay, or watercolor; and ?made=clay,paper,real for one after the other of what they love
    const made = asked.get('made')?.split(',') ?? [];
    if (made.length > 1)
      draft.theme.madeFor = Object.fromEntries(loves.map((l, i) => [l, made[i] ?? 'paper']));
    else if (made[0]) draft.theme.madeOf = made[0];
    // Dressed for a look: ?team=1d4ed8,ffffff&skin=a9693f&hair=long,8a4b2a&figure=male
    const [first, second] = asked.get('team')?.split(',') ?? [];
    const skin = asked.get('skin');
    const [worn, hairColor] = asked.get('hair')?.split(',') ?? [];
    const figure = asked.get('figure');
    if (first || skin || worn || hairColor || figure) {
      draft.theme.dress = {
        ...(skin ? { skin: `#${skin}` } : {}),
        ...(worn || hairColor
          ? {
              hair: {
                ...(worn ? { worn: worn as NonNullable<Dress['hair']>['worn'] } : {}),
                ...(hairColor ? { color: `#${hairColor}` } : {}),
              },
            }
          : {}),
        ...(figure === 'female' || figure === 'male' ? { figure } : {}),
        ...(first && second
          ? { teams: Object.fromEntries(loves.map((l) => [l, [`#${first}`, `#${second}`]])) }
          : {}),
      };
    }
    if (loves.length < 2) return;
    // An empty one leaves that part to the look: ?loves=,soccer,
    for (const c of draft.chapters) {
      const own = loves[c.order] ?? loves[loves.length - 1];
      if (own) c.favoriteId = own;
    }
  });
}

// ---- Drawing -------------------------------------------------------------------------------------

interface Shot {
  date: Date;
  age: number;
  kind: 'before' | 'birthday' | 'school' | 'snow' | 'beach' | 'park' | 'home' | 'drive' | 'grad';
}

function plan(n: number): Shot[] {
  const life = standInLife();
  if (life) {
    return momentsOf(life, n).map(({ date, age }) => {
      const month = date.getMonth();
      const summer = month >= 5 && month <= 7;
      return {
        date,
        age,
        kind: age < 0 ? 'before' : summer ? 'beach' : month < 2 ? 'snow' : 'home',
      };
    });
  }
  const r = rng(2008, 'stand-in plan');
  const birth = new Date(2008, 4, 12);
  const shots: Shot[] = [];
  const add = (date: Date, kind: Shot['kind']) => {
    const age = Math.floor((date.getTime() - birth.getTime()) / (365.25 * 86_400_000));
    shots.push({ date, age, kind });
  };
  // Before she was born.
  add(new Date(2008, 1, 10, 19, 30), 'before');
  for (let i = 0; i < 6; i++)
    add(new Date(2006 + Math.floor(i / 3), r.int(0, 11), r.int(1, 27), r.int(9, 19)), 'before');
  // Every birthday, and the first day of school from age 5.
  for (let a = 1; a <= 18; a++) add(new Date(2008 + a, 4, 12, 16, 0), 'birthday');
  for (let a = 5; a <= 17; a++) add(new Date(2008 + a, 8, 3, 7, 45), 'school');
  add(new Date(2024, 5, 17, 18, 20), 'drive');
  add(new Date(2026, 5, 6, 11, 0), 'grad');
  // The rest: more photos when she was small, as in every family.
  const rest = Math.max(0, n - shots.length - 6);
  const weights = Array.from({ length: 18 }, (_, a) => 1.8 - a * 0.07);
  const total = weights.reduce((s, w) => s + w, 0);
  for (let i = 0; i < rest; i++) {
    let pick = r.next() * total;
    let age = 0;
    while (age < 17 && pick > (weights[age] as number)) pick -= weights[age++] as number;
    const day = new Date(birth.getTime() + (age + r.next()) * 365.25 * 86_400_000);
    day.setHours(r.int(8, 19), r.int(0, 59));
    const m = day.getMonth();
    const kind: Shot['kind'] =
      m === 11 || m <= 1
        ? 'snow'
        : m >= 5 && m <= 7
          ? r.next() > 0.5
            ? 'beach'
            : 'park'
          : r.next() > 0.5
            ? 'home'
            : 'park';
    add(day, kind);
  }
  return shots.slice(0, Math.max(n - 6, 1));
}

export async function makeStandIns(n: number): Promise<File[]> {
  await document.fonts.load('24px "Plus Jakarta Sans Variable"').catch(() => {});
  const shots = plan(n);
  const files: File[] = [];
  const choose = chooser();
  for (let i = 0; i < shots.length; i++) {
    const s = shots[i] as Shot;
    const portrait = rng(i, 'shape').next() < 0.34;
    const when = {
      age: s.age,
      year: s.date.getFullYear() + movedYears(),
      before: s.kind === 'before',
    };
    const blob = await drawPhoto(choose(s), when, i, portrait);
    files.push(new File([blob], `${stamp(s.date)}.jpg`, { type: 'image/jpeg', lastModified: 0 }));
  }
  // A few photos nobody dated: old scans.
  const asked = Number(new URLSearchParams(location.search).get('undated'));
  for (let i = 0; i < (asked > 0 ? Math.min(asked, 500) : Math.min(6, n)); i++) {
    const age = 2 + (i % 16);
    const scene = choose({ date: new Date(2010, 0, 1), age, kind: 'home' });
    const blob = await drawPhoto(scene, { age, year: 2010 }, SCANS + i, false);
    files.push(
      new File([blob], `scan_${String(i + 41).padStart(4, '0')}.jpg`, {
        type: 'image/jpeg',
        lastModified: 0,
      }),
    );
  }
  return files;
}

function stamp(d: Date): string {
  const p = (v: number) => String(v).padStart(2, '0');
  return `IMG_${d.getFullYear() + movedYears()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}00`;
}

/** The made-up child: Emma has a ponytail, and any other name short hair. */
export function standInChild(): Child & { name: string } {
  const asked = new URLSearchParams(location.search);
  const name = asked.get('name') ?? 'Emma';
  const skin = asked.get('skin');
  const color = asked.get('hair')?.split(',')[1];
  return {
    name,
    tail: name === 'Emma',
    skin: skin ? `#${skin}` : '#e2ad86',
    hair: color ? `#${color}` : '#4a2f20',
  };
}

/** What a photo could show, by the day it was taken and how old the child was. */
function choices(s: Shot): SceneName[] {
  const { age } = s;
  switch (s.kind) {
    case 'before':
      return ['stroll', 'dusk', 'lights', 'road', 'camp'];
    case 'birthday':
      return [age === 1 || age === 18 || age % 3 === 1 ? 'candles' : 'party'];
    case 'school':
      return [age <= 11 && age % 2 === 0 ? 'bus' : 'gate'];
    case 'drive':
      return ['road'];
    case 'grad':
      return ['grad'];
    case 'snow':
      return age >= 2 && age <= 13 ? ['snowman', 'snowwalk'] : ['snowwalk'];
    case 'beach':
      if (age < 2) return ['waves'];
      if (age <= 9) return ['castle', 'waves'];
      return age <= 12 ? ['waves', 'dog'] : ['jump', 'sunset', 'waves'];
    case 'park':
      if (age < 1) return ['cradle'];
      if (age < 2) return ['steps'];
      if (age < 5) return ['dog', 'ball', 'steps'];
      return age <= 12 ? ['bike', 'team', 'ball', 'dog'] : ['ball', 'sunset', 'dog'];
    default:
      if (age < 1) return ['cradle'];
      if (age <= 10) return ['story', 'kitchen'];
      return age <= 13 ? ['kitchen', 'dog'] : ['stage', 'kitchen', age >= 16 ? 'lights' : 'sunset'];
  }
}

/** A scene for each photo: of those that fit, the one seen least so far, so few look alike. */
function chooser() {
  const seen = new Map<SceneName, number>();
  return (s: Shot): SceneName => {
    const fits = choices(s);
    const least = Math.min(...fits.map((f) => seen.get(f) ?? 0));
    const scene = fits.find((f) => (seen.get(f) ?? 0) === least) as SceneName;
    seen.set(scene, least + 1);
    return scene;
  };
}

/** From this number on they are old scans. */
const SCANS = 9000;

/** One stand-in photo: a scene, the light of its hour, and the camera of its day. */
export async function drawPhoto(
  name: SceneName,
  s: { age: number; year: number; before?: boolean },
  index: number,
  portrait: boolean,
): Promise<Blob> {
  const child = standInChild();
  const scene: Scene = SCENES[name];
  const tallOne = portrait && !scene.wide;
  // Old scans are each cut a little differently, or two of one scene would be taken for copies.
  const cut = index >= SCANS ? 26 * (1 + (index % 12)) : 0;
  const w = (tallOne ? 900 : 1200) - cut;
  const h = tallOne ? 1200 : 900;
  const c = new OffscreenCanvas(w, h);
  const g = c.getContext('2d') as OffscreenCanvasRenderingContext2D;
  const r = rng(index, 'stand-in scene');
  const scale = h / PH;
  // A tall photo is the middle of a wide one, around what matters.
  const across = w / scale;
  const left = Math.min(Math.max((scene.middle ?? PW / 2) - across / 2, 0), PW - across);
  g.save();
  if (index >= SCANS) {
    // And each shows more or less of the picture.
    const near = 1.05 + 0.4 * rng(index, 'scan').next();
    g.translate(-(near - 1) * w * r.next(), -(near - 1) * h * r.next());
    g.scale(near, near);
  }
  if (name !== 'team' && r.next() < 0.5) {
    g.translate(w, 0);
    g.scale(-1, 1);
  }
  g.scale(scale, scale);
  g.translate(-left, 0);
  scene.draw(g, { age: s.age, child, r: () => r.next() });
  g.restore();

  // The hour: a little warmer or cooler from one photo to the next.
  g.globalCompositeOperation = 'soft-light';
  g.fillStyle = r.next() < 0.5 ? 'rgba(255,190,120,0.16)' : 'rgba(150,190,255,0.12)';
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
  // The camera of the day: prints from before about 2011 have faded and warmed a little.
  if (s.year < 2011) {
    g.fillStyle = 'rgba(255,214,170,0.1)';
    g.fillRect(0, 0, w, h);
  }
  // The lens: a touch darker in the corners.
  const v = g.createRadialGradient(w / 2, h / 2, h * 0.5, w / 2, h / 2, Math.max(w, h) * 0.72);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(30,14,14,0.2)');
  g.fillStyle = v;
  g.fillRect(0, 0, w, h);

  // For the Store's pictures: there the words beside them say that everybody in them is drawn.
  if (new URLSearchParams(location.search).has('unmarked'))
    return c.convertToBlob({ type: 'image/jpeg', quality: 0.9 });

  g.font = `600 ${Math.round(h * 0.02)}px "Plus Jakarta Sans Variable", sans-serif`;
  g.fillStyle = 'rgba(255,255,255,0.72)';
  g.shadowColor = 'rgba(0,0,0,0.45)';
  g.shadowBlur = 6;
  const who = s.before ? `before ${child.name}` : `${child.name}, age ${s.age}`;
  g.fillText(`Stand-in photo · ${who}`, h * 0.028, h * 0.974);
  return c.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
}
