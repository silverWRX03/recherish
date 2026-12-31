/** The pressed flowers that lie on a page (`pressed.ts`). They never move, so they are only ever drawn once. */
import { memo } from 'react';
import { PRESSED_WIDE, type PressedKind, pressed } from './pressed.ts';

/** One of them: its middle and its height, in the page's own units. */
export interface PressedFlower {
  id: string;
  kind: PressedKind;
  x: number;
  y: number;
  height: number;
  rotationDeg: number;
  seed: number;
}

export const PressedFlowers = memo(function PressedFlowers({
  flowers,
  alone,
}: {
  flowers: readonly PressedFlower[];
  /** What holds each by itself, as it was drawn (`Table.tsx`). */
  alone: string;
}) {
  return flowers.map((f) => {
    const wide = (PRESSED_WIDE[f.kind] * f.height) / 1000;
    // A picture, and not a background: that one would be read again with every new style, all of it.
    return (
      <img
        key={f.id}
        className="table-flower"
        src={pressed(f.kind, f.seed)}
        alt=""
        draggable={false}
        style={{
          width: wide,
          height: f.height,
          transform: `translate(${f.x - wide / 2}px, ${f.y - f.height / 2}px) rotate(${f.rotationDeg}deg)${alone}`,
        }}
      />
    );
  });
});
