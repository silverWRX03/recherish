/**
 * Leaving a message on the back in the hand, and hearing it again. Whatever else they do while they talk
 * ends the message as "Done" does; whatever they do while only getting ready is "Not now".
 */
import type { Asset, Node } from '@recherish/schema';
import { Message, type MessageTrouble } from '@recherish/table';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { layMessage, messageOn, removeMessage } from '../app/backs.ts';
import { chooseSound } from '../app/chooseSound.ts';
import { fault } from '../app/faults.ts';
import {
  messageFromFile,
  messagesFound,
  openMicrophoneSettings,
  type RecorderState,
  useRecorder,
} from '../app/recorder.ts';
import { sound as soundOf } from '../app/storage.ts';
import { saveNow, useApp, whileTalking } from '../app/store.ts';
import { layVoice, type Place } from '../app/voices.ts';

export interface Messages {
  /** For the back of this print. */
  on(node: Node): React.ReactNode;
  /** Every word is being kept at this moment. */
  talking: boolean;
  /** Ends what is going on. Resolves when what was said lies on its photo. */
  end(): Promise<void>;
  /** A key while a message is being left: true when it was for this, and for nothing else. */
  key(e: KeyboardEvent): boolean;
  /** A recording they already have, laid on a print. False when it can't be opened. */
  lay(nodeId: string, from: File | number): Promise<boolean>;
}

/** A message being heard. */
interface Heard {
  nodeId: string;
  sound: HTMLAudioElement;
  lasts: number;
  url: string;
}

/** Nobody hears that less than this is missing, in seconds. */
export const TOLD_FROM = 0.25;

const nameOf = (asset: Asset) => asset.path.split('/').at(-1) as string;

