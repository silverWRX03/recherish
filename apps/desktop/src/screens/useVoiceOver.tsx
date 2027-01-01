/**
 * Talking over the show (docs/phases/phase-3.md, 3g). In Watch somebody stops at any moment, gets ready, and talks while
 * the show goes on, without its sound: the microphone would hear that too. When they are done, the show goes back to
 * just before their first word, and the music goes down for them.
 */
import { placeOf, type Timeline } from '@recherish/engine';
import type { Playback, Talk } from '@recherish/keepsake';
import { Message } from '@recherish/table';
import { useCallback, useEffect, useRef, useState } from 'react';
import { openMicrophoneSettings, useRecorder } from '../app/recorder.ts';
import { saveNow, useApp, whileTalking } from '../app/store.ts';
import { layVoice, type Place, removeVoice } from '../app/voices.ts';
import '../styles/talk.css';
import { LIVE, TOLD_FROM, troubleOf, useTriesAgain } from './useMessages.tsx';

export interface VoiceOver {
  talk: Talk;
  /** To be told where the show is, at every picture. */
  onPlayback(playback: Playback): void;
  /** Ends what is going on. Resolves when what was said is in the box. */
  end(): Promise<void>;
}

/** Where they talk, or are about to: a new voice, or one that is there already. */
interface Spot {
  /** On the show's clock. */
  t: number;
  place: Place;
  /** The voice that is there. */
  id?: string;
}

/** So much of the show is seen before a voice that is heard again, in seconds. */
const BEFORE_SEC = 2.5;

/** When the show comes to this place. Undefined when its photo has no moment in it, or none any more. */
function timeOf({ segments }: Timeline, { nodeId, afterSec }: Place): number | undefined {
  if (nodeId === undefined) return afterSec;
  const there = segments.find((s) => s.kind === 'hold' && s.nodeId === nodeId);
  return there && there.start + afterSec;
}

/** The voice that is heard at a moment of the show. */
const voiceAt = ({ voices }: Timeline, t: number) =>
  voices.find((v) => t >= v.start && t < v.end + 0.5)?.id;

