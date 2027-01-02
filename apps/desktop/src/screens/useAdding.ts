/**
 * Adding photos and movies to the box on the table: from files the browser was given, or straight
 * from the PC in the app. Both end the same way, with the new prints handed to the table.
 */
import type { Project } from '@recherish/schema';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Came } from '../app/bundles.ts';
import { fault } from '../app/faults.ts';
import { addFromPC, choose, type Held, keptForTheNext, letGo, onDrag } from '../app/fromPC.ts';
import { type Importing, type ImportResult, importFiles, type Question } from '../app/importer.ts';
import type { MediaCache } from '../app/media.ts';
import { keptOnPC, troubleOf } from '../app/storage.ts';
import { useApp, whileAdding } from '../app/store.ts';
import { asOne, whatToSay } from '../app/whatToSay.ts';
import { isSound } from './dropped.ts';

type Run = (box: Project, known: ReadonlySet<string>, how: Importing) => Promise<ImportResult>;

/** What was dropped or chosen at one time. */
interface Lot {
  run: Run;
  /** Its turn won't come any more. */
  letGo?: () => void;
}

/** What lies over the table: a sheet of paper, the lid, or the story. */
export type Over = 'sheet' | 'lid' | 'story';

/** What was let go of over the window: files in a browser, a number in the app. */
type Dropped = File[] | Held;

export interface Adding {
  busy: boolean;
  /** The smallest pictures of the prints that have landed, the newest last. */
  pile: string[];
  count: { done: number; total: number } | null;
  /** What the person is being asked, and where the answer goes. */
  question: (Question & { answer(yes: boolean): void }) | null;
  /** Something is held over the window, and this is said of it. */
  dropping: string | null;
  setDropping(over: boolean): void;
  addFiles(files: File[]): Promise<void>;
  /** Files were let go of at this place of the page. */
  drop(files: File[], at: Place): void;
  /** Opens Windows' own chooser, in the app. */
  chooseOnPC(folders: boolean): void;
  stop(): void;
}

/** How many prints the pile shows. */
const PILE = 37;

/** Said of a lot that is dropped while another one is still coming in. */
const NEXT = 'These come next.';
/** Said of what has to wait, and until when. */
const AFTER = {
  lid: 'They come in when the lid is on.',
  story: 'They come in after the story.',
  shelf: 'They come in when the box opens.',
} as const;
export const WHEN_IT_OPENS = AFTER.shelf;
const WAITS: readonly (string | null)[] = [NEXT, ...Object.values(AFTER)];

interface Place {
  x: number;
  y: number;
}

