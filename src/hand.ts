/* Живая левая рука для показа ходов. Отдельный файл сборки: abacus.ts вставляет его, когда странице нечем заняться.
   Сетка, скелет и кожа — MakeHuman (CC0), отрисовка своя, на WebGL2. Никакой работы, пока рука не видна. */
import data from './assets/hand.json';
import bin from './assets/hand.bin';
import skinUrl from './assets/skin.webp';
import { ease } from './ease.ts';

/** Холст относительно соробана и вид руки */
export interface Stage { host: HTMLElement; left: number; top: number; width: number; height: number; /** пикселей в единице модели, обычная рука — 200 */ scale: number; dark: boolean }

export interface HandView {
  /** true — можно показывать, false — на этом устройстве не получится */
  readonly ready: Promise<boolean>;
  /** видна или ещё гаснет */
  readonly visible: boolean;
  /** режим без движения: рука сразу в нужном месте и позе */
  calm: boolean;
  /** переехать к соробану. Все точки ниже — в пикселях от его левого верхнего угла */
  stage(s: Stage): void;
  /** встать в точку в готовой позе: thumb — работает большой палец, flex — насколько согнут рабочий, 0…1 */
  place(x: number, y: number, thumb: boolean, flex: number): void;
  /** вести кончик пальца к точке; arc — насколько путь выгнут, пикселей */
  go(x: number, y: number, ms: number, arc: number, flex: number): void;
  /** сменить рабочий палец */
  use(thumb: boolean): void;
  /** высота над соробаном: 0 — касается, 1 — поднята */
  lift(to: number): void;
  show(): void;
  /** погаснуть; ms — сколько ещё двигаться, пока гаснет */
  hide(ms?: number): void;
}

declare global { interface Window { /** ставит hand.js */ SorobanHand?: () => HandView } }

type V3 = [number, number, number];
/** матрица 3×3 по строкам */
type M3 = [number, number, number, number, number, number, number, number, number];
interface Bone { n: string; /** начало и конец в покое */ h: V3; t: V3; /** ось сгиба */ ax: V3; /** родитель */ p: number }
const MODEL = data as unknown as { nv: number; nf: number; ext: number; bones: Bone[]; /** вперёд по пальцам, из ладони, вдоль предплечья */ fw: V3; palm: V3; arm: V3 };
const BONES = MODEL.bones, boneAt = (name: string): number => BONES.findIndex((b) => b.n === name);

/* ---------- Работа по частям ---------- */
/** уступить странице: она успеет нарисовать кадр и ответить на касание */
const rest = (): Promise<void> => new Promise((ok) => setTimeout(ok, 0));
/** выполнить долгий расчёт кусками по 4 мс */
const bySlices = async <T>(job: Generator<void, T>): Promise<T> => {
  for (;;) { await rest(); const end = performance.now() + 4; do { const r = job.next(); if (r.done) return r.value; } while (performance.now() < end); }
};

/* ---------- Сетка: сглаживание Катмулла — Кларка, дважды ---------- */
/** v — вершины: положение и веса всех костей подряд; f — четырёхугольники; uv — точка кожи у каждого угла */
interface Quads { v: Float32Array; f: Uint32Array; uv: Float32Array }
/** готово для видеокарты */
interface Mesh { vertices: ArrayBuffer; index: Uint16Array }
const SIZE = 3 + BONES.length;
/** как лежит вершина в vertices: смещение, сколько чисел, тип; целые приводятся к 0…1 */
const LAYOUT = { bytes: 36, p: 0, n: 12, uv: 20, bi: 24, bw: 28 };

function* unpack(): Generator<void, Quads> {
  const { nv, nf, ext } = MODEL, text = atob(bin), bytes = new Uint8Array(text.length), raw = bytes.buffer;
  for (let i = 0; i < text.length; i++) { bytes[i] = text.charCodeAt(i); if (!(i & 4095)) yield; }
  const p = new Int16Array(raw, 0, nv * 3), bi = new Uint8Array(raw, nv * 6, nv * 4), bw = new Uint8Array(raw, nv * 10, nv * 4);
  const f = new Uint16Array(raw, nv * 14, nf * 4), t = new Uint16Array(raw, nv * 14 + nf * 8, nf * 8), v = new Float32Array(nv * SIZE), uv = new Float32Array(nf * 8);
  for (let i = 0; i < nv; i++) {
    for (let k = 0; k < 3; k++) v[i * SIZE + k] = p[i * 3 + k] / 32767 * ext;
    for (let k = 0; k < 4; k++) v[i * SIZE + 3 + bi[i * 4 + k]] += bw[i * 4 + k] / 255;
    if (!(i & 255)) yield;
  }
  for (let i = 0; i < uv.length; i++) { uv[i] = t[i] / 65535; if (!(i & 4095)) yield; }
  return { v, f: new Uint32Array(f), uv };
}

