import type { LinePlan } from '@recherish/themes';
import { fetchReal, realNow } from './real.ts';
import { mixReal } from './show/made/real.ts';

/** Brings all that a keepsake in Real is drawn with, in the family's colors. Any other has nothing to wait for. */
export async function realReady(plan: LinePlan | undefined): Promise<void> {
  await fetchReal(plan);
  const real = plan ? realNow(plan) : [];
  if (real.length) await mixReal(real);
}
