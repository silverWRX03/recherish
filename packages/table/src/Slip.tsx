/** A slip of paper lying on prints that came together: take hold of it, and they all come along. */
export interface Slip {
  /** Told apart from the prints, but taken hold of just as they are. */
  id: string;
  /** The prints it lies on. */
  nodeIds: readonly string[];
  /** A word on it, in pencil. */
  text: string;
  /** The middle of its lower part, tucked under the print there. */
  x: number;
  y: number;
  rotationDeg: number;
}

export function SlipOfPaper({
  slip,
  away,
  dragging,
  onTake,
  onReach,
}: {
  slip: Slip;
  /** Something else is in the hand: it steps back. */
  away: boolean;
  dragging: boolean;
  /** From the keyboard; with the mouse it is taken hold of like a print. */
  onTake: ((id: string) => void) | undefined;
  /** The hand comes near, or goes away again. */
  onReach: (id: string | null) => void;
}) {
  return (
    <button
      type="button"
      className={`slip${dragging ? ' slip--dragging' : ''}${away ? ' slip--away' : ''}`}
      style={{
        transform: `translate(${slip.x}px, ${slip.y}px) rotate(${slip.rotationDeg}deg)`,
      }}
      data-node-id={slip.id}
      onClick={(e) => {
        if (e.detail === 0) onTake?.(slip.id);
      }}
      onPointerEnter={() => onReach(slip.id)}
      onPointerLeave={() => onReach(null)}
      onFocus={() => onReach(slip.id)}
      onBlur={() => onReach(null)}
    >
      <span className="slip-paper">{slip.text}</span>
    </button>
  );
}