function* subdivide({ v, f, uv }: Quads): Generator<void, Quads> {
  const n = v.length / SIZE, nf = f.length / 4, edges = new Map<number, number>(), ends: number[] = [], faceA: number[] = [], faceB: number[] = [], faceEdge = new Uint32Array(nf * 4);
  for (let i = 0; i < nf * 4; i++) {
    const a = f[i], b = f[(i & ~3) + (i + 1) % 4], key = a < b ? a * n + b : b * n + a; let e = edges.get(key);
    if (e === undefined) { e = faceA.length; edges.set(key, e); ends.push(a, b); faceA.push(i >> 2); faceB.push(-1); } else faceB[e] = i >> 2;
    faceEdge[i] = e; if (!(i & 255)) yield;
  }
  /* новые вершины: старые сдвинутые, потом середины рёбер, потом центры граней */
  const ne = faceA.length, out = new Float32Array((n + ne + nf) * SIZE), E = n * SIZE, F = (n + ne) * SIZE;
  const faces = new Float32Array(n * SIZE), mids = new Float32Array(n * SIZE), rim = new Float32Array(n * SIZE), nFaces = new Uint8Array(n), nEdges = new Uint8Array(n), nRim = new Uint8Array(n);
  for (let i = 0; i < nf; i++) {
    const a = f[i * 4] * SIZE, b = f[i * 4 + 1] * SIZE, c = f[i * 4 + 2] * SIZE, d = f[i * 4 + 3] * SIZE;
    for (let s = 0; s < SIZE; s++) { const x = (v[a + s] + v[b + s] + v[c + s] + v[d + s]) / 4; out[F + i * SIZE + s] = x; faces[a + s] += x; faces[b + s] += x; faces[c + s] += x; faces[d + s] += x; }
    for (let k = 0; k < 4; k++) nFaces[f[i * 4 + k]]++;
    if (!(i & 127)) yield;
  }
  for (let e = 0; e < ne; e++) {
    const a = ends[e * 2], b = ends[e * 2 + 1], inner = faceB[e] >= 0, A = a * SIZE, B = b * SIZE, p = F + faceA[e] * SIZE, q = F + faceB[e] * SIZE;
    for (let s = 0; s < SIZE; s++) {
      const mid = (v[A + s] + v[B + s]) / 2; out[E + e * SIZE + s] = inner ? (mid * 2 + out[p + s] + out[q + s]) / 4 : mid; mids[A + s] += mid; mids[B + s] += mid;
      if (!inner) { rim[A + s] += mid; rim[B + s] += mid; }
    }
    nEdges[a]++; nEdges[b]++; if (!inner) { nRim[a]++; nRim[b]++; }
    if (!(e & 127)) yield;
  }
  for (let i = 0; i < n; i++) {
    const m = nEdges[i], r = nRim[i];
    for (let j = i * SIZE; j < (i + 1) * SIZE; j++) out[j] = !m || (r && r !== 2) ? v[j] : r ? (rim[j] / 2 + v[j]) / 2 : (faces[j] / nFaces[i] + 2 * mids[j] / m + (m - 3) * v[j]) / m;
    if (!(i & 127)) yield;
  }
  const g = new Uint32Array(nf * 16), w = new Float32Array(nf * 32);
  for (let i = 0; i < nf; i++) {
    for (let k = 0; k < 4; k++) {
      const next = (k + 1) % 4, prev = (k + 3) % 4; g.set([f[i * 4 + k], n + faceEdge[i * 4 + k], n + ne + i, n + faceEdge[i * 4 + prev]], i * 16 + k * 4);
      for (let c = 0; c < 2; c++) {
        const t = (q: number): number => uv[i * 8 + q * 2 + c], o = i * 32 + k * 8 + c;
        w[o] = t(k); w[o + 2] = (t(k) + t(next)) / 2; w[o + 4] = (t(0) + t(1) + t(2) + t(3)) / 4; w[o + 6] = (t(k) + t(prev)) / 2;
      }
    }
    if (!(i & 63)) yield;
  }
  return { v: out, f: g, uv: w };
}

