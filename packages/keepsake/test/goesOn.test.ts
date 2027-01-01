import { afterEach, describe, expect, it, vi } from 'vitest';
import { drawAll, spared } from '../src/show/goesOn.ts';
import type { Drawn, Frame } from '../src/show/stage.ts';

const told = vi.fn();
vi.stubGlobal('reportError', told);
afterEach(() => told.mockClear());

const frame = {} as Frame;

describe('a show in which something breaks', () => {
  it('goes on with all the rest, and the fault is told once', () => {
    const seen: string[] = [];
    const well = (name: string): Drawn => ({ draw: () => void seen.push(name) });
    const gone = vi.fn();
    const breaks: Drawn = {
      draw: () => {
        throw new Error('a bird went wrong');
      },
      dispose: gone,
    };
    let all: readonly Drawn[] = [well('line'), breaks, well('words')];
    for (let n = 0; n < 3; n++) all = drawAll(all, frame);
    expect(seen.join(' ')).toBe('line words line words line words');
    expect(told).toHaveBeenCalledTimes(1);
    expect(gone).toHaveBeenCalledTimes(1);
  });

  it('keeps the very same list as long as all is well', () => {
    const all = [{ draw: () => undefined }];
    expect(drawAll(all, frame)).toBe(all);
  });

  it('leaves out what cannot even be made', () => {
    expect(spared(() => 'a bird')).toBe('a bird');
    expect(
      spared(() => {
        throw new Error('no bird');
      }),
    ).toBeUndefined();
    expect(told).toHaveBeenCalledTimes(1);
  });
});
