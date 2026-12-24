import type { Page } from '@playwright/test';
import { createProject } from '@recherish/schema';

type Away = Record<string, { drive?: string; computer?: string }>;

/** From now on these boxes can't be reached, and all the others can. */
export const putAway = (page: Page, away: Away) =>
  page.evaluate((away) => Object.assign(window, { __away: away }), away);

/** What the page has asked for, in order. */
export const askedFor = (page: Page) =>
  page.evaluate(() => [...(window as unknown as { __asked: string[] }).__asked]);

/** A PC that is only made up, with two boxes on it: for what the page does with its answers. */
export async function onMadeUpPC(
  page: Page,
  answers: {
    open_box?: Record<string, string>;
    throw_away?: 'no bin' | 'slowly';
    /** Boxes that can't be reached, and where they are. The test changes it with `putAway`. */
    away?: Away;
  } = {},
): Promise<void> {
  const box = (n: number, name: string) =>
    createProject({
      projectId: `6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4${n}`,
      seed: n,
      subjects: [name],
      occasion: 'graduation',
      now: '2026-12-22T21:00:00.000Z',
    });
  const boxes = [box(1, 'Emma'), box(2, 'Jonas')].map((p) => ({
    id: p.projectId,
    title: p.meta.title,
    text: JSON.stringify(p),
  }));
  await page.addInitScript(
    ({ boxes, answers }) => {
      const asked: string[] = [];
      const gone = new Set<string>();
      const invoke = async (what: string, args: { id?: string; forGood?: boolean } = {}) => {
        const id = args.id as string;
        asked.push(what === 'throw_away' ? `${what}${args.forGood ? ' for good' : ''}` : what);
        const { __away: away } = window as unknown as { __away: Away };
        if (what === 'list_boxes') {
          const there = boxes.filter((b) => !gone.has(b.id));
          there.sort((a, b) => Number(a.id in away) - Number(b.id in away));
          return {
            boxes: there.map(({ id, title }) => ({
              id,
              title,
              subjects: [title],
              updatedAt: '2026-12-22T21:00:00.000Z',
              photoCount: 0,
              coverTurns: 0,
              ...(away[id] ? { away: away[id] } : {}),
            })),
            unreadable: 0,
            away: Object.keys(away).length > 0,
          };
        }
        if (id && away[id]) throw { kind: 'away', more: 'made up' };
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
        return null;
      };
      let next = 0;
      Object.assign(window, {
        isTauri: true,
        __asked: asked,
        __away: answers.away ?? {},
        __TAURI_INTERNALS__: {
          invoke,
          transformCallback: () => ++next,
          unregisterCallback: () => undefined,
          convertFileSrc: (path: string, kind: string) => `http://${kind}.localhost/${path}`,
        },
      });
    },
    { boxes, answers },
  );
}
