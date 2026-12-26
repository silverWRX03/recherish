/**
 * The page a keepsake folder opens: the keepsake inside it, played by the same player as Watch.
 * Everything it needs is in this one page except the photos, which sit beside it in the folder.
 */
import '@fontsource-variable/caveat';
import '@fontsource-variable/fraunces/full.css';
import '@fontsource-variable/newsreader/standard.css';
import '@fontsource-variable/newsreader/standard-italic.css';
import '@fontsource-variable/plus-jakarta-sans';
import './player.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { fillBrowserScreen, giveBrowserScreenBack } from '../src/browserScreen.ts';
import { DATA_ID, openFile } from '../src/file.ts';
import { Player } from '../src/Player.tsx';
import { realFrom } from '../src/real.ts';

function read(): unknown {
  try {
    return JSON.parse(document.getElementById(DATA_ID)?.textContent || 'null');
  } catch {
    return null;
  }
}

const opened = openFile(read());
const root = createRoot(document.getElementById('root') as HTMLElement);

if (opened.ok) {
  const { real } = opened;
  realFrom((name) => real[name]);
  root.render(
    <StrictMode>
      <Player
        played={opened.played}
        light="day"
        srcFor={opened.media.picture}
        movieFor={opened.media.movie}
        soundFor={opened.media.sound}
        mediaVersion={0}
        autoplay={false}
        keepPlaying={{
          idleSeconds: opened.played.keepsake.project.partyMode.idleReturnSeconds,
          takeScreen: () => void fillBrowserScreen(true),
          onStop: giveBrowserScreenBack,
        }}
      />
    </StrictMode>,
  );
} else {
  root.render(<p className="player-problem">{opened.problem}</p>);
}
