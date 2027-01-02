/** Puts the sample into one file that opens by itself: ../reason-theme-activities.html. Run: node docs/design/concepts/reason-theme-activities/build.ts */
import { readFileSync, writeFileSync } from 'node:fs';
import { FAVORITE_GROUPS } from '../../../../packages/themes/src/index.ts';

const here = (f: string) => new URL(f, import.meta.url);
const inline = (f: string, kind: string) =>
  `data:${kind};base64,${readFileSync(here(f)).toString('base64')}`;
const modules = '../../../../node_modules/@fontsource-variable';
const font = (name: string, f: string) =>
  `@font-face{font-family:"${name}";font-weight:100 900;src:url(${inline(`${modules}/${f}`, 'font/woff2')})}`;

const activities = FAVORITE_GROUPS.filter((g) => g.name).flatMap((g) =>
  g.favorites.map((f) => ({
    id: f.id,
    name: f.name,
    group: g.name,
    ground: f.ground.colors,
    surface: f.ground.surface,
    team: f.wears.team?.map((c) => c[0]),
    sign: f.drawings.set[f.drawings.sign],
    jersey: f.drawings.set.jersey,
  })),
);
const THEMES = ['celebration', 'party', 'golden-hour', 'postcards', 'remembrance', 'family-table'];
const pictures = Object.fromEntries(
  [...THEMES, 'table'].map((t) => [t, inline(`pictures/${t}.jpg`, 'image/jpeg')]),
);
const page = readFileSync(here('page.html'), 'utf8')
  .replace(
    '/*FONTS*/',
    font('Fraunces', 'fraunces/files/fraunces-latin-wght-normal.woff2') +
      font('Jakarta', 'plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2'),
  )
  .replace('/*DATA*/', () => `const ACTIVITIES=${JSON.stringify(activities)};const PICTURES=${JSON.stringify(pictures)};`);
writeFileSync(here('../reason-theme-activities.html'), page);
console.log(`${activities.length} activities, ${Math.round(page.length / 1024)} KB`);
