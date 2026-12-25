import type { Timeline } from '@recherish/engine';
import type { Project } from '@recherish/schema';
import type { Draft } from 'immer';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { MediaCache } from '../app/media.ts';
import {
  howChosen,
  loudnessOfSong,
  MOST_SONGS,
  NO_MORE_SONGS,
  noMusic,
  pickSong,
  SONG_ADDED,
  type SongRow,
  songRows,
  suggestSongs,
  takeOutSong,
} from '../app/songs.ts';
import { useApp } from '../app/store.ts';
import { songsWithRoom, untold } from '../app/story.ts';
import { useListen } from '../app/useListen.ts';
import { Sheet } from './Sheet.tsx';
import '../styles/songs.css';

/** "4:30" */
const clock = (sec: number) => {
  const whole = Math.round(sec);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};

/**
 * The songs of a keepsake (Decided #41): all there are, on a sheet of paper. What has a number plays, in that
 * order, also as long as nobody has picked any and the look suggests them.
 */
export function Songs({
  project,
  media,
  onClose,
}: {
  project: Project;
  media: MediaCache;
  onClose: () => void;
}) {
  const commit = useApp((s) => s.commit);
  /** Said on the sheet itself: what is said on the table would lie over its buttons. */
  const [said, setSaid] = useState('');
  const rows = useMemo(() => songRows(project), [project]);
  const room = useRoom(project);
  const how = howChosen(project);
  const own = rows.filter((r) => r.own);
  const failed = useCallback(() => setSaid('That song can’t be played.'), []);
  const listen = useListen(media, failed);

  // They come to look at the song they have just dropped on the table: the sheet says all of that itself.
  useEffect(() => {
    const { problem, setProblem } = useApp.getState();
    if (problem === SONG_ADDED) setProblem(null);
  }, []);

  const change = (label: string, how: (draft: Draft<Project>) => void) => {
    setSaid('');
    commit(label, (draft) => {
      how(draft);
    });
  };
  const press = (row: SongRow) => {
    if (!row.number && rows.filter((r) => r.number).length >= MOST_SONGS) {
      setSaid(NO_MORE_SONGS);
      return;
    }
    change(row.number ? 'Leave out a song' : 'Pick a song', (draft) => pickSong(draft, row.id));
  };
  const hear = (row: SongRow, plays: boolean) => {
    setSaid('');
    if (plays) listen.stop();
    else listen.start(row.id, loudnessOfSong(project, row.id));
  };
  const takeOut = (row: SongRow) => {
    if (listen.now === row.id) listen.stop();
    change('Take the song out', (draft) => takeOutSong(draft, row.id));
  };

  const row = (r: SongRow) => {
    const plays = listen.now === r.id;
    const noRoom = r.number !== undefined && room !== null && !room.has(r.id);
    const words = noRoom ? 'The story is too short for this one.' : r.words;
    return (
      <li key={r.id} className={`song ${r.number ? 'song--picked' : ''}`}>
        <button
          type="button"
          aria-pressed={r.number !== undefined}
          aria-description={r.number ? `Number ${r.number}` : undefined}
          className="song-pick"
          onClick={() => press(r)}
        >
          <span className="song-number" aria-hidden="true">
            {r.number}
          </span>
          <span className="song-name">
            <bdi className="song-title">{r.title}</bdi>
            {words ? <span className="song-words">{words}</span> : null}
          </span>
        </button>
        <span className="song-length">{clock(r.length)}</span>
        <button
          type="button"
          className="song-button"
          aria-label={`${plays ? 'Stop' : 'Listen to'} ${r.title}`}
          onClick={() => hear(r, plays)}
        >
          {plays ? 'Stop' : 'Listen'}
        </button>
        {r.own ? (
          <button
            type="button"
            className="song-button"
            aria-label={`Take out ${r.title}`}
            onClick={() => takeOut(r)}
          >
            Take out
          </button>
        ) : null}
      </li>
    );
  };

  return (
    <Sheet
      title="Songs"
      onClose={onClose}
      foot={
        <div className="songs-ways">
          <Way on={how === 'suggested'} press={() => change('Choose songs', suggestSongs)}>
            Suggested
          </Way>
          <Way on={how === 'none'} press={() => change('Choose songs', noMusic)}>
            No music
          </Way>
          <p role="status" className="songs-said">
            {said}
          </p>
        </div>
      }
    >
      <p className="songs-lead">They play by number, and the last one ends the story.</p>
      <ul className="songs">{rows.filter((r) => !r.own).map(row)}</ul>
      {own.length ? (
        <>
          <h3 className="songs-own">Yours</h3>
          <ul className="songs">{own.map(row)}</ul>
          <p className="songs-aside">Online, a song of yours may be muted.</p>
        </>
      ) : (
        <p className="songs-aside">Drop a song of your own on the table to add it.</p>
      )}
    </Sheet>
  );
}

function Way({ on, press, children }: { on: boolean; press: () => void; children: string }) {
  return (
    <button
      type="button"
      className={`chip ${on ? 'chip--on' : ''}`}
      aria-pressed={on}
      onClick={() => on || press()}
    >
      {children}
    </button>
  );
}

/**
 * Which songs the story has room for. The story itself is worked out once: while the sheet lies there only its
 * songs change. With a whole life in the box that takes a moment, so the sheet is there first.
 */
function useRoom(project: Project): Set<string> | null {
  const [story, setStory] = useState<Timeline | null>(null);
  const [asItWas] = useState(project);
  useEffect(() => {
    if (asItWas.camera.stops.length < 2) return;
    const soon = setTimeout(() => setStory(untold(asItWas)), 80);
    return () => clearTimeout(soon);
  }, [asItWas]);
  return useMemo(() => (story ? songsWithRoom(project, story) : null), [project, story]);
}
