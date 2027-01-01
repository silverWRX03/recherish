/**
 * Somebody with joints, on the world: every piece is drawn once and from then on only moved, so that they move as
 * smoothly as the screen can show. How the pieces hold together goes with what they are made of: card on brass pins, clay
 * pressed together, watercolor that runs into itself where two strokes meet, wood on balls.
 */
import { type Body, type Bone, clamp, type HorseBody, wideOf } from '@recherish/engine';
import {
  brushed,
  type Cut,
  type FavoritePicture,
  type Has,
  inOrder,
  type MadeOf,
  PEOPLE_CUT,
  type PersonSheet,
} from '@recherish/themes';
import { box, layer, show, style, svg } from './draw.ts';
import type { Hanging } from './loose.ts';
import { FLEETING, layPicture, needNow } from './made/figure.ts';
import { turnReal } from './made/real.ts';
import { drawPicture } from './runner.ts';

/** How far round the light is from where a mirror has it: twice as far as it comes from the side. */
const MIRRORED = 80 / 360;

/** More pictures than this for one thing in a hand are painted less finely, so that nobody has to wait for them. */
const MANY = 6;

/** How large a pin is as a rule. */
const PIN = 6.8;

/** What somebody has in their hands, and hands of their own for it. */
export type Holds = Has & Pick<PersonSheet, 'hands'>;

/** The pieces of their right arm, which is before them as they go right, and of their left one. */
const RIGHT = /^(tool|(arm|forearm|hand)N)$/;
const LEFT = /^(arm|forearm|hand)F$/;
/** Where both hands work, before whatever they wear or carry there. */
const WORKS = /^(tool|hand[NF])$/;

/**
 * How near to us a piece of somebody is whose two hands hold things in ways of their own. Seen in a mirror it is the other
 * arm that is before them: the left one stays the left one.
 */
export function nearness(piece: string, mirrored: boolean): number {
  const [before, behind] = mirrored ? [LEFT, RIGHT] : [RIGHT, LEFT];
  if (before.test(piece)) return 2;
  if (WORKS.test(piece)) return 1;
  return behind.test(piece) ? -1 : 0;
}

let cards = 0;

/**
 * A piece of card: a hair of white at its cut edge, and the shadow it throws on what is right behind it. It hangs on a
 * brass `pin` that large, or on none that is seen.
 */
function card(parent: Element, picture: FavoritePicture, pin: number): void {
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
  if (!pin) return;
  const brass = svg('radialGradient', { id: `${id}-pin`, cx: '36%', cy: '30%', r: '75%' }, defs);
  for (const [at, color] of [
    [0, '#fff3c6'],
    [0.35, '#e9bd58'],
    [0.8, '#a8741f'],
    [1, '#7a4f12'],
  ] as const)
    svg('stop', { offset: at, 'stop-color': color }, brass);
  const head = svg('g', pin === PIN ? {} : { transform: `scale(${(pin / PIN).toFixed(3)})` }, ink);
  svg('circle', { cx: 0.8, cy: 1.6, r: 7.6, fill: '#0a0a18', opacity: 0.35 }, head);
  svg('circle', { r: PIN, fill: `url(#${id}-pin)` }, head);
  svg('path', { d: 'M-3.4,0 L3.4,0', stroke: '#6b4410', 'stroke-width': 1.3, opacity: 0.7 }, head);
}

/** One picture of a piece; `lit` is what is turned in it, where the light stays. */
interface Look {
  e: HTMLElement;
  lit?: HTMLElement;
  /** What was painted, or will be once it is seen. */
  painted?: Element;
}

export class Doll {
  readonly root: HTMLDivElement;
  /** Each of its pieces, and its pictures: one, but for what bends in their hand. */
  private readonly pieces: { name: string; looks: Look[] }[] = [];
  private readonly cut: Cut;
  /** Their two arms do different things, so it has to be seen which one is before them. */
  private readonly handed: boolean;
  private mirrored?: boolean;

