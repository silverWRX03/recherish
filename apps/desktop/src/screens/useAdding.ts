/**
 * Adding photos and movies to the box on the table: from files the browser was given, or straight
 * from the PC in the app. Both end the same way, with the new prints handed to the table.
 */
import type { Project } from '@recherish/schema';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Came } from '../app/bundles.ts';
import { addFromPC, choose, letGo, onDrag } from '../app/fromPC.ts';
import { type Importing, type ImportResult, importFiles, type Question } from '../app/importer.ts';
import type { MediaCache } from '../app/media.ts';
import { keptOnPC } from '../app/storage.ts';
import { useApp, whileAdding } from '../app/store.ts';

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
      try {
        const result = await run(box, known, {
          onPhoto: (url) => setPile((prev) => [...prev.slice(1 - PILE), url]),
          onCount: (done, total) => setCount({ done, total }),
          ask,
          stop: stop.signal,
        });
        if (result.came.length) onArrived(result.came);
        const said = whatToSay(result);
        if (said) setProblem(said);
      } catch (err) {
        console.error(err);
        setProblem('Those photos couldn’t be added. Try again?');
      } finally {
        going.current = null;
        setBusy(false);
        setCount(null);
        setTimeout(() => setPile([]), 900);
      }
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
    return onDrag(({ over, held }) => {
      setDropping(over && !away);
      if (held === undefined) return;
      if (away) void letGo(held);
      else void addHeld(held);
    });
  }, [away, addHeld]);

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
        void choose(folders).then((held) => {
          if (held !== null) void addHeld(held);
        });
      },
      [addHeld],
    ),
    stop: useCallback(() => going.current?.abort(), []),
  };
}

/** One gentle line, or none when everything went as it should. */
function whatToSay(r: ImportResult): string | null {
  const trouble = whatWentWrong(r);
  if (!r.came.some((c) => c.asset.look?.screenshot)) return trouble;
  const where = 'Screenshots are in Left out.';
  return trouble ? `${trouble} ${where}` : where;
}

function whatWentWrong(r: ImportResult): string | null {
  if (r.ended === 'a box') return 'That’s a box. Go to Boxes and drop it there.';
  if (r.ended === 'no room') return 'Not enough room on this PC for these.';
  if (r.ended === 'diskFull') return 'This PC is full. Some of them didn’t fit.';
  if (r.ended === 'cantWrite') return 'Some of them couldn’t be saved. Try again?';
  if (r.ended === 'stopped') return null;
  if (r.closedZips) return 'A download couldn’t be opened. Download it again?';
  if (r.notYet && r.moviesNotYet) return 'Some photos and movies couldn’t be opened.';
  if (r.notYet) return 'Some photos couldn’t be opened yet.';
  if (r.moviesNotYet) return 'Some movies couldn’t be opened.';
  if (r.closedFolders) return 'Windows wouldn’t open some of the folders.';
  if (r.came.length) return null;
  return r.duplicates ? 'These are already in the box.' : 'There are no photos in there.';
}
