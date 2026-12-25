/**
 * Five of today's drawings in four styles, as one layer of filters over sheets nobody touched. A try-out for the plan
 * in `docs/phases/phase-more-favorites.md`, not app code. From the repo's root:
 *
 *     node docs/design/concepts/more-favorites/styles.mjs <folder for the picture>
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const root = path.resolve(import.meta.dirname, '../../../..');
const out = path.resolve(process.argv[2] ?? '.');
const fav = (id) => JSON.parse(fs.readFileSync(`${root}/favorites/${id}/favorite.json`, 'utf8'));
const pics = [['baseball', 'mitt'], ['hockey', 'stride1'], ['dance', 'dancer'], ['horses', 'gallop1'], ['art', 'palette']];
let n = 0;
const lum = (c) => { const v = parseInt(c.slice(1, 7), 16); return (0.299 * (v >> 16) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255; };
function picture(p, style) {
  const id = `p${n++}`;
  let defs = '';
  const first = {};
  for (const [name, b] of Object.entries(p.blends ?? {})) {
    first[name] = b.stops[Math.floor(b.stops.length / 2)][1];
    const stops = b.stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('');
    defs += b.kind === 'round' ? `<radialGradient id="${id}-${name}" r="62%">${stops}</radialGradient>`
      : `<linearGradient id="${id}-${name}" x1="0" y1="0" x2="${b.kind === 'across' ? 1 : 0}" y2="${b.kind === 'across' ? 0 : 1}">${stops}</linearGradient>`;
  }
  const flat = (c) => (c?.startsWith('#') ? c : first[c]);
  const paint = (c) => (!c ? 'none' : c.startsWith('#') ? c : `url(#${id}-${c})`);
  const [x, y, w, h] = p.box;
  const u = Math.max(w, h) / 600; // one picture dot at the size shown
  const shapes = p.shapes.filter((s) => !s.figure || s.figure === 'female').map((s) => {
    const base = `d="${s.d}" ${s.width ? `stroke-width="${s.width}"` : ''} ${s.opacity ? `opacity="${s.opacity}"` : ''} stroke-linecap="round" stroke-linejoin="round"`;
    if (s.blur) return style === 'chalk' || style === 'water' ? '' : `<path ${base} fill="${paint(s.fill)}" stroke="${paint(s.stroke)}" style="filter:blur(${s.blur}px)"/>`;
    if (style === 'paper') return `<path ${base} fill="${paint(s.fill)}" stroke="${paint(s.stroke)}"/>`;
    if (style === 'clay') return `<path ${base} fill="${flat(s.fill) ?? 'none'}" stroke="${flat(s.stroke) ?? 'none'}" filter="url(#clay-${id})"/>`;
    if (style === 'water') return `<path ${base} fill="${s.fill ? '#fbf8f0' : 'none'}" stroke="${s.stroke ? '#fbf8f0' : 'none'}" filter="url(#lift-${id})"/><path ${base} fill="${flat(s.fill) ?? 'none'}" stroke="${flat(s.stroke) ?? 'none'}" filter="url(#water-${id})"/>`;
    // chalk: a rubbed fill and a drawn edge, dark colors turned to light ones
    const lift = (c) => { if (!c) return c; const v = parseInt(c.slice(1, 7), 16); const k = lum(c) < 0.45 ? 0.5 : 0.2; return `#${[v >> 16, (v >> 8) & 255, v & 255].map((q) => Math.round(q + (255 - q) * k).toString(16).padStart(2, '0')).join('')}`; };
    const f = lift(flat(s.fill)); const st = lift(flat(s.stroke));
    return `${f ? `<path d="${s.d}" fill="#23312b"/><path d="${s.d}" fill="${f}" opacity="0.8" filter="url(#rub-${id})"/>` : ''}<path d="${s.d}" fill="none" stroke="${st ?? f}" stroke-width="${s.stroke && !s.fill ? s.width : 9 * u}" stroke-linecap="round" stroke-linejoin="round" filter="url(#chalk-${id})"/>`;
  }).join('');
  const box = `x="${x - w * 0.1}" y="${y - h * 0.1}" width="${w * 1.2}" height="${h * 1.2}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"`;
  defs += `<filter id="clay-${id}" ${box}>
    <feTurbulence type="fractalNoise" baseFrequency="${0.012 / u}" numOctaves="2" seed="4" result="big"/>
    <feDisplacementMap in="SourceGraphic" in2="big" scale="${9 * u}" xChannelSelector="R" yChannelSelector="G" result="lump"/>
    <feGaussianBlur in="lump" stdDeviation="${3 * u}" result="soft"/>
    <feComponentTransfer in="soft" result="round"><feFuncA type="linear" slope="9" intercept="-4"/></feComponentTransfer>
    <feGaussianBlur in="round" stdDeviation="${7 * u}" result="hill"/>
    <feTurbulence type="fractalNoise" baseFrequency="${0.03 / u} ${0.11 / u}" numOctaves="2" seed="9" result="prints"/>
    <feColorMatrix in="prints" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.24 0 0 0 0" result="printsA"/>
    <feComposite in="hill" in2="printsA" operator="arithmetic" k2="1" k3="0.55" result="bumps"/>
    <feDiffuseLighting in="bumps" surfaceScale="${13 * u}" diffuseConstant="1.06" lighting-color="#fff6ea" result="lit"><feDistantLight azimuth="235" elevation="52"/></feDiffuseLighting>
    <feComposite in="lit" in2="round" operator="arithmetic" k1="1.16" k2="0" k3="0.02" result="body"/>
    <feSpecularLighting in="bumps" surfaceScale="${9 * u}" specularConstant="0.35" specularExponent="16" lighting-color="#ffffff" result="shine"><feDistantLight azimuth="235" elevation="55"/></feSpecularLighting>
    <feComposite in="shine" in2="round" operator="in" result="shineIn"/>
    <feComposite in="body" in2="round" operator="in" result="bodyIn"/>
    <feDropShadow in="bodyIn" dx="${5 * u}" dy="${7 * u}" stdDeviation="${5 * u}" flood-color="#1c1208" flood-opacity="0.42" result="sh"/>
    <feMerge><feMergeNode in="sh"/><feMergeNode in="shineIn"/></feMerge></filter>
  <filter id="lift-${id}" ${box}><feTurbulence type="fractalNoise" baseFrequency="${0.018 / u}" numOctaves="4" seed="3" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="${15 * u}" xChannelSelector="R" yChannelSelector="G"/></filter>
  <filter id="water-${id}" ${box}>
    <feTurbulence type="fractalNoise" baseFrequency="${0.018 / u}" numOctaves="4" seed="3" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="${15 * u}" xChannelSelector="R" yChannelSelector="G" result="edge"/>
    <feGaussianBlur in="edge" stdDeviation="${6 * u}" result="in1"/>
    <feComposite in="edge" in2="in1" operator="arithmetic" k2="1" k3="-0.72" result="rim"/>
    <feColorMatrix in="n" type="matrix" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 2.6 0 0 0 -0.62" result="wash"/>
    <feComposite in="edge" in2="wash" operator="in" result="pool"/>
    <feComponentTransfer in="edge" result="thin"><feFuncA type="linear" slope="0.5"/></feComponentTransfer>
    <feComponentTransfer in="pool" result="pool2"><feFuncA type="linear" slope="0.5"/></feComponentTransfer>
    <feComponentTransfer in="rim" result="rim2"><feFuncR type="linear" slope="0.62"/><feFuncG type="linear" slope="0.62"/><feFuncB type="linear" slope="0.66"/><feFuncA type="linear" slope="1.1"/></feComponentTransfer>
    <feMerge><feMergeNode in="thin"/><feMergeNode in="pool2"/><feMergeNode in="rim2"/></feMerge></filter>
  <filter id="rub-${id}" ${box}><feTurbulence type="fractalNoise" baseFrequency="${0.16 / u} ${0.045 / u}" numOctaves="3" seed="5" result="g"/><feColorMatrix in="g" type="matrix" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 5 0 0 -1.9" result="gr"/><feComposite in="SourceGraphic" in2="gr" operator="in"/></filter>
  <filter id="chalk-${id}" ${box}><feTurbulence type="fractalNoise" baseFrequency="${0.03 / u}" numOctaves="2" seed="8" result="w"/><feDisplacementMap in="SourceGraphic" in2="w" scale="${8 * u}" xChannelSelector="R" yChannelSelector="G" result="wob"/><feTurbulence type="fractalNoise" baseFrequency="${0.3 / u}" numOctaves="2" seed="2" result="g"/><feColorMatrix in="g" type="matrix" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 8 0 0 -2.7" result="gr"/><feComposite in="wob" in2="gr" operator="in"/></filter>`;
  return `<svg viewBox="${x - w * 0.06} ${y - h * 0.06} ${w * 1.12} ${h * 1.12}" class="${style}"><defs>${defs}</defs>${shapes}</svg>`;
}
const styles = [['paper', 'Cut paper (today)'], ['clay', 'Clay'], ['chalk', 'Chalk'], ['water', 'Watercolor']];
const rows = styles.map(([s, label]) => `<div class="row ${s}"><b>${label}</b>${pics.map(([f, p]) => `<div>${picture(fav(f).pictures[p], s)}</div>`).join('')}</div>`).join('');
const html = `<!doctype html><style>*{margin:0;box-sizing:border-box}body{width:1800px;font:600 24px Georgia}.row{display:flex;height:340px;padding:18px;gap:14px;position:relative}.row>div{flex:1;display:flex;align-items:center;justify-content:center}.row svg{width:310px;height:300px}.row b{position:absolute;left:18px;top:12px;opacity:.75}
.paper{background:#e9dfca}.clay{background:#cfe0d2}.chalk{background:#23312b;color:#eee}.water{background:#fbf8f0}</style>${rows}`;
const b = await chromium.launch({ channel: 'msedge', headless: true });
const pg = await b.newPage({ viewport: { width: 1800, height: 1360 } });
await pg.setContent(html);
await pg.screenshot({ path: path.join(out, 'styles.png') });
await b.close();
