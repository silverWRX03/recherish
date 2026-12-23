import type { Project } from '@recherish/schema';
import {
  groundOf,
  type Keepsake,
  type LetterCell,
  type LetterMask,
  layoutKeepsake,
  themeFor,
} from '../src/index.ts';
import { lineBox } from './lineBox.ts';

/** `count` made-up letters (the app draws real ones with a font), three cells wide, two apart. */
export const uprights =
  (count: number) =>
  (wanted: number): LetterMask => {
    const rows = Math.max(4, Math.round(wanted / count / 3));
    const cells: LetterCell[] = [];
    for (let letter = 0; letter < count; letter++)
      for (let row = 0; row < rows; row++)
        for (let k = 0; k < 3; k++) cells.push({ letter, row, col: letter * 5 + k });
    return { cols: count * 5 - 2, rows, cells: cells.slice(0, wanted) };
  };

/** A made-up box in this look, whose photos spell the name. */
export function spelledBox(look: string, photos: number): Project {
  const p = lineBox(['Emma'], photos);
  return {
    ...p,
    theme: { ...p.theme, themeId: look },
    reveal: { kind: 'name', word: 'EMMA', at: 'opening' },
  };
}

export function spell(look: string, photos = 90, letters = 4): Keepsake {
  const theme = themeFor(look);
  return layoutKeepsake(spelledBox(look, photos), theme, {
    letters: uprights(letters),
    ground: groundOf(theme),
  });
}
