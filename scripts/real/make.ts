/**
 * Makes the pictures for Real, the last thing a keepsake can be made of (`docs/phases/phase-real.md`): each shape is
 * built in code (`shapes/`), and every ray of light is followed here, once, on a graphics card. Families get only the
 * finished pictures.
 *
 *     node scripts/real/make.ts <name…>                 makes them, where the app finds them
 *     node scripts/real/make.ts <name…> --look=<folder>  only a quick look at them, on the floor they lie on
 *
 * A name is as in `pictures.ts`, such as `trumpet/bell`; `trumpet/` is all of a favorite's.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { MADE_HERE, type Picture } from './pictures.ts';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const shape = (file: string) =>
  readFileSync(new URL(`./shapes/${file}`, import.meta.url), 'utf8').replaceAll('\r', '');
/** A line `//+file` in a scene stands for that file. */
const sceneOf = (name: string): string =>
  [
    shape('core.glsl'),
    shape(`${name}.glsl`).replace(/^\/\/\+(\S+)$/gm, (_all, file: string) => shape(file)),
    shape('trace.glsl'),
  ].join('\n');

/** What comes back from the browser: one large picture with every view on it, and where each lies. */
interface Sheet {
  picture: string;
  mask?: string;
  /** Left, top, width and height on it in dots, and its left and top in the drawing's own units. */
  views: [number, number, number, number, number, number][];
}

const args = process.argv.slice(2);
const look = args.find((a) => a.startsWith('--look='))?.slice(7);
const rays = Number(args.find((a) => a.startsWith('--rays='))?.slice(7) ?? 0);
const only = Number(args.find((a) => a.startsWith('--views='))?.slice(8) ?? 0);
const names = args.filter((a) => !a.startsWith('--'));
const wanted = MADE_HERE.filter((p) =>
  names.some((n) => (n.endsWith('/') ? p.name.startsWith(n) : p.name === n)),
);
if (!wanted.length) {
  console.log(`Which? ${MADE_HERE.map((p) => p.name).join(' ')}`);
  process.exit(1);
}

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
});
try {
  const page = await browser.newPage();
  page.on('console', (m) => console.log(m.text()));
  for (const p of wanted) {
    const start = performance.now();
    const ask = {
      ...p,
      rays: rays || (look ? Math.ceil(p.rays / 6) : p.rays),
      views: p.views ? only || p.views : 1,
      of: p.views ?? 1,
      png: Boolean(look),
      dots: look ? p.dots * (p.lookAt ?? 1) : p.dots,
    };
    const made: Sheet = await page.evaluate(inBrowser, { source: sceneOf(p.scene), p: ask });
    const [folder = '', name = ''] = p.name.split('/');
    const bytes = (url: string) => Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
    const took = `${((performance.now() - start) / 1000).toFixed(0)} s`;
    if (look) {
      mkdirSync(look, { recursive: true });
      const file = join(look, `${folder}-${name}.png`);
      writeFileSync(file, bytes(made.picture));
      console.log(file, took);
      continue;
    }
    const home = join(ROOT, folder === 'materials' ? 'materials' : `favorites/${folder}/real`);
    mkdirSync(home, { recursive: true });
    writeFileSync(join(home, `${name}.webp`), bytes(made.picture));
    if (made.mask) writeFileSync(join(home, `${name}.mask.webp`), bytes(made.mask));
    const list = join(home, 'pictures.json');
    let all: Record<string, unknown> = {};
    try {
      all = JSON.parse(readFileSync(list, 'utf8'));
    } catch {
      // The first of this folder.
    }
    all[name] = { dots: p.dots, views: made.views, ...(made.mask ? { mask: true } : {}) };
    const sorted = Object.fromEntries(Object.entries(all).sort(([a], [b]) => (a < b ? -1 : 1)));
    writeFileSync(list, `${JSON.stringify(sorted)}\n`);
    const kb = (url = '') => (bytes(url).length / 1024).toFixed(0);
    console.log(p.name, `${kb(made.picture)} KB`, made.mask ? `and ${kb(made.mask)} KB` : '', took);
  }
} finally {
  await browser.close();
}