function* buildMesh(): Generator<void, Mesh> {
  const { v, f, uv } = yield* subdivide(yield* subdivide(yield* unpack())), n = v.length / SIZE, normal = new Float32Array(n * 3);
  for (let i = 0; i < f.length; i += 4) {
    const a = f[i] * SIZE, b = f[i + 1] * SIZE, c = f[i + 2] * SIZE, d = f[i + 3] * SIZE;
    const x1 = v[c] - v[a], y1 = v[c + 1] - v[a + 1], z1 = v[c + 2] - v[a + 2], x2 = v[d] - v[b], y2 = v[d + 1] - v[b + 1], z2 = v[d + 2] - v[b + 2];
    for (let k = 0; k < 4; k++) { const j = f[i + k] * 3; normal[j] += y1 * z2 - z1 * y2; normal[j + 1] += z1 * x2 - x1 * z2; normal[j + 2] += x1 * y2 - y1 * x2; }
    if (!(i & 1023)) yield;
  }
  /* на швах кожи у одной вершины несколько точек картинки: такую вершину повторяем */
  const index = new Uint16Array(f.length / 4 * 6), corners: number[] = [], last = new Int32Array(n).fill(-1), before: number[] = [], id = [0, 0, 0, 0];
  for (let i = 0; i < f.length; i += 4) {
    for (let k = 0; k < 4; k++) {
      const c = i + k, x = (uv[c * 2] * 2047) | 0, y = (uv[c * 2 + 1] * 2047) | 0; let j = last[f[c]];
      while (j >= 0 && (((uv[corners[j] * 2] * 2047) | 0) !== x || ((uv[corners[j] * 2 + 1] * 2047) | 0) !== y)) j = before[j];
      if (j < 0) { j = corners.length; corners.push(c); before.push(last[f[c]]); last[f[c]] = j; }
      id[k] = j;
    }
    index.set([id[0], id[1], id[2], id[0], id[2], id[3]], i / 4 * 6); if (!(i & 1023)) yield;
  }
  const m = corners.length, step = LAYOUT.bytes, vertices = new ArrayBuffer(m * step), F = new Float32Array(vertices), S = new Int16Array(vertices), U = new Uint16Array(vertices), B = new Uint8Array(vertices);
  for (let i = 0; i < m; i++) {
    const c = corners[i], q = f[c], p = q * SIZE, l = Math.hypot(normal[q * 3], normal[q * 3 + 1], normal[q * 3 + 2]) || 1, at = i * step;
    for (let k = 0; k < 3; k++) { F[at / 4 + k] = v[p + k]; S[(at + LAYOUT.n) / 2 + k] = normal[q * 3 + k] / l * 32767; }
    for (let k = 0; k < 2; k++) U[(at + LAYOUT.uv) / 2 + k] = uv[c * 2 + k] * 65535;
    /* четыре самые сильные кости */
    const top = [0, 0, 0, 0], w = [0, 0, 0, 0];
    for (let b = 0; b < BONES.length; b++) { let x = v[p + 3 + b], y = b; if (x > 0.004) for (let k = 0; k < 4; k++) if (x > w[k]) { [w[k], x] = [x, w[k]]; [top[k], y] = [y, top[k]]; } }
    const sum = w[0] + w[1] + w[2] + w[3]; for (let k = 0; k < 4; k++) { B[at + LAYOUT.bi + k] = top[k]; U[(at + LAYOUT.bw) / 2 + k] = w[k] / sum * 65535; }
    if (!(i & 127)) yield;
  }
  return { vertices, index };
}

