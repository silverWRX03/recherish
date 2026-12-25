import { type Asset, type Project, parseProject } from '@recherish/schema';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { box, withPrint } from '../../../../packages/schema/test/samples.ts';

const page = new EventTarget();
vi.stubGlobal('window', page);
vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
vi.stubGlobal('document', new EventTarget());
vi.stubGlobal('localStorage', { getItem: () => null });
vi.stubGlobal('navigator', { storage: {} });
/** What comes of the file they dropped: a sound, or why there is none. */
let brought: () => Promise<Asset>;
const storage = await import('./storage.ts');
vi.doMock('./storage.ts', () => ({ ...storage, bringSound: () => brought() }));
const { KeepError } = await import('./keeper.ts');
const { useApp } = await import('./store.ts');
const {
  addSong,
  addSongs,
  chosenSongs,
  howChosen,
  laySong,
  MOST_SONGS,
  noMusic,
  pickSong,
  SONG_ADDED,
  songAddress,
  songRows,
  suggestSongs,
  takeOutSong,
} = await import('./songs.ts');
const { sheetsOf } = await import('../../../../packages/themes/test/songSets.ts');

const song = (id: string): Asset => ({
  id,
  type: 'audio',
  path: `media/originals/${id}.mp3`,
  dateSource: 'unknown',
  durationSec: 200,
});
const now = () => useApp.getState().project as Project;
/** One step, and what is left can be saved. */
function step(change: (draft: Parameters<typeof laySong>[0]) => void) {
  useApp.getState().commit('A step', (draft) => {
    change(draft);
    return undefined;
  });
  expect(parseProject(now())).toMatchObject({ ok: true });
}

Object.assign(window, { __recherishSongs: sheetsOf(['warm', 'bright']) });

beforeEach(() => useApp.setState({ project: withPrint(box()), past: [], future: [] }));

it('a song they bring ends the story, and is heard although they had wanted no music', () => {
  step((d) => {
    d.theme.music = 'none';
  });
  step((d) => laySong(d, song('s1')));
  expect(now().theme.songs).toEqual(['s1']);
  expect(now().theme.music).toBeUndefined();
  step((d) => laySong(d, song('s2')));
  expect(now().theme.songs).toEqual(['s1', 's2']);
  // The first one brought again is last, and not there twice.
  step((d) => laySong(d, song('s1')));
  expect(now().theme.songs).toEqual(['s2', 's1']);
  expect(now().assets.map((a) => a.id)).toEqual(['a1', 's1', 's2']);
});

it('what was chosen by hand stays when they bring one', () => {
  step((d) => {
    d.theme.music = 'warm';
  });
  step((d) => laySong(d, song('s1')));
  expect(now().theme.music).toBe('warm');
});

it('taken out again nothing of it is left, and Undo brings it back', () => {
  const before = now();
  step((d) => laySong(d, song('s1')));
  const withIt = now();
  step((d) => takeOutSong(d, 's1'));
  expect(now()).toEqual(before);
  useApp.getState().undo();
  expect(now()).toEqual(withIt);
  useApp.getState().undo();
  expect(now()).toEqual(before);
  useApp.getState().redo();
  expect(now()).toEqual(withIt);
});

it('a recording that is also a message on a photo stays in the box', () => {
  step((d) => laySong(d, song('s1')));
  step((d) => {
    for (const n of d.nodes) n.back = { voiceAssetId: 's1', inStory: true };
  });
  step((d) => takeOutSong(d, 's1'));
  expect(now().theme.songs).toBeUndefined();
  expect(now().assets.map((a) => a.id)).toEqual(['a1', 's1']);
});

it('has an address for the songs it knows, and for no others', () => {
  expect(songAddress('ours/one')).toBe('/songs/ours/one.m4a');
  for (const id of ['ours/seven', 'warm/one', 's1', '../secret'])
    expect(songAddress(id)).toBeNull();
});

