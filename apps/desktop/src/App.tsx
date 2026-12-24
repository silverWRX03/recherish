import { useEffect, useState } from 'react';
import { useApp } from './app/store.ts';
import { useStandInBox } from './dev/standIns.ts';
import { BoxesScreen } from './screens/BoxesScreen.tsx';
import { TableScreen } from './screens/TableScreen.tsx';
import { NotSaved } from './ui/Closing.tsx';
import { SavingLine } from './ui/SavingLine.tsx';
import { Unfinished } from './ui/Unfinished.tsx';

export function App() {
  const { screen, project, light } = useApp();
  useStandInBox();
  return (
    <div className={`app app--${light}`}>
      {screen === 'table' && project ? (
        <TableScreen key={project.projectId} project={project} />
      ) : (
        <BoxesScreen />
      )}
      <SavingLine />
      <Unfinished />
      <NotSaved />
      <Gentle />
    </div>
  );
}

/** A few plain words when something didn't work, and what to do next. */
function Gentle() {
  const { problem, setProblem } = useApp();
  return problem ? <Words key={problem} words={problem} gone={() => setProblem(null)} /> : null;
}

const HERE = ['pointermove', 'pointerdown', 'wheel', 'keydown'] as const;

/**
 * They fade on their own, but not before somebody is there to read them. A thousand photos take a while, and
 * who comes back from the kitchen has to find out that one of them is missing.
 */
function Words({ words, gone }: { words: string; gone: () => void }) {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (seen) return;
    const here = (e: Event) => {
      // The browser says so too when something moves under a mouse that lies still.
      if (
        e.type === 'pointermove' &&
        !(e as PointerEvent).movementX &&
        !(e as PointerEvent).movementY
      )
        return;
      setSeen(true);
    };
    for (const sign of HERE) window.addEventListener(sign, here, { passive: true });
    return () => {
      for (const sign of HERE) window.removeEventListener(sign, here);
    };
  }, [seen]);
  return (
    <div
      className={seen ? 'gentle gentle--seen' : 'gentle'}
      role="status"
      onAnimationEnd={(e) => e.animationName === 'gentle-goes' && gone()}
    >
      {words}
    </div>
  );
}
