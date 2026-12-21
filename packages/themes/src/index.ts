import type { Occasion } from '@recherish/schema';
import celebration from '../../../themes/celebration/theme.json' with { type: 'json' };
import familyTable from '../../../themes/family-table/theme.json' with { type: 'json' };
import remembrance from '../../../themes/remembrance/theme.json' with { type: 'json' };
import { loadTheme, type Theme } from './format.ts';

export * from './burst.ts';
export * from './format.ts';
export * from './layout.ts';
export * from './name.ts';

function builtIn(json: unknown): Theme {
  const loaded = loadTheme(json);
  if (!loaded.ok) throw new Error(loaded.problem);
  return loaded.theme;
}

/** The looks that come with the app, in the order the gear menu offers them. */
export const THEMES: readonly Theme[] = [
  builtIn(familyTable),
  builtIn(celebration),
  builtIn(remembrance),
];

/**
 * The look a new box starts with: the first one made for its occasion, else the Family Table (which
 * suits every occasion). It can be changed any time from the gear menu.
 */
export function lookFor(occasion: Occasion): Theme {
  return (
    THEMES.find((t) => t.id !== 'family-table' && t.suits.includes(occasion)) ??
    (THEMES[0] as Theme)
  );
}

/** A box's look, by its id; the Family Table when the id is unknown. */
export function themeFor(themeId: string): Theme {
  return THEMES.find((t) => t.id === themeId) ?? (THEMES[0] as Theme);
}
