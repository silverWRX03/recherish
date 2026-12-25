import { Sheet } from './Sheet.tsx';

/** What Recherish is, who made it, and what it is made of. */
export function About({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="About" onClose={onClose}>
      <p>Recherish is free software.</p>
    </Sheet>
  );
}
