import { Sheet } from './Sheet.tsx';

/** How the photos get out of Google Photos, off an iPhone, and here from relatives (decision log, G1). */
export function GettingPhotos({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="Getting your photos" onClose={onClose}>
      <p>Put them in a folder on this PC, and drop the folder on the table.</p>
    </Sheet>
  );
}
