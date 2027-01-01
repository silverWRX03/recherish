import { fault } from './app/faults.ts';
import { useApp } from './app/store.ts';
import { useStandInBox } from './dev/standIns.ts';
import { BoxesScreen } from './screens/BoxesScreen.tsx';
import { TableScreen } from './screens/TableScreen.tsx';
import { NotSaved } from './ui/Closing.tsx';
import { Gentle } from './ui/Gentle.tsx';
import { SavingLine } from './ui/SavingLine.tsx';
import { Unbroken } from './ui/Unbroken.tsx';
import { Unfinished } from './ui/Unfinished.tsx';

export function App() {
  const { screen, project, light } = useApp();
  useStandInBox();
  return (
    <div className={`app app--${light}`}>
      <Unbroken onBreak={(err) => fault('uncaught', err)} instead={<Broken />}>
        {screen === 'table' && project ? (
          <TableScreen key={project.projectId} project={project} />
        ) : (
          <BoxesScreen />
        )}
      </Unbroken>
      <SavingLine />
      <Unfinished />
      <NotSaved />
      <Gentle />
    </div>
  );
}

/** The screen itself broke. What was done is saved as it is done, and the page begins anew. */
function Broken() {
  return (
    <div className="asking">
      <div className="ask" role="alertdialog" aria-label="Something broke">
        <p className="ask-words">Something broke. Your boxes are safe.</p>
        <div className="ask-buttons">
          <button type="button" className="button button--warm" onClick={() => location.reload()}>
            Open again
          </button>
        </div>
      </div>
    </div>
  );
}
