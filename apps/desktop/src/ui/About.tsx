import { useEffect, useState } from 'react';
import { fault } from '../app/faults.ts';
import { LETTER } from './letter.ts';
import { Sheet } from './Sheet.tsx';

/** What Recherish is, who made it, and what it is made of. */
export function About({ onClose }: { onClose: () => void }) {
  const [licenses, setLicenses] = useState(false);
  if (licenses)
    return (
      <Sheet title="Licenses" done="Back" onClose={() => setLicenses(false)}>
        <Licenses />
      </Sheet>
    );
  return (
    <Sheet title="About Recherish" onClose={onClose}>
      {LETTER.map((words) => (
        <p key={words} className="about-letter">
          {words}
        </p>
      ))}
      <p>
        Your photos, your voices and every name stay on this PC. Recherish never sends them
        anywhere.
      </p>
      <p>Recherish is free software. Anyone may use it, share it and change it.</p>
      <p className="about-made">
        Version {import.meta.env.VERSION}
        <button type="button" className="about-licenses" onClick={() => setLicenses(true)}>
          Licenses
        </button>
      </p>
    </Sheet>
  );
}

/** Everybody's, in one long text that lies beside the page (`scripts/licenses.ts`). */
function Licenses() {
  const [text, setText] = useState('');
  useEffect(() => {
    let alive = true;
    fetch('/licenses.txt')
      .then((answer) => (answer.ok ? answer.text() : Promise.reject(answer.status)))
      .then(
        (all) => alive && setText(all),
        (err) => fault('licenses', err),
      );
    return () => {
      alive = false;
    };
  }, []);
  return <pre className="about-text">{text}</pre>;
}