/* ---------- Видеокарта ---------- */
const VERTEX = `in vec3 p;in vec3 n;in vec2 uv;in vec4 bi;in vec4 bw;
uniform vec4 B[${BONES.length * 3}];uniform mat3 V;uniform vec3 O;uniform vec2 S;uniform float K;uniform vec3 arm;
mat3x4 bone(){ivec4 i=ivec4(bi+.5)*3;return bw.x*mat3x4(B[i.x],B[i.x+1],B[i.x+2])+bw.y*mat3x4(B[i.y],B[i.y+1],B[i.y+2])+bw.z*mat3x4(B[i.z],B[i.z+1],B[i.z+2])+bw.w*mat3x4(B[i.w],B[i.w+1],B[i.w+2]);}`;
const HAND_V = VERTEX + `out vec2 T;out vec3 N;out vec3 W;out float F;
void main(){mat3x4 m=bone();F=smoothstep(-2.2,-.75,dot(p,arm));vec3 q=V*(vec4(p,1.)*m)*K+O;N=V*(vec4(n,0.)*m);T=uv;W=q;gl_Position=vec4(q.xy/S*2.-1.,-q.z/900.,1.);}`;
const HAND_F = `in vec2 T;in vec3 N;in vec3 W;in float F;uniform sampler2D A;uniform vec3 L;uniform float tone;uniform float sat;uniform float K;out vec4 o;
float lum(vec2 t){return dot(texture(A,t).rgb,vec3(.35,.5,.15));}
void main(){vec3 n=normalize(N);vec3 a=pow(texture(A,T).rgb,vec3(2.2));
/* рельеф кожи из яркости картинки */
vec3 dx=dFdx(W),dy=dFdy(W);vec2 tx=dFdx(T),ty=dFdy(T);float e=1.6;float h=lum(T),hx=(lum(T+tx*e)-lum(T-tx*e))/(2.*e),hy=(lum(T+ty*e)-lum(T-ty*e))/(2.*e);
vec3 r1=cross(dy,n),r2=cross(n,dx);float det=dot(dx,r1);vec3 b=normalize(abs(det)*n-K*.055*sign(det)*(hx*r1+hy*r2));
vec3 v=vec3(0.,0.,1.);float nl=dot(b,L),nv=max(dot(b,v),0.);
/* мягкий свет: красный проходит под кожей дальше */
vec3 w=vec3(.55,.26,.18);vec3 dif=pow(max((nl+w)/(1.+w),0.),vec3(1.25));
float ao=mix(.42,1.,smoothstep(-.12,.5,W.z/K));
vec3 sky=mix(vec3(.30,.25,.25),vec3(.62,.64,.68),b.y*.5+.5);
vec3 c=a*(dif*vec3(1.16,1.08,1.)*.98*mix(.7,1.,ao)+sky*.52*ao);
/* свет, просвечивающий по краям пальцев */
float rim=pow(1.-nv,2.6);c+=a*vec3(.36,.11,.07)*rim*(.35+.65*max(dot(n,normalize(L*vec3(1.,1.,-.2))),0.));
vec3 hv=normalize(L+v);float nh=max(dot(b,hv),0.);float sp=pow(nh,26.)*.10+pow(nh,90.)*.07;sp*=ao*(.55+.9*smoothstep(.55,.8,h));c+=sp;
c*=tone;c=max(mix(vec3(dot(c,vec3(.3,.59,.11))),c,sat),0.);c=pow(c/(1.+c*.16),vec3(1./2.2));
/* к предплечью и к нижнему краю холста рука растворяется */
o=vec4(c,1.)*mix(.88,1.,smoothstep(.25,.9,1.-nv))*F*smoothstep(0.,90.,W.y);}`;
const SHADOW_V = VERTEX + `uniform vec2 H;out float F;
void main(){F=smoothstep(-2.,-.5,dot(p,arm));vec3 q=V*(vec4(p,1.)*bone())*K+O;float z=max(q.z,0.);q.xy+=H*z/(1.+z/(K*.75));gl_Position=vec4(q.xy/S*2.-1.,0.,1.);}`;
const SHADOW_F = 'in float F;out vec4 o;void main(){o=vec4(F);}';
/** один треугольник на весь холст */
const FULL_V = 'out vec2 T;void main(){T=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(T*2.-1.,0.,1.);}';
const BLUR_F = `in vec2 T;uniform sampler2D A;uniform vec2 d;out vec4 o;
void main(){float s=texture(A,T).r*.1964;s+=(texture(A,T+d*1.41).r+texture(A,T-d*1.41).r)*.2969;s+=(texture(A,T+d*3.29).r+texture(A,T-d*3.29).r)*.0945;s+=(texture(A,T+d*5.2).r+texture(A,T-d*5.2).r)*.0104;o=vec4(s);}`;
const LAY_F = 'in vec2 T;uniform sampler2D A;out vec4 o;void main(){o=vec4(0.,0.,0.,texture(A,T).r*.36*smoothstep(0.,.3,T.y));}';
/** откуда светит */
const LIGHT = ([-0.38, 0.55, 0.74] as V3).map((x) => x / Math.hypot(0.38, 0.55, 0.74));

interface Program { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }
interface Frame { bones: Float32Array; view: M3; origin: V3; scale: number; lift: number; dark: boolean }

class Painter {
  private gl: WebGL2RenderingContext;
  private hand: Program; private shadow: Program; private blur: Program; private lay: Program;
  private mesh: WebGLVertexArrayObject; private blank: WebGLVertexArrayObject; private count: number;
  private skin: WebGLTexture;
  /** два маленьких холста для размытия тени */
  private soft: { t: WebGLTexture; f: WebGLFramebuffer }[];
  private w = 0; private h = 0; private sw = 0; private sh = 0;

