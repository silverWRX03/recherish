import { useEffect, useRef } from 'react';

/** One press, and each moment it is held down. */
const PRESS = 1.6;
const HELD = 1.07;
const HELD_FROM_MS = 380;
const HELD_EVERY_MS = 50;

export interface ZoomProps {
  /** Goes so many times nearer. */
  onZoom: (by: number) => void;
  /** A photo is in the hand: it steps back. */
  away: boolean;
}

/** Nearer and further off, for whoever has no wheel under the finger. */
export function Zoom({ onZoom, away }: ZoomProps) {
  return (
    <fieldset className={`zoom${away ? ' zoom--away' : ''}`} aria-label="Zoom">
      <Step sign={-1} name="Zoom out" onZoom={onZoom} />
      <span aria-hidden="true">Zoom</span>
      <Step sign={1} name="Zoom in" onZoom={onZoom} />
    </fieldset>
  );
}

function Step({
  sign,
  name,
  onZoom,
}: {
  sign: 1 | -1;
  name: string;
  onZoom: (by: number) => void;
}) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** It went on while it was held down, so letting go is not another press. */
  const held = useRef(false);
  const go = useRef(onZoom);
  go.current = onZoom;
  const stop = () => clearTimeout(timer.current);
  useEffect(() => () => clearTimeout(timer.current), []);
  const on = () => {
    held.current = true;
    go.current(HELD ** sign);
    timer.current = setTimeout(on, HELD_EVERY_MS);
  };
  return (
    <button
      type="button"
      className="zoom-step"
      aria-label={name}
      title={name}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        stop();
        held.current = false;
        timer.current = setTimeout(on, HELD_FROM_MS);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onClick={(e) => {
        // From the keyboard a click says 0, and nothing was held down.
        if (e.detail === 0 || !held.current) onZoom(PRESS ** sign);
        held.current = false;
      }}
    >
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path d={sign > 0 ? 'M4 10h12M10 4v12' : 'M4 10h12'} />
      </svg>
    </button>
  );
}
