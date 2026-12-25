import { layLine, placements } from '@recherish/engine';
import { describe, expect, it } from 'vitest';
import streamer from '../../../themes/celebration/line.json' with { type: 'json' };
import { FAVORITES, footOf, type LinePlan, loadFavorite } from '../src/index.ts';
import { HALF, lay, seenAt } from './lay.ts';
import { lineBox } from './lineBox.ts';

describe('the opening words', () => {
  it.each(FAVORITES.map((f) => f.id))('are clear of the edge of the picture: %s', (id) => {
    for (const [name, photos, birthday] of [
      ['Emma', 12, '2008-05-12'],
      ['Emma', 60, '2008-05-12'],
      ['Emma', 12, null],
    ] as const) {
      const laid = lay(lineBox([name], photos, { favorite: id, birthday }));
      const title = laid.line.titles.find(
        (t) => t.kind === 'opening',
      ) as LinePlan['titles'][number];
      const seen = seenAt(laid, 'k-open');
      const a = (title.rotationDeg * Math.PI) / 180;
      // To the foot of a "g" under the last line.
      const low = (title.lines.length * title.size) / 2 + title.size * 0.12;
      for (const down of [-low, low]) {
        const p = seen(title.x - Math.sin(a) * down, title.y + Math.cos(a) * down);
        expect(Math.abs(p.y), `${id}, ${photos} photos`).toBeLessThan(HALF.y - 24);
      }
    }
  });
});

describe('the last stop of the line', () => {
  it('shows the flag whole, however long the story', () => {
    for (const photos of [12, 40, 90, 240]) {
      const laid = lay(lineBox(['Emma'], photos, { favorite: 'golf' }));
      const { finish, scale } = laid.line;
      const seen = seenAt(laid, 'k-end');
      // The tip of the pole, on a picture that stands upright as the camera does.
      const tilt = (5 * Math.PI) / 180;
      const up = -780 * scale ** 0.6;
      const tip = seen(finish.x - Math.sin(tilt) * up, finish.y + Math.cos(tilt) * up);
      expect(tip.y, `${photos} photos`).toBeGreaterThan(-HALF.y);
      expect(seen(finish.x, finish.y).y, `${photos} photos`).toBeLessThan(HALF.y * 0.8);
    }
  });
});

describe('the last view', () => {
  // And Celebration's own ribbon, which leads to a bunch of balloons.
  const ribbon = loadFavorite(streamer);
  if (!ribbon.ok) throw new Error(ribbon.problem);
  const own = ribbon.favorite;
  const leads = [own, ...FAVORITES].filter((f) => f.finish.kind === 'picture');
  it.each(leads.map((f) => [f.id, f] as const))(
    'shows what the line leads to whole: %s',
    (id, f) => {
      const picture = f.pictures[f.finish.picture ?? ''];
      if (!picture) throw new Error(`${id} leads to no picture`);
      const [left, top, w, h] = picture.box;
      for (const [name, photos] of [
        ['Emma', 12],
        ['Emma', 60],
        ['Emma', 240],
        ['Christopher', 60],
        ['Ben & Jo', 60],
      ] as const) {
        const box = lineBox([name], photos, f === own ? {} : { favorite: id });
        box.theme.themeId = 'celebration';
        const laid = lay(box);
        const { finish, scale, nameOnly } = laid.line;
        if (nameOnly) continue;
        const seen = seenAt(laid, 'k-all');
        for (const x of [left, left + w]) {
          for (const y of [top, top + h]) {
            const at = seen(finish.x + x * scale ** 0.6, finish.y + y * scale ** 0.6);
            expect(Math.abs(at.x), `${name}, ${photos} photos`).toBeLessThan(HALF.x);
            expect(Math.abs(at.y), `${name}, ${photos} photos`).toBeLessThan(HALF.y);
          }
        }
      }
    },
  );
});

/** Everyone who stands on the line, and is seen from head to foot. */
const standing = FAVORITES.flatMap((f) => {
  const { shape, size } = f.runner;
  if (shape.kind !== 'thing' || ['leans', 'points', 'upright'].includes(shape.turns)) return [];
  const [, top, w, h] = (f.pictures[shape.picture] as (typeof f.pictures)[string]).box;
  return [{ id: f.id, f, tall: ((shape.tip[1] - top) * size * 1.15) / Math.max(w, h) }];
});

describe('whoever stands on the line', () => {
  it.each(standing)('$id waits beside the photos of a part, never in front of one', (one) => {
    for (const [name, photos] of [
      ['Emma', 12],
      ['Emma', 40],
      ['Emma', 90],
      ['Emma', 240],
      ['Christopher', 60],
      ['Ben & Jo', 60],
    ] as const) {
      const { line, keepsake } = lay(lineBox([name], photos, { favorite: one.id }));
      const { nodes, chapters, camera } = keepsake.project;
      const course = layLine(line.start, line.curves, 12, 1260 * line.scale);
      const notes = new Set(nodes.filter((n) => n.kind === 'note').map((n) => n.id));
      const prints = [...placements(keepsake.project)].filter(([id]) => !notes.has(id));
      for (const { id } of chapters) {
        const target = camera.stops.find((s) => s.id === `k-${id}`)?.target;
        if (target?.kind !== 'pose') throw new Error('a part is a view');
        const at = course.at(new Map(line.rests).get(`k-${id}`) as number);
        // From the feet to the top of the head, upright on the picture.
        const a = (target.pose.rotationDeg * Math.PI) / 180;
        for (let up = 0.05; up < 1; up += 0.05) {
          const high = one.tall * line.scale ** 0.6 * up;
          const [x, y] = [at.x + Math.sin(a) * high, at.y - Math.cos(a) * high];
          const behind = prints.filter(([, p]) => {
            const r = (-p.rotationDeg * Math.PI) / 180;
            const [dx, dy] = [x - p.x, y - p.y];
            const across = Math.abs(dx * Math.cos(r) - dy * Math.sin(r));
            const down = dx * Math.sin(r) + dy * Math.cos(r);
            const [w, h] = [p.base.width * p.scale, p.base.height * p.scale];
            return (
              across < w / 2 && down > -h / 2 && down < h / 2 + footOf(one.f, p.base) * p.scale
            );
          });
          expect(
            behind.map(([n]) => n),
            `${name}, ${photos} photos`,
          ).toEqual([]);
        }
      }
    }
  });

  it.each(standing)('$id is as large as what they stand on, however big the story', (one) => {
    for (const photos of [12, 240]) {
      const { line } = lay(lineBox(['Emma'], photos, { favorite: one.id }));
      const { ready, view } = one.f.opening;
      const grown = ready === 0 || view ? line.scale ** 0.6 : 1;
      expect(line.opening.scale).toBeCloseTo(grown, 6);
    }
  });
});