  private constructor(gl: WebGL2RenderingContext, programs: Program[], mesh: Mesh, skin: ImageBitmap) {
    this.gl = gl; [this.hand, this.shadow, this.blur, this.lay] = programs as [Program, Program, Program, Program];
    this.mesh = gl.createVertexArray(); this.blank = gl.createVertexArray(); this.count = mesh.index.length;
    gl.bindVertexArray(this.mesh);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
    const put = (i: number, size: number, type: number, norm: boolean, at: number) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, type, norm, LAYOUT.bytes, at); };
    put(0, 3, gl.FLOAT, false, LAYOUT.p); put(1, 3, gl.SHORT, true, LAYOUT.n); put(2, 2, gl.UNSIGNED_SHORT, true, LAYOUT.uv); put(3, 4, gl.UNSIGNED_BYTE, false, LAYOUT.bi); put(4, 4, gl.UNSIGNED_SHORT, true, LAYOUT.bw);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.index, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    this.skin = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.skin); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, skin); gl.generateMipmap(gl.TEXTURE_2D);
    this.smooth(gl.LINEAR_MIPMAP_LINEAR);
    this.soft = [0, 1].map(() => ({ t: gl.createTexture(), f: gl.createFramebuffer() }));
  }

  /** собрать программы и отдать данные видеокарте, не дожидаясь её на главном потоке; null — не вышло */
  static async create(gl: WebGL2RenderingContext, mesh: Mesh): Promise<Painter | null> {
    const wait = gl.getExtension('KHR_parallel_shader_compile'), made: WebGLProgram[] = [];
    for (const [v, f] of [[HAND_V, HAND_F], [SHADOW_V, SHADOW_F], [FULL_V, BLUR_F], [FULL_V, LAY_F]]) {
      const p = gl.createProgram();
      for (const [type, text] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const) { const s = gl.createShader(type); if (!s) return null; gl.shaderSource(s, '#version 300 es\nprecision highp float;\n' + text); gl.compileShader(s); gl.attachShader(p, s); }
      ['p', 'n', 'uv', 'bi', 'bw'].forEach((a, i) => gl.bindAttribLocation(p, i, a)); gl.linkProgram(p); made.push(p); await rest();
    }
    const img = new Image(); img.src = skinUrl; await img.decode(); const skin = await createImageBitmap(img);
    const programs: Program[] = [];
    for (const p of made) {
      for (let i = 0; wait && i < 100 && !gl.isContextLost() && !gl.getProgramParameter(p, wait.COMPLETION_STATUS_KHR); i++) await new Promise((ok) => setTimeout(ok, 10));
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.error('Рука не собралась', gl.getProgramInfoLog(p)); return null; }
      const u: Program['u'] = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const name = gl.getActiveUniform(p, i)?.name ?? ''; u[name.replace('[0]', '')] = gl.getUniformLocation(p, name); }
      programs.push({ p, u });
    }
    await rest(); return gl.isContextLost() ? null : new Painter(gl, programs, mesh, skin);
  }

  private smooth(min: number): void {
    const g = this.gl; for (const [k, v] of [[g.TEXTURE_MIN_FILTER, min], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v);
  }

  size(w: number, h: number): void {
    const g = this.gl, c = g.canvas, dpr = Math.min(devicePixelRatio || 1, 2.5), W = Math.round(w * dpr), H = Math.round(h * dpr);
    this.w = w; this.h = h; if (c.width === W && c.height === H && this.sw) return;
    c.width = W; c.height = H; this.sw = Math.ceil(w / 3); this.sh = Math.ceil(h / 3);
    for (const { t, f } of this.soft) {
      g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, this.sw, this.sh, 0, g.RGBA, g.UNSIGNED_BYTE, null); this.smooth(g.LINEAR);
      g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0);
    }
  }

  draw(f: Frame): void {
    const g = this.gl, use = ({ p, u }: Program): void => {
      g.useProgram(p); g.uniform4fv(u.B, f.bones); g.uniformMatrix3fv(u.V, true, f.view); g.uniform3fv(u.O, f.origin); g.uniform2f(u.S, this.w, this.h); g.uniform1f(u.K, f.scale); g.uniform3fv(u.arm, MODEL.arm);
    };
    /* тень: силуэт в треть размера, размытый по горизонтали и по вертикали */
    g.disable(g.BLEND); g.disable(g.DEPTH_TEST); g.clearColor(0, 0, 0, 0); g.viewport(0, 0, this.sw, this.sh);
    g.bindFramebuffer(g.FRAMEBUFFER, this.soft[0].f); g.clear(g.COLOR_BUFFER_BIT);
    use(this.shadow); g.uniform2f(this.shadow.u.H, 0.34, -0.46); g.bindVertexArray(this.mesh); g.drawElements(g.TRIANGLES, this.count, g.UNSIGNED_SHORT, 0); g.bindVertexArray(this.blank);
    g.useProgram(this.blur.p); const s = 1.5 + f.lift * 0.8;
    for (const [from, to, x, y] of [[0, 1, s / this.sw, 0], [1, 0, 0, s / this.sh]]) { g.bindFramebuffer(g.FRAMEBUFFER, this.soft[to].f); g.bindTexture(g.TEXTURE_2D, this.soft[from].t); g.uniform2f(this.blur.u.d, x, y); g.drawArrays(g.TRIANGLES, 0, 3); }
    g.bindFramebuffer(g.FRAMEBUFFER, null); g.viewport(0, 0, g.canvas.width, g.canvas.height); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    g.useProgram(this.lay.p); g.bindTexture(g.TEXTURE_2D, this.soft[0].t); g.drawArrays(g.TRIANGLES, 0, 3);
    g.enable(g.DEPTH_TEST); g.bindVertexArray(this.mesh); use(this.hand); const u = this.hand.u;
    /* на чёрном фоне рука светлее и бледнее, иначе её не видно */
    g.uniform3fv(u.L, LIGHT); g.uniform1f(u.tone, f.dark ? 1.75 : 0.9); g.uniform1f(u.sat, f.dark ? 0.95 : 1.2);
    g.bindTexture(g.TEXTURE_2D, this.skin); g.drawElements(g.TRIANGLES, this.count, g.UNSIGNED_SHORT, 0); g.bindVertexArray(null);
  }
}

