import type { MusicProps } from '../app/songs.ts';

/** The songs a keepsake is told to: one word for each set, or none; and a song of their own, if there is one. */
export function Music({ music, close }: { music: MusicProps; close: () => void }) {
  return (
    <fieldset className="menu-group">
      <legend className="menu-heading">Music</legend>
      {music.options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="menuitemradio"
          aria-checked={o.id === music.current}
          className="menu-item menu-item--radio"
          onClick={() => {
            close();
            music.choose(o.id);
          }}
        >
          {o.name}
        </button>
      ))}
      {music.own.map((song) => (
        <div key={song.id} className="menu-song">
          <span title={song.name}>{song.name}</span>
          <button
            type="button"
            aria-label={`Take out ${song.name}`}
            onClick={() => music.takeOut(song.id)}
          >
            Take out
          </button>
        </div>
      ))}
      {music.own.length ? <p className="menu-aside">Online, this song may be muted.</p> : null}
    </fieldset>
  );
}
