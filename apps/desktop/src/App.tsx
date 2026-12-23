import { useEffect } from 'react';
import { useApp } from './app/store.ts';
import { useStandInBox } from './dev/standIns.ts';
import { BoxesScreen } from './screens/BoxesScreen.tsx';
import { TableScreen } from './screens/TableScreen.tsx';
import { NotSaved } from './ui/Closing.tsx';
import { SavingLine } from './ui/SavingLine.tsx';
import { VideoQuestions } from './ui/VideoQuestions.tsx';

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
      <VideoQuestions />
      <NotSaved />
      <Gentle />
    </div>
  );
}

/** A few plain words when something didn't work, and what to do next. Fades on its own. */
function Gentle() {
  const { problem, setProblem } = useApp();
  useEffect(() => {
    if (!problem) return;
    const id = setTimeout(() => setProblem(null), 6000);
    return () => clearTimeout(id);
  }, [problem, setProblem]);
  return problem ? (
    <div key={problem} className="gentle" role="status">
      {problem}
    </div>
  ) : null;
}
