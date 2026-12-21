import type { Timeline } from '@recherish/engine';
import { confettiAt, throwAt } from '@recherish/themes';
import { memo } from 'react';

/**
 * Confetti thrown over the picture as each chapter begins. Every piece comes from `t` alone, so a
 * held moment always shows the same pieces in the same places.
 */
export const Burst = memo(function Burst({
  timeline,
  t,
  seed,
}: {
  timeline: Timeline;
  t: number;
  seed: number;
}) {
  const thrown = throwAt(timeline.chapterTimes, t);
  if (!thrown) return null;
  const pieces = confettiAt((seed + thrown.chapter * 104_729) >>> 0, thrown.since);
  return (
    <div className="burst" aria-hidden="true">
      {pieces.map((p) => (
        <div
          key={p.key}
          className={`burst-piece${p.round ? ' burst-piece--round' : ''}`}
          style={{
            left: `${(p.x * 100).toFixed(3)}%`,
            top: `${(p.y * 100).toFixed(3)}%`,
            width: `${(p.w * 100).toFixed(3)}vh`,
            height: `${(p.h * 100).toFixed(3)}vh`,
            transform: `translate(-50%, -50%) rotate(${p.rotationDeg.toFixed(1)}deg) scaleX(${Math.max(Math.abs(p.turn), 0.08).toFixed(3)})`,
            ['--c' as string]: p.color,
            ['--shade' as string]: (0.11 - 0.11 * p.turn).toFixed(3),
          }}
        />
      ))}
    </div>
  );
});
