/// <reference lib="webworker" />
/** Paints surfaces off the page, so the table stays smooth while it does. */
import { type Job, paintBand, putTogether, sketch } from './surfacePaint.ts';

self.onmessage = async (e: MessageEvent<Job>) => {
  const job = e.data;
  if (job.want === 'sketch') self.postMessage(await sketch(job.kind));
  else if (job.want === 'whole') self.postMessage(await putTogether(job.kind, job.bands));
  else {
    const band = paintBand(job.kind, job.from, job.to);
    self.postMessage(band, [band.pixels.buffer as ArrayBuffer]);
  }
};
