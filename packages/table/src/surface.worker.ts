/// <reference lib="webworker" />
/** Paints a surface off the page, so the table stays smooth while it does. */
import { paintSurface, type SurfaceKind } from './surfacePaint.ts';

self.onmessage = async (e: MessageEvent<SurfaceKind>) => {
  self.postMessage(await paintSurface(e.data));
};
