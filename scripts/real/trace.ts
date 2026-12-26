/**
 * Follows the light in one scene, on the graphics card, and lays the finished views side by side. Runs in the page that
 * `make.ts` opens.
 */
import type { Picture } from './pictures.ts';
import { type Solid, type SolidAsk, solidOf } from './solid.ts';

/** What comes back: one large picture with every view on it, and where each lies. */
export interface Sheet {
  picture: string;
  mask?: string;
  /** Left, top, width and height on it in dots, its left and top in the drawing's own units, and dots for each of these. */
  views: [number, number, number, number, number, number, number?][];
  /** For one with many things on it: the first view of each, and how many it has. */
  names?: Record<string, [first: number, many: number]>;
}
export interface Ask {
  source: string;
  p: Picture & { views: number; of: number; png: boolean };
  /** A drawing of a sheet's, to be made solid. */
  solid?: SolidAsk & {
    tip: readonly [number, number];
    stands: boolean;
    floats: boolean;
    only?: number;
  };
}

/** One view, cut out: only what there is something on. */
interface Cut {
  data: ImageData;
  mask: ImageData | null;
  x: number;
  y: number;
  dots: number;
}

const canvas = document.createElement('canvas');
const g = canvas.getContext('webgl2', { premultipliedAlpha: false }) as WebGL2RenderingContext;
for (const e of ['EXT_color_buffer_float', 'EXT_float_blend', 'OES_texture_float_linear'])
  g.getExtension(e);
const HEAD = '#version 300 es\nprecision highp float; precision highp int;\n';
/** Putting one together takes the card ten seconds and more, so each is kept. */
const programs = new Map<string, WebGLProgram>();
const program = (fragment: string): WebGLProgram => {
  const had = programs.get(fragment);
  if (had) return had;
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
  programs.set(fragment, q);
  return q;
};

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

/** What a drawing's pieces were found to be, for whoever says what they are of. */
let found: string[] = [];
export const pieces = (): string[] => found;

/** For a drawing with nothing solid on it. */
const NOTHING: Solid['pieces'][number] = {
  n: 0,
  stuff: {
    name: '',
    form: 'flat',
    metal: 0,
    rough: 1,
    coat: 0,
    thin: 0,
    skin: 0,
    size: 1,
    deep: 0,
    way: 0,
    tone: 1,
    glows: 0,
  },
  color: [0, 0, 0],
  role: 0,
  was: '',
  at: [0, 0, 0, 0],
};

