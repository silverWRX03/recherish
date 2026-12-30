/**
 * Somebody with joints, on the world: every piece is drawn once and from then on only moved, so that they move as
 * smoothly as the screen can show. How the pieces hold together goes with what they are made of: card on brass pins, clay
 * pressed together, watercolor that runs into itself where two strokes meet, wood on balls.
 */
import type { Body, Bone } from '@recherish/engine';
import {
  brushed,
  type FavoritePicture,
  type MadeOf,
  PIECES,
  type Piece,
  pieceName,
} from '@recherish/themes';
import { box, layer, style, svg } from './draw.ts';
import { layPicture } from './made/figure.ts';
import { turnReal } from './made/real.ts';
import { drawPicture } from './runner.ts';

/** Where a pin is seen: at the top of these, over whatever they hang from. */
const PINNED: ReadonlySet<Piece> = new Set([
  'hips',
  'chest',
  'armN',
  'forearmN',
  'shinN',
  'footN',
  'forearmF',
  'shinF',
]);

/** How far round the light is from where a mirror has it: twice as far as it comes from the side. */
const MIRRORED = 80 / 360;

let cards = 0;

/** A piece of card: a hair of white at its cut edge, and the shadow it throws on what is right behind it. */
function card(parent: Element, picture: FavoritePicture, pinned: boolean): void {
  const id = `card${++cards}`;
  const ink = layer(parent);
  const defs = svg('defs', {}, ink);
  const [x, y, w, h] = picture.box;
  const f = svg('filter', { id, x, y, width: w, height: h, filterUnits: 'userSpaceOnUse' }, defs);
  // The cut edge, seen from above: inside of it all round, and lighter than the print on the card.
  svg('feMorphology', { in: 'SourceAlpha', operator: 'erode', radius: 1.3, result: 'in' }, f);
  svg('feComposite', { in: 'SourceAlpha', in2: 'in', operator: 'out', result: 'rim' }, f);
  svg('feFlood', { 'flood-color': '#ffffff', 'flood-opacity': 0.42 }, f);
  svg('feComposite', { in2: 'rim', operator: 'in', result: 'edge' }, f);
  svg('feGaussianBlur', { in: 'SourceAlpha', stdDeviation: 2.6, result: 'soft' }, f);
  svg('feFlood', { 'flood-color': '#0a0a18', 'flood-opacity': 0.5 }, f);
  svg('feComposite', { in2: 'soft', operator: 'in', result: 'shade' }, f);
  const all = svg('feMerge', {}, f);
  for (const of of ['shade', 'SourceGraphic', 'edge']) svg('feMergeNode', { in: of }, all);
  const g = svg('g', { filter: `url(#${id})` }, ink);
  drawPicture(g, picture, id);
  if (!pinned) return;
  const brass = svg('radialGradient', { id: `${id}-pin`, cx: '36%', cy: '30%', r: '75%' }, defs);
  for (const [at, color] of [
    [0, '#fff3c6'],
    [0.35, '#e9bd58'],
    [0.8, '#a8741f'],
    [1, '#7a4f12'],
  ] as const)
    svg('stop', { offset: at, 'stop-color': color }, brass);
  svg('circle', { cx: 0.8, cy: 1.6, r: 7.6, fill: '#0a0a18', opacity: 0.35 }, ink);
  svg('circle', { r: 6.8, fill: `url(#${id}-pin)` }, ink);
  svg('path', { d: 'M-3.4,0 L3.4,0', stroke: '#6b4410', 'stroke-width': 1.3, opacity: 0.7 }, ink);
}

export class Doll {
  readonly root: HTMLDivElement;
  private readonly pieces = new Map<Piece | 'tool', HTMLElement>();
  /** Real ones are kept still under the light, and their pictures turned. */
  private readonly lit = new Map<Piece | 'tool', HTMLElement>();

  /** `scale` is how large the world shows one of the body's units. */
  constructor(
    parent: Element,
    pictures: Readonly<Record<string, FavoritePicture | null>>,
    scale: number,
    made?: MadeOf,
    hold?: { picture: string; under?: boolean | undefined },
    /** Whose pieces: the runner's own, or somebody's of the sheet's other people. */
    who = 'body',
  ) {
    this.root = box(`show-doll show-doll--${made ?? 'paper'}`, parent);
    const under = hold?.under ? 'hips' : 'armN';
    for (const name of PIECES.flatMap((q) =>
      hold && q === under ? (['tool', q] as const) : [q],
    )) {
      const picture =
        name === 'tool' ? pictures[hold?.picture ?? ''] : pictures[pieceName(name, who)];
      if (!picture) continue;
      const e = box('show-limb', this.root);
      if (made === 'real') this.lit.set(name, layPicture(e, picture, made, scale));
      else if (made)
        layPicture(
          e,
          made === 'watercolor' && name !== 'tool' ? brushed(name, picture) : picture,
          made,
          scale,
        );
      else card(e, picture, name !== 'tool' && PINNED.has(name));
      this.pieces.set(name, e);
    }
  }

  /** `spin` turns it round about itself: a flat thing is thinner seen from the side, but never gone. */
  draw(body: Body, scale: number, spin = 0): void {
    const c = Math.cos(spin * Math.PI * 2);
    const wide = (c < 0 ? -1 : 1) * Math.max(Math.abs(c), 0.1);
    style(this.root, 'transform', `scale(${(scale * wide).toFixed(4)},${scale.toFixed(4)})`);
    for (const [name, e] of this.pieces) {
      const { x, y, deg } = body[name] as Bone;
      // The hips, the chest and the head stand up from their joint; everything else hangs from it.
      const turned = name === 'hips' || name === 'chest' || name === 'head' ? deg : deg - 180;
      const lit = this.lit.get(name);
      if (lit) {
        style(e, 'transform', `translate(${x.toFixed(2)}px,${y.toFixed(2)}px)`);
        const k = turned / 360;
        // The light comes from up on the left, also for somebody who is seen in a mirror.
        turnReal(lit, k, wide < 0 ? k - MIRRORED : k);
        continue;
      }
      style(
        e,
        'transform',
        `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) rotate(${turned.toFixed(2)}deg)`,
      );
    }
  }
}