describe('picking songs', () => {
  it('begins with what the look suggests: a press puts one at the end, or takes it out', () => {
    expect(howChosen(now())).toBe('suggested');
    expect(chosenSongs(now())).toEqual(['ours/one', 'ours/two', 'ours/three']);
    step((d) => pickSong(d, 'ours/five'));
    expect(howChosen(now())).toBe('picked');
    expect(now().theme.songs).toEqual(['ours/one', 'ours/two', 'ours/three', 'ours/five']);
    step((d) => pickSong(d, 'ours/one'));
    step((d) => pickSong(d, 'ours/one'));
    expect(chosenSongs(now())).toEqual(['ours/two', 'ours/three', 'ours/five', 'ours/one']);
    // Another look changes nothing any more.
    step((d) => {
      d.theme.themeId = 'party';
    });
    expect(chosenSongs(now())).toEqual(['ours/two', 'ours/three', 'ours/five', 'ours/one']);
  });

  it('counts what is suggested only when the story has room for it', () => {
    const room = new Set(['ours/two', 'ours/three']);
    const numbers = () =>
      songRows(now(), room).flatMap((r) => (r.number ? [[r.id, r.number]] : []));
    expect(chosenSongs(now(), room)).toEqual(['ours/two', 'ours/three']);
    expect(numbers()).toEqual([
      ['ours/two', 1],
      ['ours/three', 2],
    ]);
    // The one left out can be pressed, and then it is one they asked for: it stays, room or not.
    step((d) => pickSong(d, 'ours/one', room));
    expect(now().theme.songs).toEqual(['ours/two', 'ours/three', 'ours/one']);
    expect(numbers()).toHaveLength(3);
    // A song of their own is never passed over in silence.
    step((d) => suggestSongs(d));
    step((d) => laySong(d, song('s1')));
    expect(chosenSongs(now(), room)).toEqual(['ours/two', 'ours/three', 's1']);
  });

  it('ends with no music when the last one is taken out, and begins again from there', () => {
    step((d) => noMusic(d));
    expect(chosenSongs(now())).toEqual([]);
    step((d) => pickSong(d, 'ours/four'));
    expect(chosenSongs(now())).toEqual(['ours/four']);
    step((d) => pickSong(d, 'ours/four'));
    expect(howChosen(now())).toBe('none');
    expect(now().theme.songs).toBeUndefined();
    step((d) => suggestSongs(d));
    expect(now()).toEqual(withPrint(box()));
  });

  it('knows their own songs too, wherever they are in the order', () => {
    step((d) => laySong(d, { ...song('s1'), originalName: 'Our Song.mp3' }));
    step((d) => pickSong(d, 'ours/two'));
    // One that is dropped on the table now comes last.
    step((d) => laySong(d, song('s2')));
    expect(howChosen(now())).toBe('picked');
    expect(chosenSongs(now())).toEqual(['ours/one', 'ours/three', 's1', 's2']);
    step((d) => pickSong(d, 's1'));
    const own = songRows(now()).filter((r) => r.own);
    // Left out, it is still there to be picked again.
    expect(own.map((r) => [r.title, r.number])).toEqual([
      ['Our Song', undefined],
      ['Your song', 3],
    ]);
    step((d) => takeOutSong(d, 's1'));
    expect(songRows(now()).filter((r) => r.own)).toHaveLength(1);
    // What is suggested, and after it the songs of theirs that were picked.
    step((d) => suggestSongs(d));
    expect(chosenSongs(now())).toEqual(['ours/one', 'ours/two', 'ours/three', 's2']);
    step((d) => noMusic(d));
    expect(songRows(now()).map((r) => r.id)).toContain('s2');
    step((d) => pickSong(d, 's2'));
    step((d) => takeOutSong(d, 's2'));
    expect(howChosen(now())).toBe('none');
    expect(now().assets.map((a) => a.id)).toEqual(['a1']);
  });

  it('never writes more than the file holds, and theirs are the ones that stay', () => {
    for (let i = 1; i <= MOST_SONGS; i++) step((d) => laySong(d, song(`s${i}`)));
    expect(chosenSongs(now())).toHaveLength(15);
    step((d) => pickSong(d, 'ours/two'));
    expect(chosenSongs(now())).toEqual(
      now()
        .assets.slice(1)
        .map((a) => a.id),
    );
  });

  it('lists all of ours with what they are like, and no message as a song', () => {
    step((d) => {
      d.assets.push(song('said'));
      for (const n of d.nodes) n.back = { voiceAssetId: 'said', inStory: true };
    });
    expect(songRows(now()).map((r) => [r.title, r.words, r.number])).toEqual([
      ['First Light', 'What one is like', 1],
      ['School Days', 'What two is like', 2],
      ['Porch Light', 'What three is like', 3],
      ['Garden Party', 'What four is like', undefined],
      ['Last Dance', 'What five is like', undefined],
    ]);
  });
});

describe('a song dropped on the table', () => {
  const drop = async () => {
    useApp.setState({ problem: null });
    await addSong(1);
    return useApp.getState().problem;
  };

  it('is one step, and one line says what may come of it', async () => {
    brought = async () => song('s1');
    expect(await drop()).toBe('Your song ends the story. Online, this song may be muted.');
    expect(now().theme.songs).toEqual(['s1']);
    expect(useApp.getState().past).toHaveLength(1);
  });

  it('that can’t be had changes nothing', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const before = now();
    brought = () => Promise.reject(new KeepError('failed', 'nothing can be heard in it'));
    expect(await drop()).toBe('That song can’t be opened.');
    brought = () => Promise.reject(new KeepError('no room', ''));
    expect(await drop()).toBe('This PC is full.');
    expect(now()).toBe(before);
  });

  it('comes in with all the others that were dropped with it, in their order', async () => {
    let next = 0;
    brought = async () => song(`s${++next}`);
    await addSongs([1, 1, 1]);
    expect(now().theme.songs).toEqual(['s1', 's2', 's3']);
    expect(useApp.getState().problem).toBe(SONG_ADDED);
  });

  it('that can’t be opened doesn’t keep the others out, and that is said', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let next = 0;
    brought = async () => {
      if (++next === 2) throw new KeepError('failed', 'nothing can be heard in it');
      return song(`s${next}`);
    };
    await addSongs([1, 1, 1]);
    expect(now().theme.songs).toEqual(['s1', 's3']);
    expect(useApp.getState().problem).toBe('Not every song could be opened.');
  });

  it('is the last to come in when the box is closed meanwhile', async () => {
    const another = { ...box(), projectId: '0f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b' };
    let asked = 0;
    brought = async () => {
      asked += 1;
      useApp.setState({ project: another });
      return song('s1');
    };
    await addSongs([1, 1]);
    expect(asked).toBe(1);
    expect(now()).toBe(another);
  });

  it('never goes into a box that was opened meanwhile', async () => {
    const another = { ...box(), projectId: '0f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b' };
    brought = async () => {
      useApp.setState({ project: another });
      return song('s1');
    };
    expect(await drop()).toBeNull();
    expect(now()).toBe(another);
  });

  it('is refused after the twelfth, and one of the twelve can still be moved to the end', async () => {
    for (let i = 1; i <= MOST_SONGS; i++) step((d) => laySong(d, song(`s${i}`)));
    brought = async () => song('one-more');
    expect(await drop()).toBe('There’s room for 12 songs.');
    expect(now().theme.songs).toHaveLength(12);
    brought = async () => song('s3');
    await drop();
    expect(now().theme.songs?.at(-1)).toBe('s3');
    expect(now().theme.songs).toHaveLength(12);
  });
});
