/** The tiny picture beside a look in the menu, taken from the show itself (`scripts/look-pictures.ts`). */
const PICTURES = import.meta.glob<string>('../../../../themes/*/look.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});

export const lookPicture = (look: string): string | undefined =>
  PICTURES[`../../../../themes/${look}/look.webp`];
