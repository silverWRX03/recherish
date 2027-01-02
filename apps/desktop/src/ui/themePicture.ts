/** The picture of a theme on the page to pick it from, taken from the show itself (`scripts/look-pictures.ts`). */
const PICTURES = import.meta.glob<string>('../../../../themes/*/look.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});

export const themePicture = (theme: string): string | undefined =>
  PICTURES[`../../../../themes/${theme}/look.webp`];
