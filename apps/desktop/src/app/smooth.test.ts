import type { Timeline } from '@recherish/engine';
import { describe, expect, it, vi } from 'vitest';
import { MOMENTS, momentAt, Smooth } from './smooth.ts';

const hold = (start: number, dur: number) => ({ kind: 'hold', start, dur });
const flight = (start: number, dur: number) => ({ kind: 'flight', start, dur });
const timeline = {
  duration: 40,
  segments: [hold(0, 4), flight(4, 2), hold(6, 12), flight(18, 2), hold(20, 5), hold(25, 15)],
  closeUps: [{ nodeId: 'm', from: 7, there: 10, leaves: 15, gone: 17 }],
  movies: [{ nodeId: 'm', start: 7, end: 17 }],
} as unknown as Timeline;
const story = { seconds: 40, prints: 3, movies: 1, look: 'party', made: ['clay'] };

describe('how smoothly a story plays', () => {
  it('knows what the camera does', () => {
    const inside = [{ from: 20, to: 24 }];
    const at = (t: number) => momentAt(timeline, t, inside);
    expect([1, 5, 8, 12, 16, 19, 22, 24.5, 30, 41].map(at)).toEqual([
      'photo held',
      'on the way',
      'movie: camera goes in',
      'movie: camera is close',
      'movie: camera goes out',
      'on the way',
      'inside a thing',
      'photo held',
      'the end',
      'the end',
    ]);
  });

  it('counts pictures by what goes on, and keeps the worst moments', () => {
    vi.stubGlobal('window', { innerWidth: 1920, innerHeight: 1080, devicePixelRatio: 1.25 });
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    const smooth = new Smooth(timeline);
    for (let i = 0; i < 240; i++) smooth.picture(i / 60, 16.7);
    for (let i = 0; i < 95; i++) smooth.picture(7 + i / 60, 17);
    for (const gap of [40, 60, 120, 150, 700]) smooth.picture(9, gap);
    smooth.waits(7, 250);
    const told = smooth.told(story);
    expect(told).toMatchObject({ ...story, width: 1920, scale: 125, card: '', copying: 0 });
    expect(told?.paced.map((p) => MOMENTS[p.what])).toEqual([
      'photo held',
      'movie: camera goes in',
    ]);
    expect(told?.paced[1]).toMatchObject({
      pictures: 100,
      middle: 17,
      most: 17,
      nearly: 150,
      longest: 700,
      over34: 5,
      over50: 4,
      over100: 3,
    });
    // One moment, however many bad pictures it had.
    expect(told?.worst).toEqual([[90, 700, 2]]);
    expect(told?.told).toMatchObject([{ at: 70, waited: 250 }]);
    vi.unstubAllGlobals();
  });

  it('says nothing of a story that was only looked into', () => {
    const smooth = new Smooth(timeline);
    smooth.picture(1, 16);
    expect(smooth.told(story)).toBeUndefined();
  });
});
