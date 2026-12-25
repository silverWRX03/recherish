import { describe, expect, it } from 'vitest';
import { BANNED } from '../../e2e/helpers.ts';
import { type HelpPage, PAGES } from './gettingPhotos.ts';

const words = (p: HelpPage) =>
  [
    p.name,
    p.lead,
    ...p.steps.flatMap((s) => [s.words, s.more ?? []].flat()),
    ...(p.asides ?? []),
    p.checked ?? [],
  ].flat();

/** How many sentences somebody reads there. The dots inside an address end none. */
const sentences = (s: string) => s.split(/[.!?…]+(?:\s|$)/).filter(Boolean).length;

describe('“Getting your photos”', () => {
  it.each(PAGES)('$name: six steps at most, a short sentence each', (page) => {
    expect(page.steps.length).toBeGreaterThan(0);
    expect(page.steps.length).toBeLessThanOrEqual(6);
    for (const said of page.steps.flatMap((s) => [s.words, s.more ?? []].flat())) {
      expect(sentences(said), said).toBe(1);
      expect(said, said).toMatch(/\.$/);
      // Three lines beside a drawing.
      expect(said.length, said).toBeLessThanOrEqual(140);
    }
    for (const step of page.steps) expect(step.words.length, step.words).toBeLessThanOrEqual(105);
  });

  it.each(PAGES)('$name: plain words, and nobody shouts', (page) => {
    for (const said of words(page)) {
      expect(said).not.toMatch(BANNED);
      expect(said).not.toMatch(/[!]|\p{Extended_Pictographic}/u);
      expect(said).not.toMatch(/\b(browser|zip|unzip|app|upload|cloud storage|file format)\b/i);
      // Our own quotes and apostrophes, so that a button's name stands out.
      expect(said).not.toMatch(/["']/);
      // An address to type, never one to press.
      expect(said).not.toMatch(/https?:|www\./);
    }
  });

  it('says what the steps on a website were checked against, and when', () => {
    for (const page of PAGES) {
      const online = page.steps.some((s) => /\.com\b/.test(s.words));
      expect(page.checked !== undefined, page.name).toBe(online);
      if (page.checked) expect(page.checked).toMatch(/\b20\d\d\b/);
    }
  });
});
