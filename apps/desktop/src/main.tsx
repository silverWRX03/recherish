import '@fontsource-variable/caveat';
import '@fontsource-variable/fraunces/full.css';
import '@fontsource-variable/newsreader/standard.css';
import '@fontsource-variable/newsreader/standard-italic.css';
import '@fontsource-variable/plus-jakarta-sans';
import './styles/app.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';

import { loadLetters } from './app/letters.ts';
import { pressOnce } from './app/twice.ts';

const root = document.getElementById('root');
if (!root) throw new Error('missing #root');
pressOnce();
// The name made of photos is measured in its own font: have it ready before anything can spell.
void loadLetters().then(() =>
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
);
