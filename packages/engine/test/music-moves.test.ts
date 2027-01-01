import { describe, expect, it } from 'vitest';
import {
  along,
  BONES,
  type Body,
  type Bone,
  inPlace,
  movementOf,
  type Point,
  STANCES,
} from '../src/index.ts';

const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Somebody as they are at a moment of what they do over and over, sixty times a second. */
function moments(move: string, stands: string): { t: number; body: Body }[] {
  const m = movementOf(move);
  const pose = STANCES[stands];
  if (!pose) throw new Error(`nobody stands ${stands}`);
  return Array.from({ length: Math.round(m.takes * 60) }, (_, i) => ({
    t: i / 60,
    body: inPlace(m, i / 60, pose, 1).body,
  }));
}

describe('a snare drummer', () => {
  const all = moments('cadence', 'drumming');
  const swing = (by: 'forearmN' | 'forearmF') => {
    const turns = all.map(({ body }) => body[by].deg);
    return Math.max(...turns) - Math.min(...turns);
  };

  it('strikes with the left hand by turning it, not by lifting the arm', () => {
    const looks = all.map(({ body }) => body.handLook ?? 0);
    expect(Math.max(...looks) - Math.min(...looks)).toBeGreaterThan(0.9);
    // They mark time meanwhile, so the whole of them comes up a little.
    expect(swing('forearmF')).toBeLessThan(swing('forearmN') * 0.6);
  });

  it('strikes hand after hand, never with both at once', () => {
    const down = all.map(({ body }) => [
      (body.handLook ?? 0) < 0.04,
      body.tool.deg > 99 + body.chest.deg,
    ]);
    expect(down.some(([left]) => left)).toBe(true);
    expect(down.some(([, right]) => right)).toBe(true);
    expect(down.some(([left, right]) => left && right)).toBe(false);
  });
});

describe('a singer', () => {
  const all = moments('big-note', 'singing');
  /** The top of their head is never far from their mouth: it will do for both. */
  const lips = ({ head }: Body): Point => along(along(head, 45, head.deg), 37, head.deg + 90);
  const microphone = ({ tool }: Body): Point => along(tool, 50, tool.deg);
  const lifted = ({ armF, handF }: Body) => armF.y - handF.y;
  const top = Math.max(...all.map(({ body }) => lifted(body)));
  const up = all.filter(({ body }) => lifted(body) > top * 0.95);

  it('keeps the free hand up until the big note is over', () => {
    const [from, to] = [up[0]?.t ?? 0, up.at(-1)?.t ?? 0];
    expect(top).toBeGreaterThan(BONES.arm + BONES.forearm / 2);
    expect(to - from).toBeGreaterThan(3);
    // Once it is up it doesn't sink and come again.
    expect(up).toHaveLength(Math.round((to - from) * 60) + 1);
  });

  it('keeps the microphone a hand from the mouth all through it', () => {
    const gaps = up.map(({ body }) => far(microphone(body), lips(body)));
    expect(Math.min(...gaps)).toBeGreaterThan(15);
    expect(Math.max(...gaps)).toBeLessThan(45);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(10);
  });

  it('sings on from where the song begins', () => {
    const at = lips(all[0]?.body as Body);
    for (const { t, body } of up) expect(far(lips(body), at), `at ${t}`).toBeLessThan(15);
  });

  it('stands on both feet', () => {
    const feet = (b: Body): Bone[] => [b.footN, b.footF];
    const at = feet(all[0]?.body as Body);
    for (const { t, body } of all)
      for (const [i, foot] of feet(body).entries())
        expect(far(foot, at[i] as Bone), `at ${t}`).toBeLessThan(1);
  });
});