export function useVoiceOver(boxId: string, timeline: Timeline): VoiceOver {
  const commit = useApp((s) => s.commit);
  const { state, silent, level, listen, start, done, stop, missing } = useRecorder(boxId);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [keeping, setKeeping] = useState(false);
  const [came, setCame] = useState<'kept' | 'nothing' | null>(null);
  /** The voice that has a moment missing. */
  const [lacks, setLacks] = useState<string | null>(null);
  /** The voice to be heard as soon as the show has it. */
  const [next, setNext] = useState<string | null>(null);
  const now = useRef({ state, spot, timeline });
  now.current = { state, spot, timeline };

  // It tells of every picture, and only these two change anything here.
  const show = useRef<Playback>(undefined);
  const [plays, setPlays] = useState(false);
  const [here, setHere] = useState<string>();
  const onPlayback = useCallback((playback: Playback) => {
    show.current = playback;
    setPlays(playback.playing);
    setHere(voiceAt(now.current.timeline, playback.t));
  }, []);

  const mine = spot ? state : 'off';
  const live = LIVE[mine];
  const hushed = live !== undefined || keeping;

  const hear = useCallback((id: string) => {
    const voice = now.current.timeline.voices.find((v) => v.id === id);
    if (voice) show.current?.playFrom(Math.max(0, voice.start - BEFORE_SEC));
  }, []);
  useEffect(() => {
    if (next === null || !timeline.voices.some((v) => v.id === next)) return;
    setNext(null);
    hear(next);
  }, [next, timeline, hear]);

  // The show goes on with their first word. After its last picture it stays there, and they can talk on.
  const recording = mine === 'recording';
  useEffect(() => {
    if (recording && !show.current?.ended) show.current?.play();
  }, [recording]);

  const ready = useCallback(
    (to: Spot) => {
      show.current?.seek(to.t);
      setCame(null);
      setLacks(null);
      setSpot(to);
      void listen();
    },
    [listen],
  );
  const close = useCallback(() => {
    if (now.current.state !== 'off') stop();
    setSpot(null);
    setCame(null);
  }, [stop]);

  const going = useRef<Promise<void> | null>(null);
  const finish = useCallback((): Promise<void> => {
    const begun = now.current.spot;
    going.current ??= (async () => {
      show.current?.pause();
      setKeeping(true);
      try {
        const said = await done();
        const spot = now.current.spot ?? begun;
        const p = useApp.getState().project;
        if (!said || !spot || p?.projectId !== boxId) return setCame('nothing');
        const had = new Set(p.voiceOvers?.map((v) => v.id));
        commit(spot.id ? 'Change a voice' : 'Add a voice', () =>
          layVoice(p, spot.place, said, spot.id),
        );
        saveNow();
        const all = useApp.getState().project?.voiceOvers ?? [];
        const id = spot.id ?? all.find((v) => !had.has(v.id))?.id ?? null;
        setCame('kept');
        if (missing() >= TOLD_FROM) {
          setLacks(id);
          setSpot(id ? { ...spot, id } : null);
          return;
        }
        setSpot(null);
        setNext(id);
      } finally {
        going.current = null;
        setKeeping(false);
      }
    })();
    return going.current;
  }, [boxId, commit, done, missing]);

  const end = useCallback(async () => {
    if (now.current.spot && now.current.state === 'recording') await finish();
    await going.current;
    if (now.current.spot) close();
  }, [finish, close]);

  // The microphone was pulled out, or the PC is full: what they said until then is kept.
  const talked = useRef(false);
  useEffect(() => {
    if (mine === 'recording') talked.current = true;
    else if (mine === 'asking') talked.current = false;
    else if (talked.current && (mine === 'gone' || mine === 'full' || mine === 'failed')) {
      talked.current = false;
      void finish();
    }
  }, [mine, finish]);
  useEffect(() => {
    if (!recording && !keeping) return;
    whileTalking(finish);
    return () => whileTalking(null);
  }, [recording, keeping, finish]);
  useTriesAgain(mine, listen);

  // The show plays on: whatever was only looked at is put away.
  useEffect(() => {
    if (plays && !hushed && !going.current) setSpot(null);
  }, [plays, hushed]);

  // Escape is one step back, and never out of the show while they talk.
  const open = spot !== null;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat || going.current) return;
      if (now.current.state === 'recording') void finish();
      else close();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, finish, close]);

  const spotOf = useCallback(
    (id: string): Spot | null => {
      const voice = timeline.voices.find((v) => v.id === id);
      const kept = useApp.getState().project?.voiceOvers?.find((v) => v.id === id);
      return voice && kept ? { t: voice.start, place: kept, id } : null;
    },
    [timeline],
  );

  // Told anew with the slip open: a photo was left out beside it, or came back. What is said belongs to the photo it is
  // said to. Without that one the slip is put away, and whoever talks already goes on at the one they see now.
  useEffect(() => {
    const { spot, state } = now.current;
    if (!spot) return;
    const t = timeOf(timeline, spot.place);
    if (state === 'recording' || going.current) {
      const at = show.current?.t;
      if (t === undefined && at !== undefined)
        setSpot({ ...spot, t: at, place: placeOf(timeline, at) });
      return;
    }
    const to = t === undefined ? null : spot.id === undefined ? { ...spot, t } : spotOf(spot.id);
    if (!to) close();
    else if (to.t !== spot.t || to.place.nodeId !== spot.place.nodeId) setSpot(to);
  }, [timeline, spotOf, close]);

  const slip = (() => {
    if (!spot) return null;
    const { id } = spot;
    const does = keeping ? 'keeping' : (live ?? 'still');
    return (
      <section
        className={`talk-slip${does === 'talking' ? ' talk-slip--talking' : ''}`}
        aria-label="Your voice"
      >
        <Message
          now={does}
          has={id !== undefined}
          asks="Add voice"
          before="The show goes on while you talk."
          trouble={
            keeping
              ? undefined
              : (troubleOf(mine, came) ??
                (id !== undefined && lacks === id ? 'a moment missing' : undefined))
          }
          silent={silent}
          level={level}
          played={null}
          onReady={() => ready(spot)}
          onStart={() => void start(spot.place.nodeId ?? '', spot.place.afterSec)}
          onDone={() => void finish()}
          onNotNow={close}
          onListen={() => {
            close();
            setLacks(null);
            if (id) hear(id);
          }}
          onRemove={() => {
            const p = useApp.getState().project;
            if (!p || !id) return;
            close();
            commit('Remove a voice', () => removeVoice(p, id));
            saveNow();
          }}
          onSettings={() => void openMicrophoneSettings()}
        />
      </section>
    );
  })();

  const talk: Talk = {
    label: here ? 'Change voice' : 'Add voice',
    onPress: () => {
      if (!show.current) return;
      const { t, pause } = show.current;
      const id = voiceAt(timeline, t);
      if (id) {
        pause();
        setCame(null);
        setSpot(spotOf(id));
      } else ready({ t, place: placeOf(timeline, t) });
    },
    slip,
    hushed,
  };
  return { talk, onPlayback, end };
}