  /** `scale` is how large the world shows one of the body's units. */
  constructor(
    parent: Element,
    pictures: Readonly<Record<string, FavoritePicture | null>>,
    scale: number,
    made?: MadeOf,
    has: Holds = {},
    /** Whose pieces: the runner's own, or somebody's of the sheet's other people. */
    who = 'body',
    cut: Cut = PEOPLE_CUT,
  ) {
    this.cut = cut;
    const hands: Readonly<Record<string, NonNullable<Holds['hands']>['far']>> = {
      handN: has.hands?.near,
      handF: has.hands?.far,
    };
    this.handed = has.hands !== undefined;
    this.root = box(`show-doll show-doll--${made ?? 'paper'}`, parent);
    for (const name of inOrder(has, cut)) {
      const own = name !== 'tool' && name !== 'ball';
      const hand = hands[name];
      const names = hand
        ? [hand.picture, ...(hand.looks ?? [])]
        : own
          ? [cut.nameOf(name, who)]
          : name === 'ball'
            ? [has.with?.picture ?? '']
            : [has.hold?.picture ?? '', ...(has.hold?.looks ?? [])];
      const looks: Look[] = [];
      for (const one of names) {
        const picture = pictures[one];
        if (!picture) continue;
        const e = box('show-limb', this.root);
        // Real ones are kept still under the light, and their pictures turned.
        if (made === 'real') looks.push({ e, lit: layPicture(e, picture, made, scale) });
        else if (made) {
          const painted = layPicture(
            e,
            made === 'watercolor' && own ? brushed(cut.reach(name), picture) : picture,
            made,
            scale,
            // Silk that bends has many pictures, and each of them is gone at once.
            names.length > MANY ? FLEETING : undefined,
          );
          looks.push({ e, painted });
        } else {
          card(e, picture, own ? cut.pin(name) : 0);
          looks.push({ e });
        }
      }
      if (looks.length) this.pieces.push({ name, looks });
    }
  }

  /** What goes with them is let go, and somewhere else now. */
  letsGo(gone: boolean): void {
    const ball = this.pieces.find(({ name }) => name === 'ball');
    for (const { e } of ball?.looks ?? []) show(e, !gone);
  }

  /** Which of their arms is before them. */
  private sides(mirrored: boolean): void {
    if (mirrored === this.mirrored) return;
    this.mirrored = mirrored;
    for (const { name, looks } of this.pieces)
      for (const { e } of looks) style(e, 'z-index', `${nearness(name, mirrored)}`);
  }

  /** `spin` turns it round about itself: a flat thing is thinner seen from the side, but never gone. */
  draw(
    body: Body | HorseBody,
    scale: number,
    spin = 0,
    loose: Readonly<Record<string, Hanging>> = {},
  ): void {
    const bones = body as unknown as Record<string, Bone>;
    const wide = wideOf(spin);
    if (this.handed) this.sides(wide < 0);
    style(this.root, 'transform', `scale(${(scale * wide).toFixed(4)},${scale.toFixed(4)})`);
    for (const { name, looks } of this.pieces) {
      const bone = bones[name] ?? (bones.hips as Bone);
      const { x, y, deg, aside }: Hanging = loose[name] ?? bone;
      const look = name === 'handF' ? (body as Body).handLook : body.look;
      const seen = Math.round(clamp(look ?? 0, 0, 1) * (looks.length - 1));
      if (looks.length > 1) for (const [i, l] of looks.entries()) show(l.e, i === seen);
      const { e, lit, painted } = looks[seen] as Look;
      if (painted) needNow(painted);
      const turned = deg - this.cut.drawnAt(name);
      // Something loose doesn't turn round with them, so it isn't seen from its edge.
      const whole = name === 'ball' ? ` scale(${(1 / Math.abs(wide)).toFixed(3)},1)` : '';
      // Cloth keeps to where it is held, and is the further aside the lower down it is.
      const sways = aside
        ? ` translate(0,${aside.from}px) skewX(${(-aside.deg).toFixed(2)}deg) translate(0,${-aside.from}px)`
        : '';
      // An arm that points toward us is as thick as ever, and only seems shorter.
      const { seen: part = 1 } = bone;
      const hangs = part < 1 ? `${sways} scale(1,${part.toFixed(3)})` : sways;
      if (lit) {
        const round = turned.toFixed(2);
        const pulled = hangs && ` rotate(${round}deg)${hangs} rotate(${-round}deg)`;
        style(e, 'transform', `translate(${x.toFixed(2)}px,${y.toFixed(2)}px)${whole}${pulled}`);
        const k = turned / 360;
        // The light comes from up on the left, also for somebody who is seen in a mirror.
        turnReal(lit, k, wide < 0 ? k - MIRRORED : k);
        continue;
      }
      style(
        e,
        'transform',
        `translate(${x.toFixed(2)}px,${y.toFixed(2)}px)${whole} rotate(${turned.toFixed(2)}deg)${hangs}`,
      );
    }
  }
}
