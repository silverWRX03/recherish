import { buildStory } from '@recherish/autobuilder';
import { rng } from '@recherish/engine';
import { type Asset, createProject, type Project } from '@recherish/schema';

/** A made-up box for the line layout: any name, any number of photos, some of them home movies. */
export function lineBox(
  subjects: string[],
  photos: number,
  opts: { movies?: number; birthday?: string | null; favorite?: string; parts?: string[] } = {},
): Project {
  const p = createProject({
    projectId: '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b',
    seed: 2026,
    subjects,
    occasion: 'graduation',
    ...(opts.birthday === null ? {} : { birthday: opts.birthday ?? '2008-05-12' }),
    now: '2026-12-20T21:00:00.000Z',
  });
  const r = rng(5, 'line');
  const start = Date.UTC(2008, 0, 1);
  const span = Date.UTC(2026, 5, 1) - start;
  const when = () => ({
    capturedAt: new Date(start + r.next() * span).toISOString(),
    dateSource: 'exif' as const,
  });
  const assets: Asset[] = [
    ...Array.from({ length: photos }, (_, i): Asset => {
      const tall = r.next() > 0.6;
      return {
        id: `a${i.toString(16).padStart(4, '0')}`,
        type: 'image',
        path: `media/originals/a${i}.jpg`,
        originalName: `IMG_${i}.jpg`,
        width: tall ? 3024 : 4032,
        height: tall ? 4032 : 3024,
        ...when(),
      };
    }),
    ...Array.from(
      { length: opts.movies ?? 0 },
      (_, i): Asset => ({
        id: `m${i.toString(16).padStart(4, '0')}`,
        type: 'video',
        path: `media/originals/m${i}.mp4`,
        originalName: `MOV_${i}.mp4`,
        width: i % 2 ? 1080 : 1920,
        height: i % 2 ? 1920 : 1080,
        durationSec: 9 + i * 7,
        ...when(),
      }),
    ),
  ];
  const built = buildStory({ ...p, assets });
  return {
    ...built,
    theme: { ...built.theme, ...(opts.favorite ? { favoriteId: opts.favorite } : {}) },
    chapters: built.chapters.map((c) => {
      const own = opts.parts?.[c.order];
      return own ? { ...c, favoriteId: own } : c;
    }),
  };
}
