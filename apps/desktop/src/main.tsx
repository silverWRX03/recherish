import '@fontsource-variable/caveat';
import '@fontsource-variable/fraunces/full.css';
import '@fontsource-variable/newsreader/standard.css';
import '@fontsource-variable/newsreader/standard-italic.css';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource/architects-daughter/latin-400.css';
import '@fontsource/cedarville-cursive/latin-400.css';
import '@fontsource/indie-flower/latin-400.css';
import '@fontsource/indie-flower/latin-ext-400.css';
import '@fontsource/kalam/latin-400.css';
import '@fontsource/kalam/latin-ext-400.css';
import '@fontsource/nothing-you-could-do/latin-400.css';
import '@fontsource/patrick-hand/latin-400.css';
import '@fontsource/patrick-hand/latin-ext-400.css';
import '@fontsource/shadows-into-light-two/latin-400.css';
import '@fontsource/shadows-into-light-two/latin-ext-400.css';
import './styles/app.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';

import { hearFaults } from './app/faults.ts';
import { loadLetters } from './app/letters.ts';
import './app/real.ts';
import { pressOnce } from './app/twice.ts';

const root = document.getElementById('root');
if (!root) throw new Error('missing #root');
hearFaults();
pressOnce();
// The right button does nothing on the table. Edge's own menu would come up there, and offer to load the
// page again or to print it. Where they write it is of use: copy, paste, and the spelling.
window.addEventListener('contextmenu', (e) => {
  if (!(e.target as Element).closest('input, textarea')) e.preventDefault();
});
// Two fingers apart on a touchpad come as a wheel with Ctrl held down. They are for the table (`Table.tsx`): nowhere
// may Edge enlarge the whole page with them, buttons and all.
window.addEventListener('wheel', (e) => e.ctrlKey && e.preventDefault(), {
  capture: true,
  passive: false,
});
// The name made of photos is measured in its own font: have it ready before anything can spell.
void loadLetters().then(() =>
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
);
