import { layLine, placements } from '@recherish/engine';
import { describe, expect, it } from 'vitest';
import { FAVORITES, footOf } from '../src/index.ts';
import { lay } from './lay.ts';
import { lineBox } from './lineBox.ts';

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
});
