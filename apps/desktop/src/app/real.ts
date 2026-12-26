/** Where the finished pictures of a keepsake in Real lie, for Watch and for the TV video: in the app itself. */
import { type RealSheet, realFrom } from '@recherish/keepsake';

type Listed = Record<string, Omit<RealSheet, 'picture' | 'mask'> & { mask?: boolean }>;

const FAVORITES = '../../../../favorites/';
const addresses: Record<string, string> = {
  ...import.meta.glob<string>('../../../../favorites/*/real/*.webp', {
    eager: true,
    query: '?url',
    import: 'default',
  }),
  ...import.meta.glob<string>('../../../../materials/*.webp', {
    eager: true,
    query: '?url',
    import: 'default',
  }),
};
const lists: Record<string, Listed> = {
  ...import.meta.glob<Listed>('../../../../favorites/*/real/pictures.json', {
    eager: true,
    import: 'default',
  }),
  ...import.meta.glob<Listed>('../../../../materials/pictures.json', {
    eager: true,
    import: 'default',
  }),
};

realFrom((name) => {
  const [folder, one] = name.split('/') as [string, string];
  const home = folder === 'materials' ? '../../../../materials' : `${FAVORITES}${folder}/real`;
  const listed = lists[`${home}/pictures.json`]?.[one];
  const picture = addresses[`${home}/${one}.webp`];
  if (!listed || !picture) return undefined;
  const { mask: masked, ...sheet } = listed;
  const mask = masked ? addresses[`${home}/${one}.mask.webp`] : undefined;
  return { ...sheet, picture, ...(mask ? { mask } : {}) };
});