export function useAdding(
  media: MediaCache,
  /** A sheet makes way for photos. Under the lid and behind the story they wait until it is closed. */
  over: Over | null,
  putSheetAway: () => void,
  /** What was added, with the folder each was in and the year of its file: known only now. */
  onArrived: (came: Came[]) => void,
  /** Nothing but sounds was dropped, at this place of the table. It tells when they are taken care of. */
  onSounds: (sounds: (File | number)[], at?: Place) => Promise<void>,
): Adding {
  const setProblem = useApp((s) => s.setProblem);
  const [busy, setBusy] = useState(false);
  const [pile, setPile] = useState<string[]>([]);
  const [count, setCount] = useState<Adding['count']>(null);
  const [question, setQuestion] = useState<Adding['question']>(null);
  const [held, setDropping] = useState(false);
  const going = useRef<AbortController | null>(null);

  /** Those that wait until the ones before them are in. */
  const line = useRef<Lot[]>([]);
  const underWay = useRef<Promise<void>>(Promise.resolve());

  const add = useCallback(
    async (first: Lot) => {
      const stop = new AbortController();
      going.current = stop;
      // What was said of the ones before.
      if (useApp.getState().notOpened.length) setProblem(null);
      setBusy(true);
      setPile([]);
      const ask = (q: Question) =>
        new Promise<boolean>((resolve) => {
          const answer = (yes: boolean) => {
            stop.signal.removeEventListener('abort', no);
            setQuestion(null);
            resolve(yes);
          };
          const no = () => answer(false);
          stop.signal.addEventListener('abort', no);
          setQuestion({ ...q, answer });
        });
      const how = {
        onPhoto: (url: string) => setPile((prev) => [...prev.slice(1 - PILE), url]),
        onCount: (done: number, total: number) => setCount({ done, total }),
        ask,
        stop: stop.signal,
        copyIn: useApp.getState().copyAll,
      };
      const lots: ImportResult[] = [];
      let broke: string | null = null;
      for (let lot: Lot | undefined = first; lot; lot = line.current.shift()) {
        // As the box is now: those of the lot before are in it.
        const box = useApp.getState().project;
        if (!box || stop.signal.aborted) {
          lot.letGo?.();
          continue;
        }
        setCount(null);
        const known = new Set(
          box.assets.map((a) => a.contentHash).filter((h): h is string => Boolean(h)),
        );
        try {
          const result = await lot.run(box, known, how);
          lots.push(result);
          if (result.again?.length) media.foundAgain(result.again);
          if (result.came.length) onArrived(result.came);
        } catch (err) {
          fault('add', err);
          broke =
            troubleOf(err) === 'away'
              ? 'This box can’t be reached just now.'
              : 'Those photos couldn’t be added. Try again?';
        }
      }
      going.current = null;
      setBusy(false);
      setCount(null);
      setTimeout(() => setPile([]), 900);
      // Ready first, then said: they may have the next ones in their hand while they read it.
      const all = asOne(lots);
      const said = broke ?? whatToSay(all);
      // Of a full PC it would name the wrong ones.
      if (said) setProblem(said, !broke && all.ended === 'finished' ? all.notOpened : []);
      else if (WAITS.includes(useApp.getState().problem)) setProblem(null);
    },
    [onArrived, setProblem, media],
  );

  /**
   * One lot after the other: whoever drops a second folder meanwhile has done their part, and it comes in by
   * itself. Whoever closes the box, or the window, waits until what has landed is on the table.
   */
  const start = useCallback(
    (run: Run, letGo?: () => void): Promise<void> => {
      const lot: Lot = letGo ? { run, letGo } : { run };
      if (going.current) {
        line.current.push(lot);
        setProblem(NEXT);
        return underWay.current;
      }
      if (!useApp.getState().project) {
        letGo?.();
        return Promise.resolve();
      }
      const done = add(lot);
      underWay.current = done;
      whileAdding(() => {
        going.current?.abort();
        return done;
      });
      return done;
    },
    [add, setProblem],
  );

  const addHeld = useCallback(
    (held: number) =>
      start(
        (box, known, how) => addFromPC(box.projectId, held, known, how),
        () => void letGo(held),
      ),
    [start],
  );

  const addFiles = useCallback(
    async (files: File[]) => {
      if (!files.length) return;
      await start((box, known, how) => importFiles(box.projectId, files, known, media, how));
    },
    [start, media],
  );

  /** Takes in what was dropped. Sounds go by the place: on a photo they are a message. */
  const take = useCallback(
    (what: Dropped, at?: Place) => {
      if (Array.isArray(what)) void (what.every(isSound) ? onSounds(what, at) : addFiles(what));
      // Under their one number the app gives them out one after another.
      else if (what.sounds)
        void onSounds(Array(what.sounds).fill(what.held), at).finally(() => letGo(what.held));
      else void addHeld(what.held);
    },
    [addFiles, addHeld, onSounds],
  );

  /** Dropped on the lid, or while the story played. */
  const waiting = useRef<Dropped[]>([]);
  const overNow = useRef(over);
  const dropped = useCallback(
    (what: Dropped, at: Place) => {
      const over = overNow.current;
      if (over === 'lid' || over === 'story') {
        waiting.current.push(what);
        // Nothing lies over the story. There it was said while they held them.
        if (over === 'lid') setProblem(AFTER.lid);
        return;
      }
      if (over) {
        // A song is for the story, and can come in beside the sheet: whoever chooses songs goes on with it.
        const songs = Array.isArray(what) ? what.every(isSound) : what.sounds > 0;
        if (!songs) putSheetAway();
      }
      take(what, over ? undefined : at);
    },
    [take, putSheetAway, setProblem],
  );
  useEffect(() => {
    overNow.current = over;
    if (over === 'lid' || over === 'story') return;
    const now = waiting.current.splice(0);
    if (now.length && WAITS.includes(useApp.getState().problem)) setProblem(null);
    for (const what of now) take(what);
  }, [over, take, setProblem]);
  // The box is thrown away, and they were for that one.
  useEffect(
    () => () => {
      for (const what of waiting.current.splice(0)) if (!Array.isArray(what)) void letGo(what.held);
    },
    [],
  );

  useEffect(() => {
    if (!keptOnPC) return;
    for (const held of keptForTheNext()) take(held);
    return onDrag(({ over, held, x = 0, y = 0, sounds = 0 }) => {
      setDropping(over);
      if (held !== undefined) dropped({ held, sounds }, { x, y });
    });
  }, [take, dropped]);

  return {
    busy,
    pile,
    count,
    question,
    dropping: !held ? null : over && over !== 'sheet' ? AFTER[over] : 'Let go to add them',
    setDropping,
    addFiles,
    drop: dropped,
    chooseOnPC: useCallback(
      (folders) => {
        void choose(folders ? 'folders' : 'photos').then((held) => {
          if (held !== null) void addHeld(held);
        });
      },
      [addHeld],
    ),
    stop: useCallback(() => going.current?.abort(), []),
  };
}
