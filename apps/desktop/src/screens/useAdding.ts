/**
 * Adding photos and movies to the box on the table: from files the browser was given, or straight
 * from the PC in the app. Both end the same way, with the new prints handed to the table.
 */
import type { Project } from '@recherish/schema';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Came } from '../app/bundles.ts';
import { fault } from '../app/faults.ts';
import { addFromPC, choose, letGo, onDrag } from '../app/fromPC.ts';
import { type Importing, type ImportResult, importFiles, type Question } from '../app/importer.ts';
import type { MediaCache } from '../app/media.ts';
import type { NotOpened } from '../app/notOpened.ts';
import { keptOnPC, troubleOf } from '../app/storage.ts';
import { useApp, whileAdding } from '../app/store.ts';
import { whatToSay } from '../app/whatToSay.ts';

type Run = (box: Project, known: ReadonlySet<string>, how: Importing) => Promise<ImportResult>;

export interface Adding {
  busy: boolean;
  /** The smallest pictures of the prints that have landed, the newest last. */
  pile: string[];
  count: { done: number; total: number } | null;
  /** What the person is being asked, and where the answer goes. */
  question: (Question & { answer(yes: boolean): void }) | null;
  /** Something is held over the window. */
  dropping: boolean;
  setDropping(over: boolean): void;
  addFiles(files: File[]): Promise<void>;
  /** Opens Windows' own chooser, in the app. */
  chooseOnPC(folders: boolean): void;
  stop(): void;
}

/** How many prints the pile shows. */
const PILE = 37;

export function useAdding(
  media: MediaCache,
  /** The table can't take anything just now: Watch is playing, or the lid is in their hands. */
  away: boolean,
  /** What was added, with the folder each was in and the year of its file: known only now. */
  onArrived: (came: Came[]) => void,
  /** Nothing but sounds was dropped on the PC, at this place of the page. It tells when they are taken care of. */
  onSounds?: (held: number[], x: number, y: number) => Promise<void>,
): Adding {
  const setProblem = useApp((s) => s.setProblem);
  const [busy, setBusy] = useState(false);
  const [pile, setPile] = useState<string[]>([]);
  const [count, setCount] = useState<Adding['count']>(null);
  const [question, setQuestion] = useState<Adding['question']>(null);
  const [dropping, setDropping] = useState(false);
  const going = useRef<AbortController | null>(null);

  const add = useCallback(
    async (run: Run) => {
      const box = useApp.getState().project;
      if (!box) return;
      const stop = new AbortController();
      going.current = stop;
      // What was said of the ones before.
      if (useApp.getState().notOpened.length) setProblem(null);
      setBusy(true);
      setPile([]);
      const known = new Set(
        box.assets.map((a) => a.contentHash).filter((h): h is string => Boolean(h)),
      );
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
      let said: string | null = null;
      let which: NotOpened[] = [];
      try {
        const result = await run(box, known, {
          onPhoto: (url) => setPile((prev) => [...prev.slice(1 - PILE), url]),
          onCount: (done, total) => setCount({ done, total }),
          ask,
          stop: stop.signal,
        });
        if (result.came.length) onArrived(result.came);
        said = whatToSay(result);
        // Of a full PC it would name the wrong ones.
        if (result.ended === 'finished') which = result.notOpened;
      } catch (err) {
        fault('add', err);
        said =
          troubleOf(err) === 'away'
            ? 'This box can’t be reached just now.'
            : 'Those photos couldn’t be added. Try again?';
      } finally {
        going.current = null;
        setBusy(false);
        setCount(null);
        setTimeout(() => setPile([]), 900);
      }
      // Ready first, then said: they may have the next ones in their hand while they read it.
      if (said) setProblem(said, which);
    },
    [onArrived, setProblem],
  );

  /** Whoever closes the box, or the window, waits until what has landed is on the table. */
  const start = useCallback(
    async (run: Run) => {
      if (going.current) {
        setProblem('Still adding the last ones.');
        return;
      }
      const done = add(run);
      whileAdding(() => {
        going.current?.abort();
        return done;
      });
      await done;
    },
    [add, setProblem],
  );

  const addHeld = useCallback(
    (held: number) => {
      // Turned away: nothing will ask for these again.
      if (going.current) void letGo(held);
      return start((box, known, how) => addFromPC(box.projectId, held, known, how));
    },
    [start],
  );

  useEffect(() => {
    if (!keptOnPC) return;
    return onDrag(({ over, held, x = 0, y = 0, sounds }) => {
      setDropping(over && !away);
      if (held === undefined) return;
      if (away) void letGo(held);
      // Under their one number the app gives them out one after another.
      else if (sounds && onSounds)
        void onSounds(Array(sounds).fill(held), x, y).finally(() => letGo(held));
      else void addHeld(held);
    });
  }, [away, addHeld, onSounds]);

  return {
    busy,
    pile,
    count,
    question,
    dropping,
    setDropping,
    addFiles: useCallback(
      async (files) => {
        if (!files.length) return;
        await start((box, known, how) => importFiles(box.projectId, files, known, media, how));
      },
      [start, media],
    ),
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