/** Every view of one thing. */
async function cutsOf({ source, p, solid }: Ask): Promise<Cut[]> {
  const [bx, by, bw, bh] = p.box;
  const [w, h] = [Math.ceil(bw * p.dots), Math.ceil(bh * p.dots)];
  canvas.width = w;
  canvas.height = h;
  const mine: WebGLTexture[] = [];
  const theirs: WebGLFramebuffer[] = [];
  const target = (n: number) => {
    const all = Array.from({ length: n }, () => {
      const t = g.createTexture() as WebGLTexture;
      mine.push(t);
      g.bindTexture(g.TEXTURE_2D, t);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA32F, w, h, 0, g.RGBA, g.FLOAT, null);
      for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER])
        g.texParameteri(g.TEXTURE_2D, k, g.NEAREST);
      for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T])
        g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE);
      return t;
    });
    const f = g.createFramebuffer() as WebGLFramebuffer;
    theirs.push(f);
    g.bindFramebuffer(g.FRAMEBUFFER, f);
    all.forEach((t, i) => {
      g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0 + i, g.TEXTURE_2D, t, 0);
    });
    g.drawBuffers(all.map((_, i) => g.COLOR_ATTACHMENT0 + i));
    return { f, all };
  };
  const main = program(source);
  const thing = solid && solidOf(solid);
  const grid = (data: Float32Array, wide: number, high: number, soft: boolean) => {
    const t = g.createTexture() as WebGLTexture;
    mine.push(t);
    g.bindTexture(g.TEXTURE_2D, t);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA32F, wide, high, 0, g.RGBA, g.FLOAT, data);
    for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER])
      g.texParameteri(g.TEXTURE_2D, k, soft ? g.LINEAR : g.NEAREST);
    for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T])
      g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE);
    return t;
  };
  const stands = thing && [
    grid(thing.grid, thing.w, thing.h, true),
    grid(
      Float32Array.from(
        (thing.pieces.length ? thing.pieces : [NOTHING]).flatMap(
          ({ stuff: s, color, role, at }) => [
            ...[...color, s.metal],
            ...[s.rough, s.coat, s.thin, s.skin],
            ...[s.size, s.deep, s.way, role],
            ...[s.glows, at[0] + at[2] / 2, at[1] + at[3] / 2, s.tone],
          ],
        ),
      ),
      4,
      Math.max(1, thing.pieces.length),
      false,
    ),
  ];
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
  const cut: Cut[] = [];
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
    g.uniform1f(U('TURN'), p.faces ? 0 : (n / p.of) * Math.PI * 2);
    const [q0 = 0, q1 = 0, q2 = 0, q3 = 0] = p.which ?? [];
    g.uniform4i(U('WHICH'), q0, q1, q2, q3 || n);
    if (solid && thing && stands) {
      stands.forEach((t, i) => {
        g.activeTexture(g.TEXTURE0 + i);
        g.bindTexture(g.TEXTURE_2D, t);
      });
      g.uniform1i(U('GRID'), 0);
      g.uniform1i(U('OF'), 1);
      g.uniform4f(U('AT'), thing.left, thing.top, solid.fine, thing.highest);
      g.uniform4f(U('TIP'), ...solid.tip, p.faces && v % 2 ? -1 : 1, solid.floats ? 1 : 0);
      g.uniform1i(U('STANDS'), solid.stands ? 1 : 0);
      g.uniform1i(U('ONLY'), solid.only ?? 0);
    }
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
      dots: p.dots,
    });
  }
  // The card has only so much room, and there may be a hundred more.
  for (const f of theirs) g.deleteFramebuffer(f);
  for (const t of mine) g.deleteTexture(t);
  if (thing)
    found = thing.pieces.map(
      (q) => `${q.n} ${q.was} ${q.stuff.name}${q.role ? ` role${q.role}` : ''} ${q.at.join(' ')}`,
    );
  return cut;
}

/** One picture, with each of its views. */
export async function made(ask: Ask): Promise<Sheet> {
  return packed(await cutsOf(ask), ask.p);
}

/** The things that will share one picture, one after the other: how many views each came to. */
const waiting: Cut[] = [];
export async function add(ask: Ask): Promise<number> {
  const cuts = await cutsOf(ask);
  waiting.push(...cuts);
  return cuts.length;
}
export async function together(
  p: Pick<Picture, 'quality' | 'mask' | 'dots'> & { png: boolean },
): Promise<Sheet> {
  return packed(waiting.splice(0), p);
}

/** All of them on one picture. */
async function packed(
  cut: readonly Cut[],
  p: Pick<Picture, 'quality' | 'mask' | 'dots'> & { png: boolean },
): Promise<Sheet> {
  // Side by side in rows, the highest first, two empty dots between them.
  const area = cut.reduce((sum, c) => sum + (c.data.width + 2) * (c.data.height + 2), 0);
  const most = Math.max(...cut.map((c) => c.data.width), Math.min(8000, Math.sqrt(area) * 1.15));
  const views: Sheet['views'] = [];
  let [x, y, row, wide] = [0, 0, 0, 0];
  const round = (n: number) => Math.round(n * 100) / 100;
  const order = cut.map((_, i) => i);
  if (new Set(cut.map((c) => c.dots)).size > 1 || cut.length > 24)
    order.sort((a, b) => (cut[b] as Cut).data.height - (cut[a] as Cut).data.height || a - b);
  for (const i of order) {
    const c = cut[i] as Cut;
    const { width, height } = c.data;
    if (x && x + width > most) [x, y, row] = [0, y + row + 2, 0];
    const own = c.dots === p.dots ? [] : [Math.round(c.dots * 1e4) / 1e4];
    views[i] = [x, y, width, height, round(c.x), round(c.y), ...own] as Sheet['views'][number];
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
  // Where nothing is in anybody's own color, there is nothing to say.
  const somebodys = cut.some(({ mask }) => mask?.data.some((v, i) => i % 4 < 3 && v > 8));
  const type = p.png ? 'image/png' : 'image/webp';
  return {
    picture: await lay(
      cut.map((c) => c.data),
      type,
      p.quality,
    ),
    ...(p.mask && !p.png && somebodys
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
