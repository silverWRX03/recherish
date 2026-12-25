/**
 * The words for Recherish's page in the Store (`apps/desktop/store/listing/words.md`): one heading for each field of
 * Microsoft's form, and under it what goes in. They are typed in by hand, so what the form would turn away, and what
 * we would never say, is found here.
 */

/** What stands under each heading, without the notes to whoever fills it in (lines that begin with ">"). */
export function fieldsOf(page: string): Map<string, string> {
  const fields = new Map<string, string>();
  for (const part of page.split(/^## /m).slice(1)) {
    const [name = '', ...lines] = part.split('\n');
    const words = lines.filter((line) => !line.startsWith('>')).join('\n');
    fields.set(name.trim(), words.trim());
  }
  return fields;
}

const listOf = (words: string) =>
  words
    .split('\n')
    .filter((line) => line.startsWith('- '))
    .map((line) => line.slice(2).trim());

/** How long each may be: Microsoft's pages, read on 2026-12-25. */
const MOST: Record<string, number> = {
  Description: 10_000,
  // Longer ones are cut off in some places.
  'Short description': 270,
  'New in this version': 1500,
};
const ALWAYS = [
  'Description',
  'Short description',
  'Features',
  'Search words',
  'Why it needs full trust',
];
/** AGENTS.md, "The feel": no hype, no exclamation marks, and no words a parent would have to look up. */
const NEVER =
  /!|\b(amazing|stunning|revolutionary|effortless(ly)?|seamless(ly)?|powerful|ultimate|EXIF|HEIC|FFmpeg|H\.264|JSON|codec|WebView)\b/i;

export function problemsIn(fields: ReadonlyMap<string, string>, version: string): string[] {
  const all: string[] = [];
  const wanted =
    version === '1.0.0' || version.startsWith('0.') ? ALWAYS : [...ALWAYS, 'New in this version'];
  for (const name of wanted)
    if (!fields.get(name)) all.push(`The Store's page: nothing under "${name}".`);
  for (const [name, most] of Object.entries(MOST)) {
    const long = fields.get(name)?.length ?? 0;
    if (long > most)
      all.push(`The Store's page: "${name}" has ${long} letters, and may have ${most}.`);
  }
  const features = listOf(fields.get('Features') ?? '');
  if (features.length > 20 || features.some((f) => f.length > 200))
    all.push("The Store's page: at most 20 features, of at most 200 letters each.");
  if (listOf(fields.get('Search words') ?? '').length > 7)
    all.push("The Store's page: at most seven search words.");
  for (const name of ['Description', 'Short description', 'Features', 'New in this version']) {
    const said = NEVER.exec(fields.get(name) ?? '')?.[0];
    if (said) all.push(`The Store's page: "${said}" under "${name}" isn't how we talk.`);
    if (/https?:/.test(fields.get(name) ?? ''))
      all.push(`The Store's page: no web address under "${name}".`);
  }
  return all;
}
