import type { Page } from '@playwright/test';
import { buildStory } from '@recherish/autobuilder';
import { type Asset, createProject, type Project } from '@recherish/schema';

/** So many photos, two months apart. */
const photosOf = (many: number): Asset[] =>
  Array.from({ length: many }, (_, i) => ({
    id: `a${i.toString(16).padStart(4, '0')}`,
    type: 'image',
    path: `media/originals/IMG_${1000 + i}.jpg`,
    originalName: `IMG_${1000 + i}.jpg`,
    width: i % 3 ? 4032 : 3024,
    height: i % 3 ? 3024 : 4032,
    capturedAt: new Date(Date.UTC(2009, i * 2, 3, 14)).toISOString(),
    dateSource: 'exif',
  }));

/** What the made-up PC was asked to make a video of, and what the test has it say about that. */
interface Making {
  asked: { id: string; name: string; plays: string; again: boolean };
  tell(told: object): void;
  done(saved: boolean): void;
  broke(kind: string): void;
}

const making = (page: Page) =>
  page.waitForFunction(() => (window as unknown as { __making?: Making }).__making);

/** Waits until the page asks for a video, and gives how it asked. */
export const videoAsked = async (page: Page) =>
  (await making(page)).evaluate((making) => (making as Making).asked);

/** The video is being made, and the page hears this about it. */
export const tellsOfVideo = async (page: Page, ...told: object[]) =>
  (await making(page)).evaluate((making, told) => {
    for (const one of told) (making as Making).tell(one);
  }, told);

/** The video is there, or it broke off, and why. */
export const endsVideo = async (page: Page, broke?: string) =>
  (await making(page)).evaluate((making, broke) => {
    Object.assign(window, { __making: undefined });
    if (broke) (making as Making).broke(broke);
    else (making as Making).done(true);
  }, broke);

/** A PC that is only made up, with two boxes on it: for what the page does with its answers. */
export async function onMadeUpPC(
  page: Page,
  answers: {
    open_box?: Record<string, string>;
    throw_away?: 'no bin' | 'slowly';
    /** So many photos are in the first box. */
    photos?: number;
    /** Simple answers to anything else it is asked. */
    other?: Record<string, unknown>;
  } = {},
): Promise<void> {
  const box = (n: number, name: string): Project => {
    const empty = createProject({
      projectId: `6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4${n}`,
      seed: n,
      subjects: [name],
      occasion: 'graduation',
      now: '2026-12-22T21:00:00.000Z',
    });
    const assets = n === 1 ? photosOf(answers.photos ?? 0) : [];
    return assets.length ? buildStory({ ...empty, assets }) : empty;
  };
  const boxes = [box(1, 'Emma'), box(2, 'Jonas')].map((p) => ({
    id: p.projectId,
    title: p.meta.title,
    text: JSON.stringify(p),
  }));
  await page.addInitScript(
    ({ boxes, answers }) => {
      const asked: string[] = [];
      const gone = new Set<string>();
      const heard = new Map<number, (message: object) => void>();
      type Args = { id?: string; forGood?: boolean; tell?: { id: number } };
      const invoke = async (what: string, args: Args = {}) => {
        const id = args.id as string;
        asked.push(what === 'throw_away' ? `${what}${args.forGood ? ' for good' : ''}` : what);
        if (what === 'list_boxes') {
          const there = boxes.filter((b) => !gone.has(b.id));
          return {
            boxes: there.map(({ id, title }) => ({
              id,
              title,
              subjects: [title],
              updatedAt: '2026-12-22T21:00:00.000Z',
              photoCount: 0,
              coverTurns: 0,
            })),
            unreadable: 0,
            away: false,
          };
        }
        if (what === 'open_box') {
          const no = answers.open_box?.[id];
          if (no) throw { kind: no, more: 'made up' };
          return { text: boxes.find((b) => b.id === id)?.text, earlier: false };
        }
        if (what === 'throw_away') {
          await new Promise((r) => setTimeout(r, answers.throw_away === 'slowly' ? 600 : 30));
          if (gone.has(id)) throw { kind: 'gone', more: 'made up' };
          if (!args.forGood && answers.throw_away === 'no bin')
            throw { kind: 'not recycled', more: 'made up' };
          gone.add(id);
        }
        if (what === 'make_video') {
          const { tell, ...how } = args as Args & { video?: object };
          delete how.video;
          let index = 0;
          return new Promise((done, fail) => {
            const __making = {
              asked: how,
              tell: (message: object) => heard.get(tell?.id ?? 0)?.({ index: index++, message }),
              done,
              broke: (kind: string) => fail({ kind, more: 'made up' }),
            };
            Object.assign(window, { __making });
          });
        }
        return answers.other?.[what] ?? null;
      };
      let next = 0;
      Object.assign(window, {
        isTauri: true,
        __asked: asked,
        __TAURI_INTERNALS__: {
          invoke,
          transformCallback: (hear: (message: object) => void) => {
            heard.set(++next, hear);
            return next;
          },
          unregisterCallback: () => undefined,
          convertFileSrc: (path: string, kind: string) => `http://${kind}.localhost/${path}`,
        },
      });
    },
    { boxes, answers },
  );
}