/* ---------- Скелет и движение ---------- */
const clamp = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));
const turn = ([x, y, z]: V3, deg: number): M3 => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), t = 1 - c; return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c]; };
const mul = (a: M3, b: M3): M3 => { const r = Array(9) as M3; for (let i = 0; i < 9; i++) { const y = i - i % 3, x = i % 3; r[i] = a[y] * b[x] + a[y + 1] * b[3 + x] + a[y + 2] * b[6 + x]; } return r; };

/* Пружины: сначала углы сгиба всех костей, потом остальное. Боковые повороты идут вокруг оси, выходящей из ладони */
const WRIST_SIDE = BONES.length, THUMB_SIDE = WRIST_SIDE + 1, LIFT = WRIST_SIDE + 2, MIX = WRIST_SIDE + 3, THETA = WRIST_SIDE + 4, ROLL = WRIST_SIDE + 5, PITCH = WRIST_SIDE + 6;
const WRIST = boneAt('wrist.L'), INDEX_TIP = boneAt('finger2-3.L'), THUMB_TIP = boneAt('finger1-3.L');
/** Углы суставов. point — работает указательный, press — большой. joint 0 — отведение большого вбок */
interface Joint { slot: number; finger: number; joint: number; point: number; press: number }
const JOINTS: Joint[] = ([[1, [4, 8, 12], [-8, -2, 3]], [2, [0, 9, 4], [12, 20, 9]], [3, [28, 40, 20], [32, 44, 22]], [4, [34, 48, 24], [37, 50, 25]], [5, [35, 46, 24], [38, 48, 25]]] as [number, V3, V3][])
  .flatMap(([finger, point, press]) => [1, 2, 3].map((joint) => ({ slot: boneAt(`finger${finger}-${joint}.L`), finger, joint, point: point[joint - 1], press: press[joint - 1] })));
JOINTS.push({ slot: THUMB_SIDE, finger: 1, joint: 0, point: -4, press: -5 });
/** на сколько градусов сгибается рабочий палец, когда ведёт косточку */
const PULL = [0, 8, 10, 5], PUSH = [-13, 0, -3, -4], PULL_SIDE = 9;
/** соседние пальцы (средний, безымянный, мизинец) повторяют за указательным слабее и медленнее */
const FOLLOW = [0, 0, 0, 0.34, 0.24, 0.17], SPEED = [0, 0, 0, 12, 10, 8.5], ALIVE = [0, 0.5, 0.45, 0.9, 1.1, 1.3], SPREAD = [2, 5, 8];
/** разворот кисти к зрителю и поправка, когда работает большой */
const AIM = { theta: 55, roll: 6, pitch: 13, thumbRoll: 9, thumbPitch: -5 };
/** у каких костей есть боковой поворот: 0 кисть, 1 большой, 2…5 остальные пальцы */
const SIDE = BONES.map(({ n }) => n === 'wrist.L' ? 0 : /^finger(\d)-1/.test(n) ? Number(n[6]) : -1);
/** пальцы вверх, тыльной стороной к нам */
const FACE: M3 = (() => { const y = MODEL.fw, z = MODEL.palm.map((v) => -v) as V3; return [y[1] * z[2] - y[2] * z[1], y[2] * z[0] - y[0] * z[2], y[0] * z[1] - y[1] * z[0], ...y, ...z]; })();

class Hand implements HandView {
  readonly ready: Promise<boolean>;
  calm = false;
  private canvas!: HTMLCanvasElement;
  private painter: Painter | null = null;
  private mesh: Mesh | null = null;
  private st: Stage | null = null;
  private a = new Float64Array(PITCH + 1);
  private v = new Float64Array(PITCH + 1);
  private bones = new Float32Array(BONES.length * 12);
  /** кончик рабочего пальца, его скорость и путь */
  private tip = { x: 0, y: 0 };
  private vel = { x: 0, y: 0 };
  private path: { x0: number; y0: number; x1: number; y1: number; t0: number; ms: number; arc: number; f0: number; f1: number } | null = null;
  private flex = 0;
  private liftTo = 1;
  private thumb = false;
  /** секунды жизни: от них лёгкое дрожание пальцев */
  private t = 0;
  private shown = false;
  private until = 0;
  private last = 0;
  private raf = 0;

  constructor() {
    this.ready = (async () => {
      await rest(); const gl = this.adopt(); if (!gl) return false;
      /* в фоне ничего не рисуем, после возвращения продолжаем с текущего места */
      document.addEventListener('visibilitychange', () => { cancelAnimationFrame(this.raf); this.raf = 0; if (!document.hidden) this.wake(); });
      this.mesh = await bySlices(buildMesh()); await this.equip(gl);
      /* первый кадр впустую: видеокарта готовит всё заранее, и первый показ не дёргается */
      if (this.painter && !this.st) { this.painter.size(Math.min(innerWidth, 600), 560); this.pose(0, true); this.paint(200, 300, 400, false); }
      /* видеокарту отобрали во время сборки — не беда, возьмём её снова при показе */
      return !!this.painter || (!!this.mesh && gl.isContextLost());
    })();
  }

