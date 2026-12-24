import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** What a show drawn now is zoomed by, on a screen where one dot of the page is `dots` of its own. */
async function drawnAt(dots: number, { loadedAt = dots, edge = true } = {}): Promise<number[]> {
  vi.stubGlobal('devicePixelRatio', loadedAt);
  vi.stubGlobal('window', edge ? { chrome: {} } : {});
  vi.stubGlobal('Element', class {});
  Object.defineProperty(Element.prototype, 'currentCSSZoom', { get: () => 1 });
  const { useOwnDots } = await import('../src/show/dots.ts');
  vi.stubGlobal('devicePixelRatio', dots);
  return renderToStaticMarkup(createElement(Shown, { read: useOwnDots }))
    .split(' ')
    .map(Number);
}

const Shown = ({ read }: { read: () => { own: number; dpr: number } }) => {
  const { own, dpr } = read();
  return `${own} ${dpr}`;
};

describe('the show is laid out in the dots of the screen', () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it('whatever Windows and the browser enlarge the page by', async () => {
    for (const dots of [1.25, 1.5, 2, 2.5, 3]) {
      const [own, dpr] = (await drawnAt(dots)) as [number, number];
      expect(own * dots).toBeCloseTo(1, 9);
      expect(dpr).toBeCloseTo(1, 9);
    }
  });

  it('and is left alone at 100 % and less', async () => {
    for (const dots of [0.5, 0.8, 1]) expect(await drawnAt(dots)).toEqual([1, dots]);
  });

  it('by the scale there is when it is drawn, not when the page was loaded', async () => {
    expect(await drawnAt(1, { loadedAt: 2 })).toEqual([1, 1]);
    expect(await drawnAt(2, { loadedAt: 1 })).toEqual([0.5, 1]);
  });

  it('and is left alone where it was not measured', async () => {
    expect(await drawnAt(3, { edge: false })).toEqual([1, 3]);
  });
});
