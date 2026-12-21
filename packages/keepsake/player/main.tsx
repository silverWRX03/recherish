/**
 * The page a keepsake folder opens: the keepsake inside it, played by the same player as Watch.
 * Everything it needs is in this one page except the photos, which sit beside it in the folder.
 */
import '@fontsource-variable/fraunces/full.css';
import '@fontsource-variable/newsreader/standard.css';
import '@fontsource-variable/newsreader/standard-italic.css';
import '@fontsource-variable/plus-jakarta-sans';
import './player.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { DATA_ID, openFile } from '../src/file.ts';
import { Player } from '../src/Player.tsx';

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
  const paths = new Map(opened.played.keepsake.project.assets.map((a) => [a.id, a.path]));
  root.render(
    <StrictMode>
      <Player
        played={opened.played}
        light="day"
        srcFor={(id) => paths.get(id)}
        mediaVersion={0}
        autoplay={false}
      />
    </StrictMode>,
  );
} else {
  root.render(<p className="player-problem">{opened.problem}</p>);
}