  /* ---- холст: iPhone может отобрать видеокарту, пока страница в фоне ---- */
  private adopt(): WebGL2RenderingContext | null {
    const c = document.createElement('canvas'), gl = c.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' }); if (!gl) return null;
    c.className = 'hand3d'; c.setAttribute('aria-hidden', 'true');
    c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (c === this.canvas) this.painter = null; });
    c.addEventListener('webglcontextrestored', () => { if (c === this.canvas) void this.equip(gl); });
    this.canvas = c; return gl;
  }
  private async equip(gl: WebGL2RenderingContext): Promise<void> {
    if (!this.mesh) return; const p = await Painter.create(gl, this.mesh).catch((e) => { console.error(e); return null; }); if (!p || gl.canvas !== this.canvas) return;
    this.painter = p; if (this.st) { p.size(this.st.width, this.st.height); if (this.visible) this.draw(); }
  }

  stage(s: Stage): void {
    /* не вернули видеокарту сами — берём новый холст */
    if (this.mesh && !this.painter && this.canvas.getContext('webgl2')?.isContextLost()) { const old = this.canvas, gl = this.adopt(); if (gl) { old.remove(); this.shown = false; void this.equip(gl); } }
    const c = this.canvas, moved = c.parentNode !== s.host; this.st = s;
    if (moved) { this.shown = false; this.until = 0; c.classList.remove('up'); s.host.append(c); }
    c.style.cssText = `left:${s.left}px;top:${s.top}px;width:${s.width}px;height:${s.height}px`;
    this.painter?.size(s.width, s.height); if (this.visible) this.draw();
  }

  get visible(): boolean { return this.shown || performance.now() < this.until; }
  show(): void { if (this.shown) return; this.shown = true; this.draw(); void this.canvas.offsetWidth; this.canvas.classList.add('up'); this.wake(); }
  hide(ms = 260): void { if (!this.shown) return; this.shown = false; this.until = performance.now() + ms; this.canvas.classList.remove('up'); }
  private wake(): void { if (this.raf || !this.canvas.isConnected) return; this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
  private tick = (now: number): void => {
    this.raf = 0; if (!this.canvas.isConnected) this.shown = false;
    if (!this.visible) { this.canvas.classList.remove('up'); this.canvas.remove(); return; }
    const dt = clamp((now - this.last) / 1000, 0.001, 0.034); this.last = now;
    this.follow(now, dt); this.pose(dt, this.calm); this.draw(); this.raf = requestAnimationFrame(this.tick);
  };

  /* ---- куда и как двигаться ---- */
  place(x: number, y: number, thumb: boolean, flex: number): void { this.tip = { x, y }; this.vel = { x: 0, y: 0 }; this.path = null; this.thumb = thumb; this.flex = flex; this.liftTo = 1; this.pose(0, true); }
  go(x: number, y: number, ms: number, arc: number, flex: number): void { this.path = { x0: this.tip.x, y0: this.tip.y, x1: x, y1: y, t0: performance.now(), ms, arc, f0: this.flex, f1: flex }; }
  use(thumb: boolean): void { this.thumb = thumb; }
  lift(to: number): void { this.liftTo = to; }

  /** кончик пальца идёт по дуге с разгоном и торможением */
  private follow(now: number, dt: number): void {
    const p = this.path, { x, y } = this.tip, k = 200 / (this.st?.scale ?? 200);
    if (p) {
      const t = this.calm ? 1 : (now - p.t0) / p.ms, s = ease(t), dx = p.x1 - p.x0, dy = p.y1 - p.y0, l = Math.hypot(dx, dy) || 1, bow = Math.sin(Math.PI * s) * p.arc;
      this.tip = { x: p.x0 + dx * s - dy / l * bow, y: p.y0 + dy * s + dx / l * bow }; this.flex = p.f0 + (p.f1 - p.f0) * s; if (t >= 1) this.path = null;
    }
    const soft = Math.min(1, dt * 14), d = Math.max(dt, 0.004);
    this.vel.x += ((this.tip.x - x) / d * k - this.vel.x) * soft; this.vel.y += ((this.tip.y - y) / d * k - this.vel.y) * soft;
  }
  /** пружина: w — скорость, z — затухание (1 — без перелёта); snap — сразу в цель */
  private spring(i: number, goal: number, w: number, z: number, dt: number, snap: boolean): number {
    if (snap) { this.v[i] = 0; return this.a[i] = goal; }
    let x = this.a[i], v = this.v[i]; const n = Math.ceil(dt / 0.004), h = dt / n;
    for (let k = 0; k < n; k++) { v += (w * w * (goal - x) - 2 * z * w * v) * h; x += v * h; }
    this.v[i] = v; return this.a[i] = x;
  }
  /** вся рука подстраивается под палец: соседние пальцы и кисть догоняют с запозданием */
  private pose(dt: number, snap: boolean): void {
    this.t += dt; const t = this.t, f = this.flex, sway = (a: number, b: number, c: number): number => this.calm ? 0 : Math.sin(t * a + c) * 0.6 + Math.sin(t * b + c * 2.3) * 0.4;
    const to = (i: number, goal: number, w: number, z: number): number => this.spring(i, goal, w, z, dt, snap);
    const lift = Math.max(0, to(LIFT, this.liftTo, this.liftTo < 0.05 ? 26 : 13, 1)), k = clamp(to(MIX, this.thumb ? 1 : 0, 13, 1), 0, 1), q = 1 - k;
    for (const { slot, finger, joint: j, point, press } of JOINTS) {
      let g = point + (press - point) * k, w: number, z: number;
      if (finger === 2) { g += q * (PULL[j] * f - lift * [0, 13, 6, 2][j]) + k * f * [0, 5, 8, 4][j]; w = q * 34 + k * 12; z = 1; }
      else if (finger === 1) { g += k * PUSH[j] * f + q * f * [0, 3, 5, 4][j] + k * lift * [3, -4, -4, -6][j]; w = 12 + k * 22; z = k > 0.5 ? 1 : 0.7; }
      else { g += q * PULL[j] * f * FOLLOW[finger] + k * f * 3 - lift * [0, 5, 4, 2][j] * (1.1 - (finger - 3) * 0.2); w = SPEED[finger]; z = 0.62; }
      to(slot, g + sway(1.1 + finger * 0.17, 2.3 + finger * 0.11, finger * 1.9 + j) * ALIVE[finger], w, z);
    }
    to(WRIST_SIDE, clamp(this.vel.x * 0.022, -7, 7) + sway(0.7, 1.9, 4) * 0.5, 8, 0.7);
    to(WRIST, clamp(-this.vel.y * 0.03, -8, 8) + lift * 5 + f * q * 4 + sway(0.9, 1.7, 1) * 0.5, 8.5, 0.68);
    to(THETA, AIM.theta + clamp(this.vel.x * 0.012, -4, 4), 9, 0.85); to(ROLL, AIM.roll + k * AIM.thumbRoll, 9, 0.85); to(PITCH, AIM.pitch + k * AIM.thumbPitch + lift * 3, 9, 0.85);

    /* положение каждой кости: поворот вокруг своего начала, поверх родителя; матрицы 3×4 по строкам */
    const M = this.bones, side = [this.a[WRIST_SIDE], this.a[THUMB_SIDE], PULL_SIDE * f * q, ...SPREAD];
    BONES.forEach((b, i) => {
      let r = turn(b.ax, this.a[i]); if (SIDE[i] >= 0) r = mul(turn(MODEL.palm, side[SIDE[i]]), r);
      const [x, y, z] = b.h, o = i * 12, p = b.p * 12, l = [0, 3, 6].map((n) => b.h[n / 3] - r[n] * x - r[n + 1] * y - r[n + 2] * z);
      for (let row = 0; row < 12; row += 4) for (let c = 0; c < 4; c++) {
        const at = (n: number): number => c < 3 ? r[n * 3 + c] : l[n];
        M[o + row + c] = b.p < 0 ? at(row / 4) : M[p + row] * at(0) + M[p + row + 1] * at(1) + M[p + row + 2] * at(2) + (c === 3 ? M[p + row + 3] : 0);
      }
    });
  }

  private draw(): void { const s = this.st; if (s) this.paint(this.tip.x - s.left, this.tip.y - s.top, s.height, s.dark, s.scale); }
  /** нарисовать так, чтобы кончик рабочего пальца попал в точку холста */
  private paint(x: number, y: number, height: number, dark: boolean, scale = 200): void {
    if (!this.painter) return; const { a, bones: M } = this, k = clamp(a[MIX], 0, 1);
    const view = mul(turn([0, 0, 1], a[THETA] - 90), mul(turn([1, 0, 0], -a[PITCH]), mul(turn([0, 1, 0], a[ROLL]), FACE)));
    const end = (i: number): V3 => { const t = BONES[i].t, q = [0, 4, 8].map((n) => { const m = i * 12 + n; return M[m] * t[0] + M[m + 1] * t[1] + M[m + 2] * t[2] + M[m + 3]; }); return [0, 3, 6].map((n) => (view[n] * q[0] + view[n + 1] * q[1] + view[n + 2] * q[2]) * scale) as V3; };
    const p = end(INDEX_TIP), q = end(THUMB_TIP), [dx, dy, dz] = p.map((v, i) => v + (q[i] - v) * k) as V3;
    this.painter.draw({ bones: M, view, origin: [x - dx, height - y - dy, -dz + a[LIFT] * scale * 0.3 + 4], scale, lift: a[LIFT], dark });
  }
}

window.SorobanHand = () => new Hand();