/** Runs in the page, so it can use nothing from out here. */
async function inBrowser({
  source,
  p,
}: {
  source: string;
  p: Picture & { views: number; of: number; png: boolean };
}): Promise<Sheet> {
  const [bx, by, bw, bh] = p.box;
  const [w, h] = [Math.ceil(bw * p.dots), Math.ceil(bh * p.dots)];
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('webgl2', { premultipliedAlpha: false }) as WebGL2RenderingContext;
  for (const e of ['EXT_color_buffer_float', 'EXT_float_blend', 'OES_texture_float_linear'])
    g.getExtension(e);
  const HEAD = '#version 300 es\nprecision highp float; precision highp int;\n';
  const program = (fragment: string) => {
    const q = g.createProgram() as WebGLProgram;
    const parts: [number, string][] = [
      [
        g.VERTEX_SHADER,
        `${HEAD}void main(){ vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.; gl_Position=vec4(p,0,1); }`,
      ],
      [g.FRAGMENT_SHADER, fragment],
    ];
    for (const [type, text] of parts) {
      const one = g.createShader(type) as WebGLShader;
      g.shaderSource(one, text);
      g.compileShader(one);
      const said = g.getShaderInfoLog(one);
      if (said && !g.getShaderParameter(one, g.COMPILE_STATUS)) throw new Error(said);
      g.attachShader(q, one);
    }
    g.linkProgram(q);
    if (!g.getProgramParameter(q, g.LINK_STATUS)) throw new Error('this scene can’t be drawn');
    return q;
  };
  const target = (n: number) => {
    const all = Array.from({ length: n }, () => {
      const t = g.createTexture() as WebGLTexture;
      g.bindTexture(g.TEXTURE_2D, t);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA32F, w, h, 0, g.RGBA, g.FLOAT, null);
      for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER])
        g.texParameteri(g.TEXTURE_2D, k, g.NEAREST);
      for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T])
        g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE);
      return t;
    });
    const f = g.createFramebuffer() as WebGLFramebuffer;
    g.bindFramebuffer(g.FRAMEBUFFER, f);
    all.forEach((t, i) => {
      g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0 + i, g.TEXTURE_2D, t, 0);
    });
    g.drawBuffers(all.map((_, i) => g.COLOR_ATTACHMENT0 + i));
    return { f, all };
  };
  const main = program(source);
  // What was gathered, as a mean; then the last grains are smoothed away, but not over an edge.
  const mean = program(
    `${HEAD}uniform sampler2D A,B,C; uniform float N; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
    void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec4 a=texelFetch(A,p,0),b=texelFetch(B,p,0),c=texelFetch(C,p,0); float k=max(a.a,1e-4);
    float floor_=max(N-a.a,1e-4); o0=vec4(a.rgb/k,a.a/N); o1=vec4(b.rgb/k,b.a/floor_); o2=c/k; }`,
  );
  const calm = program(
    `${HEAD}uniform sampler2D A,B,C; uniform int S; uniform float K; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
    void main(){ ivec2 p=ivec2(gl_FragCoord.xy),z=textureSize(A,0)-1; vec4 a=texelFetch(A,p,0),b=texelFetch(B,p,0),n=texelFetch(C,p,0); float w[3]=float[3](.375,.25,.0625);
    vec3 c=vec3(0); float cw=0.,d=0.,dw=0.;
    for(int y=-2;y<3;y++) for(int x=-2;x<3;x++){ ivec2 q=clamp(p+ivec2(x,y)*S,ivec2(0),z); vec4 a2=texelFetch(A,q,0),b2=texelFetch(B,q,0),n2=texelFetch(C,q,0); float k=w[abs(x)]*w[abs(y)];
      vec3 e=log(a2.rgb+.02)-log(a.rgb+.02); vec3 f=n2.xyz-n.xyz; float m=n2.w-n.w; float u=k*a2.a*exp(-dot(e,e)/(K*K)-dot(f,f)*26.-m*m*30.)+1e-7; c+=a2.rgb*u; cw+=u;
      float v=k*(1.-a2.a)*exp(-pow((b2.a-b.a)/.24,2.))+1e-7; d+=b2.a*v; dw+=v; }
    o0=vec4(K>0.?c/cw:a.rgb,a.a); o1=vec4(b.rgb,d/dw); }`,
  );
  const last = program(
    `${HEAD}uniform sampler2D A,B; uniform float E; uniform vec3 FLOOR; uniform int M; uniform bool LOOK; out vec4 o;
    void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec4 a=texelFetch(A,p,0),b=texelFetch(B,p,0); if(M==1){ o=vec4(b.rgb,1); return; }
    vec3 c=a.rgb*E; c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); c=pow(clamp(c,0.,1.),vec3(1./2.2)); float s=(1.-pow(1.-clamp(b.a,0.,1.),1./2.2))*(1.-a.a); 
    float all=a.a+s; o=all<.004?vec4(0):vec4(c*a.a/all,all); if(LOOK) o=vec4(mix(FLOOR,o.rgb,o.a),1); }`,
  );
  const gathered = target(3);
  const first = target(3);
  const swap = [target(2), target(2)] as const;
  const bind = (q: WebGLProgram, names: string, textures: (WebGLTexture | undefined)[]) => {
    g.useProgram(q);
    [...names].forEach((n, i) => {
      g.activeTexture(g.TEXTURE0 + i);
      g.bindTexture(g.TEXTURE_2D, textures[i] ?? null);
      g.uniform1i(g.getUniformLocation(q, n), i);
    });
  };
  const rad = Math.PI / 180;
  const e = (p.up ?? 90) * rad;
  // To the right, up and toward us, as the picture sees them.
  const cam = [1, 0, 0, 0, Math.cos(e), -Math.sin(e), 0, Math.sin(e), Math.cos(e)];
  const cut: { data: ImageData; mask: ImageData | null; x: number; y: number }[] = [];
  g.viewport(0, 0, w, h);
  const one = new Float32Array(4);
  const TILE = 256;
  for (let v = 0; v < p.views; v++) {
    g.useProgram(main);
    const U = (n: string) => g.getUniformLocation(main, n);
    g.uniform2f(U('R'), w, h);
    g.uniform4f(U('BOX'), bx, by, w / p.dots, h / p.dots);
    g.uniformMatrix3fv(U('CAM'), false, cam);
    const n = p.views < p.of ? Math.round((v * p.of) / p.views) : v;
    g.uniform1f(U('TURN'), (n / p.of) * Math.PI * 2);
    const [q0 = 0, q1 = 0, q2 = 0, q3 = 0] = p.which ?? [];
    g.uniform4i(U('WHICH'), q0, q1, q2, q3 || n);
    g.bindFramebuffer(g.FRAMEBUFFER, gathered.f);
    g.clearColor(0, 0, 0, 0);
    g.clear(g.COLOR_BUFFER_BIT);
    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE);
    g.enable(g.SCISSOR_TEST);
    for (let r = 0; r < p.rays; r++) {
      g.uniform1i(U('F'), r + 1);
      for (let y = 0; y < h; y += TILE)
        for (let x = 0; x < w; x += TILE) {
          g.scissor(x, y, TILE, TILE);
          g.drawArrays(g.TRIANGLES, 0, 3);
        }
      // Waits for the card, or Windows would think that it hangs.
      g.readPixels(0, 0, 1, 1, g.RGBA, g.FLOAT, one);
      if (r % 16 === 15) await new Promise((done) => setTimeout(done, 0));
    }
    g.disable(g.SCISSOR_TEST);
    g.disable(g.BLEND);
    bind(mean, 'ABC', gathered.all);
    g.uniform1f(g.getUniformLocation(mean, 'N'), p.rays);
    g.bindFramebuffer(g.FRAMEBUFFER, first.f);
    g.drawArrays(g.TRIANGLES, 0, 3);
    let from = first.all;
    [1, 2, 4, 8].forEach((step, i) => {
      const to = swap[i % 2] as (typeof swap)[number];
      bind(calm, 'ABC', [from[0], from[1], first.all[2]]);
      g.uniform1i(g.getUniformLocation(calm, 'S'), step);
      g.uniform1f(g.getUniformLocation(calm, 'K'), p.calm / (1 + i * 0.6));
      g.bindFramebuffer(g.FRAMEBUFFER, to.f);
      g.drawArrays(g.TRIANGLES, 0, 3);
      from = to.all;
    });
    const shown = (mask: number) => {
      bind(last, 'AB', from);
      g.uniform1f(g.getUniformLocation(last, 'E'), p.bright);
      g.uniform1i(g.getUniformLocation(last, 'M'), mask);
      g.uniform1i(g.getUniformLocation(last, 'LOOK'), p.png ? 1 : 0);
      g.uniform3fv(g.getUniformLocation(last, 'FLOOR'), p.floor);
      g.bindFramebuffer(g.FRAMEBUFFER, null);
      g.drawArrays(g.TRIANGLES, 0, 3);
      const all = new Uint8Array(w * h * 4);
      g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, all);
      return all;
    };
    const dots = shown(0);
    const masks = p.mask ? shown(1) : null;
    // Only what there is something on.
    let [x0, y0, x1, y1] = [w, h, -1, -1];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if ((dots[((h - 1 - y) * w + x) * 4 + 3] as number) < 3) continue;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    if (x1 < 0) [x0, y0, x1, y1] = [0, 0, 0, 0];
    const of = (all: Uint8Array) => {
      const image = new ImageData(x1 - x0 + 1, y1 - y0 + 1);
      for (let y = 0; y < image.height; y++) {
        const at = ((h - 1 - y - y0) * w + x0) * 4;
        image.data.set(all.subarray(at, at + image.width * 4), y * image.width * 4);
      }
      return image;
    };
    cut.push({
      data: of(dots),
      mask: masks && of(masks),
      x: bx + x0 / p.dots,
      y: by + y0 / p.dots,
    });
  }
  // Side by side in rows, two empty dots between them.
  const area = cut.reduce((sum, c) => sum + (c.data.width + 2) * (c.data.height + 2), 0);
  const most = Math.max(...cut.map((c) => c.data.width), Math.min(8000, Math.sqrt(area) * 1.15));
  const views: Sheet['views'] = [];
  let [x, y, row, wide] = [0, 0, 0, 0];
  for (const c of cut) {
    const { width, height } = c.data;
    if (x && x + width > most) [x, y, row] = [0, y + row + 2, 0];
    const round = (n: number) => Math.round(n * 100) / 100;
    views.push([x, y, width, height, round(c.x), round(c.y)]);
    x += width + 2;
    row = Math.max(row, height);
    wide = Math.max(wide, x - 2);
  }
  const lay = async (all: (ImageData | null)[], type: string, quality: number) => {
    const c = document.createElement('canvas');
    c.width = wide;
    c.height = y + row;
    const t = c.getContext('2d') as CanvasRenderingContext2D;
    all.forEach((one, i) => {
      const at = views[i] as Sheet['views'][number];
      if (one) t.putImageData(one, at[0], at[1]);
    });
    return c.toDataURL(type, quality);
  };
  const type = p.png ? 'image/png' : 'image/webp';
  return {
    picture: await lay(
      cut.map((c) => c.data),
      type,
      p.quality,
    ),
    ...(p.mask && !p.png
      ? {
          mask: await lay(
            cut.map((c) => c.mask),
            type,
            0.8,
          ),
        }
      : {}),
    views,
  };
}
