import type { Page } from '@playwright/test';
import { createProject } from '@recherish/schema';

/** A PC that is only made up, with two boxes on it: for what the page does with its answers. */
export async function onMadeUpPC(
  page: Page,
  answers: { open_box?: Record<string, string>; throw_away?: 'no bin' | 'slowly' } = {},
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
        return null;
      };
      let next = 0;
      Object.assign(window, {
        isTauri: true,
        __asked: asked,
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