export function useMessages(
  boxId: string,
  /** The print whose back is before them. */
  back: string | undefined,
): Messages {
  const commit = useApp((s) => s.commit);
  const setProblem = useApp((s) => s.setProblem);
  const project = useApp((s) => s.project);
  const recorder = useRecorder(boxId);
  const { silent, level, listen, start, done, stop, missing } = recorder;

  /** The back the microphone was asked for. */
  const [onto, setOnto] = useState<string | null>(null);
  // Somebody may be talking over the show meanwhile, and that is none of this.
  const state = onto === null ? 'off' : recorder.state;
  /** What was said is on its way into the box. */
  const [keeping, setKeeping] = useState(false);
  /** Whether anything came of the last one. */
  const [came, setCame] = useState<'kept' | 'nothing' | null>(null);
  /** The print whose new message has a moment missing. It is said until they have listened to it. */
  const [lacks, setLacks] = useState<string | null>(null);
  const now = useRef({ state, onto });
  now.current = { state, onto };

  // ---- Hearing it --------------------------------------------------------------------------------
  const [heard, setHeard] = useState<Heard | null>(null);
  const asked = useRef(0);
  const hush = useCallback(() => {
    asked.current += 1;
    setHeard(null);
  }, []);
  useEffect(() => {
    if (!heard) return;
    return () => {
      heard.sound.pause();
      URL.revokeObjectURL(heard.url);
    };
  }, [heard]);
  const hear = useCallback(
    async (nodeId: string, asset: Asset) => {
      const mine = ++asked.current;
      const failed = () => {
        if (mine !== asked.current) return;
        hush();
        setProblem('That message couldn’t be played.');
      };
      try {
        const url = await soundOf(boxId, { name: nameOf(asset) }, false);
        if (url === null) return failed();
        if (mine !== asked.current) return URL.revokeObjectURL(url);
        const sound = new Audio(url);
        sound.onended = () => {
          if (mine !== asked.current) return;
          hush();
          setLacks(null);
        };
        sound.onerror = failed;
        setHeard({ nodeId, sound, lasts: asset.durationSec ?? 0, url });
        await sound.play();
      } catch (err) {
        // Stopped before it had begun is no trouble.
        if ((err as { name?: string }).name !== 'AbortError') failed();
      }
    },
    [boxId, hush, setProblem],
  );
  const played = useMemo(() => {
    if (!heard) return null;
    const { sound, lasts } = heard;
    return () => Math.min(1, sound.currentTime / (lasts || sound.duration || 1));
  }, [heard]);

  // ---- Leaving one -------------------------------------------------------------------------------
  const putOn = useCallback(
    (nodeId: string, asset: Asset) => {
      const p = useApp.getState().project;
      if (p?.projectId !== boxId) return;
      commit('Leave a message', () => layMessage(p, nodeId, asset));
      saveNow();
    },
    [boxId, commit],
  );

  /** Said over the show. */
  const putOver = useCallback(
    (place: Place, asset: Asset) => {
      const p = useApp.getState().project;
      if (p?.projectId !== boxId) return;
      commit('Add a voice', () => layVoice(p, place, asset));
      saveNow();
    },
    [boxId, commit],
  );

  const going = useRef<Promise<void> | null>(null);
  const finish = useCallback((): Promise<void> => {
    const nodeId = now.current.onto;
    going.current ??= (async () => {
      setKeeping(true);
      try {
        const asset = await done();
        if (asset && nodeId) putOn(nodeId, asset);
        setCame(asset ? 'kept' : 'nothing');
        setLacks(asset && missing() >= TOLD_FROM ? nodeId : null);
      } finally {
        going.current = null;
        setKeeping(false);
      }
    })();
    return going.current;
  }, [done, missing, putOn]);

  const leave = useCallback(() => {
    stop();
    setOnto(null);
    setCame(null);
  }, [stop]);

  const end = useCallback(async () => {
    hush();
    if (now.current.state === 'recording') await finish();
    await going.current;
    if (now.current.onto !== null) leave();
  }, [finish, hush, leave]);

  // The microphone was pulled out, or the PC is full: what they said until then is kept.
  const talked = useRef(false);
  useEffect(() => {
    if (state === 'recording') talked.current = true;
    else if (state === 'asking') talked.current = false;
    else if (talked.current && (state === 'gone' || state === 'full' || state === 'failed')) {
      talked.current = false;
      void finish();
    }
  }, [state, finish]);

  // Another back before them, or none.
  useEffect(() => {
    if ((onto !== null && onto !== back) || (heard && heard.nodeId !== back)) void end();
  }, [back, onto, heard, end]);
  useEffect(() => {
    if (lacks !== null && lacks !== back) setLacks(null);
  }, [back, lacks]);
  const talking = state === 'recording';
  useEffect(() => {
    if (!talking && !keeping) return;
    whileTalking(finish);
    return () => whileTalking(null);
  }, [talking, keeping, finish]);

  useTriesAgain(state, listen);

  // What was said just before the power went lies on its photo again, or over the show.
  useEffect(() => {
    let here = true;
    messagesFound(boxId).then(
      (found) => {
        if (!here) return;
        for (const { nodeId, asset, afterSec } of found) {
          if (afterSec === undefined) putOn(nodeId, asset);
          else putOver({ nodeId, afterSec }, asset);
        }
      },
      (err) => fault('messagesFound', err),
    );
    return () => {
      here = false;
    };
  }, [boxId, putOn, putOver]);

  const key = useCallback(
    (e: KeyboardEvent): boolean => {
      const { state, onto } = now.current;
      // Escape is one step back: out of talking or getting ready, and only then does the photo go down.
      if (e.key === 'Escape' && onto !== null) {
        if (e.repeat) return true;
        // Once more while the last words are on their way: the photo goes down, and they still arrive.
        if (going.current) return false;
        if (state === 'recording') void finish();
        else if (state === 'off') return false;
        else leave();
        return true;
      }
      // A key bumped while they talk throws nothing away.
      return state === 'recording' && !['Tab', 'Enter', ' '].includes(e.key);
    },
    [finish, leave],
  );

  const lay = useCallback(
    async (nodeId: string, from: File | number) => {
      await end();
      setLacks(null);
      try {
        putOn(nodeId, await messageFromFile(boxId, nodeId, from));
        return true;
      } catch (err) {
        fault('messageFile', err);
        setProblem('That recording couldn’t be opened.');
        return false;
      }
    },
    [boxId, end, putOn, setProblem],
  );

  /** From the chooser: what letting go of a sound over the photo does. */
  const add = useCallback(
    async (nodeId: string) => {
      const from = await chooseSound();
      if (from !== null) await lay(nodeId, from);
    },
    [lay],
  );

  const on = (node: Node): React.ReactNode => {
    const message = project ? messageOn(project, node.id) : undefined;
    const here = onto === node.id;
    // Pressed while the last words are on their way, it happens when they are there.
    const then = (what: () => void) => () => {
      if (going.current) void going.current.then(what);
      else what();
    };
    const ready = () => {
      hush();
      setCame(null);
      setLacks(null);
      setOnto(node.id);
      void listen();
    };
    return (
      <Message
        now={!here ? 'still' : keeping ? 'keeping' : (LIVE[state] ?? 'still')}
        has={message !== undefined}
        trouble={
          keeping
            ? undefined
            : (here && troubleOf(state, came)) ||
              (lacks === node.id && message ? 'a moment missing' : undefined)
        }
        silent={silent}
        level={level}
        played={heard?.nodeId === node.id ? played : null}
        onReady={then(ready)}
        onAdd={then(() => void add(node.id).catch((err) => fault('messageFile', err)))}
        onStart={() => void start(node.id)}
        onDone={() => void finish()}
        onNotNow={leave}
        onListen={then(() => {
          const p = useApp.getState().project;
          const lies = p ? messageOn(p, node.id) : undefined;
          if (here) leave();
          hush();
          if (!heard && lies) void hear(node.id, lies);
        })}
        onRemove={then(() => {
          void end();
          const p = useApp.getState().project;
          if (p && messageOn(p, node.id))
            commit('Remove a message', () => removeMessage(p, node.id));
        })}
        onSettings={() => void openMicrophoneSettings()}
      />
    );
  };

  return { on, talking, key, end, lay };
}

/** Back from Windows' settings, or with a microphone plugged in: it is tried again by itself. */
export function useTriesAgain(state: RecorderState, listen: () => Promise<void>) {
  useEffect(() => {
    if (state === 'not-allowed') {
      const back = () => void listen();
      window.addEventListener('focus', back);
      return () => window.removeEventListener('focus', back);
    }
    if (state === 'none') {
      const plugged = () => void listen();
      navigator.mediaDevices.addEventListener('devicechange', plugged);
      return () => navigator.mediaDevices.removeEventListener('devicechange', plugged);
    }
  }, [state, listen]);
}

export const LIVE: Partial<Record<string, 'asking' | 'ready' | 'talking'>> = {
  asking: 'asking',
  hearing: 'ready',
  recording: 'talking',
};

export function troubleOf(
  state: RecorderState,
  came: 'kept' | 'nothing' | null,
): MessageTrouble | undefined {
  if (state === 'none') return 'no microphone';
  if (state === 'not-allowed') return 'not allowed';
  if (state === 'gone' || state === 'full') return state;
  if (state === 'failed') {
    return came === 'kept' ? 'stopped' : came === 'nothing' ? 'not kept' : 'not started';
  }
  return state === 'off' && came === 'nothing' ? 'nothing heard' : undefined;
}
