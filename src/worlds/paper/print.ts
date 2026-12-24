import * as THREE from 'three';
import { Geo, type Paint } from '../../engine/geo';
import { inkMaterial, type InkMaterial, type InkOptions, type WorldShader } from '../../engine/material';
import { GAP, layers } from './layers';
import { rng } from '../../engine/noise';

/** The printing press of the paper world: geometry that knows its own edges, and one shader that turns light into line work. */

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const CREAM = '#f3e8cd', DIM = '#dccfb0', INK = '#141826', RED = '#d2452a', BLUE = '#4d6f9e', OCHRE = '#d9b978';

/** Line work per face, stored in the pattern channel. */
export const ST = { hatch: 0, paper: 1, script: 2, rings: 3, stipple: 4, wood: 5, brick: 6, tiles: 7, cloth: 8, map: 9, ink: 10, pool: 11, leaves: 12, pages: 13, metal: 14, meridian: 15 } as const;

const BIG = 100;
type Pt = [number, number];
interface MeshOpts { collide?: boolean; flex?: ArrayLike<number>; colors?: ArrayLike<number>; edge?: ArrayLike<number> }

/**
 * Geo whose faces carry their own outline. aEdge is (u, v, width, height) in metres on flat faces, 0 for a side without a line,
 * or (arc length, distance to the start crease, -distance between creases, turn) on turned shapes.
 */
export class Ink extends Geo {
  private ed: number[] = [];
  /** The first vertex of every shape. What a shape is made of, its outline as well, keeps together when a drawing is pressed. */
  private shapes: number[] = []; private inside = false;
  private shape(f: () => void) { if (this.inside) f(); else { this.shapes.push(this.pos.length / 3); this.inside = true; f(); this.inside = false; } return this; }
  override mesh(pos: ArrayLike<number>, nor: ArrayLike<number>, idx: ArrayLike<number>, o: MeshOpts = {}) {
    if (!this.inside) this.shapes.push(this.pos.length / 3); super.mesh(pos, nor, idx, o); const n = pos.length / 3 * 4; for (let i = 0; i < n; i++) this.ed.push(o.edge ? o.edge[i] : 0); return this;
  }
  /** Flat quad, corners counter-clockwise seen from outside. */
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, o: { eu?: boolean; ev?: boolean; collide?: boolean } = {}) {
    const w = a.distanceTo(b), h = a.distanceTo(d), n = b.clone().sub(a).cross(d.clone().sub(a)).normalize(), W = o.eu === false ? 0 : w, H = o.ev === false ? 0 : h;
    return this.mesh([a, b, c, d].flatMap((v) => v.toArray()), [n, n, n, n].flatMap((v) => v.toArray()), [0, 1, 2, 0, 2, 3], { edge: [0, 0, W, H, w, 0, W, H, w, h, W, H, 0, h, W, H], collide: o.collide ?? false });
  }
  override box(w: number, h: number, d: number, x = 0, y = 0, z = 0, _bevel = 0, collide = true) {
    const X = w / 2, Z = d / 2, q = (sx: number, sy: number, sz: number) => V(x + sx * X, y + sy * h, z + sz * Z);
    this.quad(q(-1, 0, 1), q(1, 0, 1), q(1, 1, 1), q(-1, 1, 1)); this.quad(q(1, 0, -1), q(-1, 0, -1), q(-1, 1, -1), q(1, 1, -1));
    this.quad(q(1, 0, 1), q(1, 0, -1), q(1, 1, -1), q(1, 1, 1)); this.quad(q(-1, 0, -1), q(-1, 0, 1), q(-1, 1, 1), q(-1, 1, -1));
    this.quad(q(-1, 1, 1), q(1, 1, 1), q(1, 1, -1), q(-1, 1, -1)); this.quad(q(-1, 0, -1), q(1, 0, -1), q(1, 0, 1), q(-1, 0, 1));
    if (collide && this.solid) this.hull(w, h, d, x, y, z); return this;
  }
  /** Whether shapes leave a collision hull. */
  solid = true;
  override lathe(profile: Pt[], seg = 24, o: { collide?: boolean; arc?: number; flute?: number; flex?: boolean } = {}) {
    const P: number[] = [], N: number[] = [], I: number[] = [], E: number[] = [], full = o.arc ?? Math.PI * 2, s = profile.slice(1).map((b, i) => { const a = profile[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return { a, b, l, n: l > 1e-6 ? [(b[1] - a[1]) / l, -(b[0] - a[0]) / l] : null }; });
    let L = 0; const R = Math.max(...profile.map((p) => p[0])), w = seg + 1;
    s.forEach((g, i) => {
      if (!g.n) return; const join = (k: number) => { const q = s[k]?.n; return q && g.n![0] * q[0] + g.n![1] * q[1] > .72 ? q : null; }, p = join(i - 1), x = join(i + 1), mix = (q: number[] | null) => { const m = q ? [g.n![0] + q[0], g.n![1] + q[1]] : g.n!, l = Math.hypot(m[0], m[1]); return [m[0] / l, m[1] / l]; };
      const n0 = mix(p), n1 = mix(x), s0 = p ? BIG : 0, tot = s0 + g.l + (x ? BIG : 0), b = P.length / 3;
      for (const [pt, n, v] of [[g.a, n0, 0], [g.b, n1, g.l]] as [Pt, number[], number][]) for (let j = 0; j <= seg; j++) { const a = j / seg * full, c = Math.cos(a), z = Math.sin(a), r = pt[0] * (o.flute ? 1 - o.flute * (.5 + .5 * Math.cos(a * seg * .5)) : 1); P.push(c * r, pt[1], z * r); N.push(c * n[0], n[1], z * n[0]); E.push(L + v, s0 + v, -tot, a * R); }
      for (let j = 0; j < seg; j++) { const a = b + j, c = a + w; I.push(a, c, a + 1, a + 1, c, c + 1); } L += g.l;
    });
    this.mesh(P, N, I, { edge: E }); if ((o.collide ?? true) && this.solid) this.hullCyl(R, profile[profile.length - 1][1] - profile[0][1], profile[0][1]); return this;
  }
  /** Extruded outline with a pen line round both faces. */
  override extrude(outline: Pt[], depth: number, o: { holes?: Pt[][]; collide?: boolean; smooth?: number; line?: number } = {}) { return this.shape(() => this.cut(outline, depth, o)); }
  private cut(outline: Pt[], depth: number, o: { holes?: Pt[][]; collide?: boolean; smooth?: number; line?: number }) {
    const hz = depth / 2, rings = [outline, ...(o.holes ?? [])].map((r, i) => { const A = r.reduce((s, q, k) => { const b = r[(k + 1) % r.length]; return s + q[0] * b[1] - b[0] * q[1]; }, 0); return (A > 0) === (i === 0) ? r : [...r].reverse(); }), flat = rings.flat();
    const tri = THREE.ShapeUtils.triangulateShape(rings[0].map((p) => new THREE.Vector2(...p)), rings.slice(1).map((h) => h.map((p) => new THREE.Vector2(...p))));
    for (const s of [1, -1]) this.mesh(flat.flatMap((q) => [q[0], q[1], s * hz]), flat.flatMap(() => [0, 0, s]), tri.flatMap((t) => { const [a, b, c] = t.map((i) => flat[i]), up = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0; return up === s > 0 ? [t[0], t[1], t[2]] : [t[0], t[2], t[1]]; }));
    const lw = o.line ?? .035;
    for (const r of rings) {
      const n = r.length, e = r.map((q, i) => { const b = r[(i + 1) % n], l = Math.hypot(b[0] - q[0], b[1] - q[1]) || 1; return [(b[1] - q[1]) / l, -(b[0] - q[0]) / l, l]; });
      const P: number[] = [], N: number[] = [], I: number[] = [], E: number[] = [], rim: Pt[] = r.map((q, i) => { const a = e[(i + n - 1) % n], b = e[i], x = a[0] + b[0], y = a[1] + b[1], k = 2 / Math.max(.5, x * x + y * y); return [q[0] - x * k * lw, q[1] - y * k * lw]; });
      r.forEach((q, i) => { const j = (i + 1) % n, b = r[j], u = e[i], pv = e[(i + n - 1) % n], nx = e[j], j0 = u[0] * pv[0] + u[1] * pv[1] > (o.smooth ?? .8), j1 = u[0] * nx[0] + u[1] * nx[1] > (o.smooth ?? .8), m = (v: number[], y: boolean) => { if (!y) return [u[0], u[1]]; const l = Math.hypot(u[0] + v[0], u[1] + v[1]); return [(u[0] + v[0]) / l, (u[1] + v[1]) / l]; }, a = m(pv, j0), c = m(nx, j1), k = P.length / 3, u0 = j0 ? BIG : 0, W = u0 + u[2] + (j1 ? BIG : 0);
        P.push(q[0], q[1], hz, q[0], q[1], -hz, b[0], b[1], -hz, b[0], b[1], hz); N.push(a[0], a[1], 0, a[0], a[1], 0, c[0], c[1], 0, c[0], c[1], 0); E.push(u0, 0, W, depth, u0, depth, W, depth, u0 + u[2], depth, W, depth, u0 + u[2], 0, W, depth); I.push(k, k + 1, k + 2, k, k + 2, k + 3); });
      this.mesh(P, N, I, { edge: E });
      if (lw > 0) this.with({ pattern: ST.ink, color: INK, glow: 0 }, () => { for (const s of [1, -1]) r.forEach((q, i) => { const j = (i + 1) % n, z = s * (hz + (this.flat ? GAP : .006)), a = [q[0], q[1], z], b = [r[j][0], r[j][1], z], c = [rim[j][0], rim[j][1], z], d = [rim[i][0], rim[i][1], z]; this.mesh([...a, ...b, ...c, ...d], [0, 0, s, 0, 0, s, 0, 0, s, 0, 0, s], s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]); }); });
    }
    if (o.collide && this.solid) { const xs = outline.map((q) => q[0]), ys = outline.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); this.hull(x1 - x0, y1 - y0, depth, (x0 + x1) / 2, y0, 0); }
    return this;
  }
  /** A pen stroke laid on a surface: a ribbon that swells in the middle. */
  stroke(pts: THREE.Vector3[], w: number, n: THREE.Vector3, o: { taper?: number; color?: THREE.ColorRepresentation; close?: boolean } = {}) {
    const P: number[] = [], N: number[] = [], I: number[] = [], k = pts.length, t = V(), s = V();
    pts.forEach((p, i) => { t.subVectors(pts[o.close ? (i + 1) % k : Math.min(k - 1, i + 1)], pts[o.close ? (i + k - 1) % k : Math.max(0, i - 1)]).normalize(); s.crossVectors(n, t).normalize(); const e = i / (k - 1), ww = w * .5 * (1 - (o.taper ?? 0) * (2 * e - 1) ** 2); P.push(p.x + s.x * ww, p.y + s.y * ww, p.z + s.z * ww, p.x - s.x * ww, p.y - s.y * ww, p.z - s.z * ww); N.push(n.x, n.y, n.z, n.x, n.y, n.z); if (i < k - 1) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); });
    return this.with({ pattern: ST.ink, ...(o.color ? { color: o.color } : { color: INK }), vary: 0 }, () => this.mesh(P, N, I));
  }
  /** Curved sheet: grid of points with smooth normals; edges get a line. */
  sheet(nu: number, nv: number, f: (u: number, v: number, o: THREE.Vector3) => void, size: Pt, o: { collide?: boolean; both?: boolean; edge?: boolean } = {}) {
    const P: number[] = [], N: number[] = [], I: number[] = [], E: number[] = [], a = V(), b = V(), c = V(), e = 1e-3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv; f(u, v, a); P.push(a.x, a.y, a.z); f(Math.min(1, u + e), v, b); f(Math.max(0, u - e), v, c); const du = b.clone().sub(c); f(u, Math.min(1, v + e), b); f(u, Math.max(0, v - e), c); const n = du.cross(b.sub(c)).normalize(); N.push(n.x, n.y, n.z); E.push(u * size[0], v * size[1], o.edge === false ? 0 : size[0], o.edge === false ? 0 : size[1]); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * (nu + 1) + i, l = k + nu + 1; I.push(k, k + 1, l + 1, k, l + 1, l); }
    this.mesh(P, N, I, { edge: E, collide: o.collide }); if (o.both) { for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } this.mesh(P.map((x, i) => x - N[i] * .004), N.map((x) => -x), I, { edge: E }); } return this;
  }
  style(st: number, f: () => void, p: Paint = {}) { return this.with({ pattern: st, ...p }, f); }
  /** A drawing on a page, for pagePrint: it is pressed flat, and what covers something else has to lie clear of it. */ flat = false;
  override build() { const g = super.build(); g.setAttribute('aEdge', new THREE.BufferAttribute(new Float32Array(this.ed), 4)); if (this.flat) { const l = layers(this.pos, this.idx, this.shapes); g.setAttribute('aLay', new THREE.BufferAttribute(l, 1));  } return g; }
}

/** Sixty-four letters of a script nobody can read, as distance fields. Each is one stem, one or two bows and sometimes a point. */
function glyphs() {
  const C = 64, G = 8, S = C * G, data = new Uint8Array(S * S), R = rng(808), D = THREE.DataUtils; void D;
  for (let gi = 0; gi < 64; gi++) {
    const lines: Pt[][] = [], arcTo = (cx: number, cy: number, r: number, a0: number, a1: number, ry = r) => lines.push(Array.from({ length: 13 }, (_, i) => { const a = a0 + (a1 - a0) * i / 12; return [cx + Math.cos(a) * r, cy + Math.sin(a) * ry]; })), dots: Pt[] = [];
    const tall = R() < .3, deep = R() < .22, x = .34 + R() * .3; if (R() < .86) lines.push([[x, deep ? .06 : .3], [x + (R() - .5) * .1, tall ? .92 : .68]]);
    const k = 1 + (R() < .6 ? 1 : 0) + (R() < .2 ? 1 : 0); for (let i = 0; i < k; i++) { const a = [0, .25, .5, .75][R() * 4 | 0] * Math.PI * 2, sw = (R() < .5 ? 1 : .75) * Math.PI * (R() < .15 ? 2 : 1); arcTo(.5 + (R() - .5) * .3, .48 + (R() - .5) * .22, .13 + R() * .1, a, a + sw, .12 + R() * .1); }
    if (R() < .4) lines.push([[.2, .3 + R() * .4], [.8, .3 + R() * .4]]); if (R() < .3) dots.push([.3 + R() * .4, R() < .5 ? .84 : .14]);
    for (let py = 0; py < C; py++) for (let px = 0; px < C; px++) {
      const u = (px + .5) / C, v = (py + .5) / C; let d = 9;
      for (const l of lines) for (let i = 0; i < l.length - 1; i++) { const [ax, ay] = l[i], bx = l[i + 1][0] - ax, by = l[i + 1][1] - ay, t = Math.max(0, Math.min(1, ((u - ax) * bx + (v - ay) * by) / (bx * bx + by * by + 1e-9))), ex = u - ax - bx * t, ey = v - ay - by * t, th = .032 + .026 * Math.abs(by) / (Math.hypot(bx, by) + 1e-6); d = Math.min(d, Math.hypot(ex, ey) - th); }
      for (const q of dots) d = Math.min(d, Math.hypot(u - q[0], v - q[1]) - .06);
      data[((gi >> 3) * C + py) * S + (gi & 7) * C + px] = Math.max(0, Math.min(255, (.5 - d * 4) * 255));
    }
  }
  const t = new THREE.DataTexture(data, S, S, THREE.RedFormat, THREE.UnsignedByteType); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

export interface PrintUniforms { [k: string]: THREE.IUniform; uGlyph: THREE.IUniform; uPool: THREE.IUniform; uMap: THREE.IUniform; uMapOn: THREE.IUniform; uDark: THREE.IUniform; uAhead: THREE.IUniform; uLeaf: THREE.IUniform; uPgN: THREE.IUniform; uPgY: THREE.IUniform; uSq: THREE.IUniform; uPx: THREE.IUniform; uBake: THREE.IUniform }
export const printUniforms = (): PrintUniforms => ({
  uGlyph: { value: glyphs() }, uPool: { value: new THREE.Vector4(-10, -4, 138, 104) }, uMap: { value: null }, uMapOn: { value: 0 },
  uDark: { value: 0 }, uAhead: { value: new THREE.Vector3(0, 1, 0) }, uLeaf: { value: new THREE.Vector4() },
  uPgN: { value: new THREE.Vector3(0, 0, 1) }, uPgY: { value: new THREE.Vector3(0, 1, 0) }, uSq: { value: 1 }, uPx: { value: 6 }, uBake: { value: 0 },
});

const COMMON = /* glsl */ `
#ifdef attribute
in vec4 aEdge;
#endif
VARY vec4 vE; VARY float vFlat;
uniform sampler2D uGlyph, uMap; uniform vec4 uPool, uLeaf; uniform float uMapOn, uSq, uPx, uBake; uniform vec3 uAhead, uPgN, uPgY;
#define fall(a, b, x) (1. - smoothstep(a, b, x))
float lampPool(vec3 w){ vec2 q = (w.xz - uPool.xy) / uPool.zw; return 1. - smoothstep(.62, 1.22, length(q)); }
`;

/** Everything that puts ink on paper. */
const PRESS = /* glsl */ `
// ruled lines that keep their pitch on screen; width 0..1 of the pitch
float rule(float c, float width, float px){
  float fw = length(vec2(dFdx(c), dFdy(c))) + 1e-7, o = log2(fw * px), fo = floor(o), t = o - fo, k = exp2(-fo), x = c * k;
  float d = abs(fract(x + .5) - .5) * 2., even = step(fract(x * .5 + .25), .5);   // every second line stays where it is when the pitch doubles
  float w = width * mix(1., even * 2., smoothstep(.25, 1., t)), aa = fw * k * 1.7;
  return (1. - smoothstep(w - aa, w + aa, d)) * smoothstep(0., .04, w);
}
float dots1(vec2 q, float k, float cov, float fw){
  vec2 g = q * k, c = floor(g); float r = 0.;
  vec2 f = g - c - .5, j = (vec2(hash12(c + .5), hash12(c.yx + 7.5)) - .5) * .5; float R = sqrt(cov) * .52, aa = fw * k * 2.;   // k jumps, so its slope means nothing
  return 1. - smoothstep(R - aa * .6, R + aa * .6, length(f - j));
}
float stipple(vec2 q, float cov, float px){
  float fw = max(length(dFdx(q)), length(dFdy(q))) + 1e-7, o = log2(fw * px), fo = floor(o), t = o - fo;
  return mix(dots1(q, exp2(-fo), cov, fw), dots1(q, exp2(-fo - 1.), cov, fw), smoothstep(.3, 1., t)) * smoothstep(0., .05, cov);
}
// a line at distance d from its centre: never thinner than a pixel, never fatter than w metres
float pen(float d, float w){ float f = fwidth(d) + 1e-6; float h = max(w, f * mix(.62, 1.35, uBake)); return 1. - smoothstep(h - f * .55, h + f * .55, d); }
float script(vec2 q, float h, vec2 size){
  vec2 g = vec2(q.x / (h * .62), q.y / h), dx = dFdx(g), dy = dFdy(g); float row = floor(g.y), col = floor(g.x);
  float len = size.x > 0. ? size.x / (h * .62) : 1e6; float end = len - 2. - hash11(row * 3.1) * len * .22; if (hash11(row * 1.7 + 3.) < .1) end *= .45;
  if (g.x < 2. || col > end || g.y < 1.2 || (size.y > 0. && q.y > size.y - h * 1.2)) return 0.;
  float w = hash12(vec2(floor(col / 3.) + row * 17., row)); if (hash12(vec2(col, row * 2.3)) < .17 || (mod(col, 7.) == floor(w * 7.))) return 0.;
  float id = floor(hash12(vec2(col * 1.3, row + 9.)) * 63.99); vec2 f = fract(g), cell = vec2(mod(id, 8.), floor(id / 8.));
  float s = textureGrad(uGlyph, (cell + .02 + f * .96) / 8., dx * .96 / 8., dy * .96 / 8.).r, a = clamp(max(length(dx), length(dy)) * 2.6, .03, .5);
  return smoothstep(.5 - a, .5 + a, s) * step(hash12(vec2(row, 4.)), .97);
}
`;

const FINISH = /* glsl */ `{
  int st = int(vMat.w + .5); vec3 n0 = normalize(vPN), an = abs(n0);
  bool turned = vE.z < 0.;
  vec2 q = an.y > .65 ? vP.xz : an.x > an.z ? vec2(vP.z, vP.y) : vP.xy;
  float n1 = texture(uNoise, vP * .19 + vSeed * 3.).r - .5, n2 = texture(uNoise, vP * 1.3 + vSeed * 5.).b - .5;
  // ---- how much light falls here, and how much of it the drawing pretends
  float pool = lampPool(vW); vec3 sunP = uSunColor * dif * sh; float through = 0.;
  if (s.trans > 0.) { float b = sat(-dot(N, uSunDir)); if (b > 0.) through = b * sunShadow(vW + uSunDir * .7, uSunDir, dith) * s.trans * pool; }
  vec3 LL = light - sunP * (1. - pool) - amb * s.ao * .8 * (1. - pool) - uSunColor * s.trans * sh * (.35 * sat(-ndl) + .25 * pow(sat(dot(-V, uSunDir)), 4.));
  float lit = 1. - exp(-(luma(LL) + through * luma(uSunColor) * .8) * 1.5);
  float drawn = .3 + .78 * sat(dot(n0, normalize(vec3(-.55, .55, .62))));
  float t = mix(lit, drawn * (.35 + .65 * lit), vFlat); t = mix(t, .1 + .9 * drawn, uBake); lit = mix(lit, 1., uBake); float dark = 1. - t;
#ifdef NIGHT
  dark = .02 + .62 * drawn;   // cut in white line: the lit faces are the ones with the most work in them
#endif
  vec3 paper = s.albedo; float ink = 0., wob = n1 * .16 + .10 * sin(q.x * .8 + q.y * .5) + .07 * sin(q.y * 1.7 - q.x * 1.1); vec3 inkCol = vec3(.0065, .008, .017); float press = .97;
  float px = uPx;
  // each facing gets its own angle of the burin
  float fa = turned ? 0. : (floor(n0.x * 2.6 + .5) * 1.7 + floor(n0.y * 2.6 + .5) * .9 + floor(n0.z * 2.6 + .5) * 2.9); fa = fract(fa * .381) * 1.5 - .4 + (an.y > .65 ? .5 : 0.);
  vec2 d1 = vec2(sin(fa), cos(fa)), d2 = vec2(cos(fa + .25), -sin(fa + .25)), d3 = normalize(d1 + d2);
  float hatchK = 1.;
  if (st == ${ST.paper}) {
    float fib = rule(q.x * 1. + n1 * .3, .04, 26.) * .05; paper *= 1. + (n1 * .1 + n2 * .05); ink = fib;
    vec2 m = min(vE.xy, vE.zw - vE.xy); float ed = vE.z > 0. ? min(m.x, m.y) : 9.; paper *= mix(vec3(.80, .70, .52), vec3(1.), smoothstep(-.1, 1.3, ed + n1 * .9)); hatchK = .82;
  } else if (st == ${ST.script}) { ink = script(vE.xy, max(vMat.z, .2), abs(vE.zw)) * .92; hatchK = .8; }
  else if (st == ${ST.rings}) { ink = rule(vE.x + wob * .12, sat(dark * 1.08 - .08) * .8, px); if (dark > .5) ink = max(ink, rule(vE.w * .8 + vE.x * .6, sat(dark - .5) * 1.5, px)); hatchK = 0.; }
  else if (st == ${ST.meridian}) { ink = rule(vE.w * (1. + 0.) + wob * .1, sat(dark * 1.1 - .06) * .84, px); if (dark > .55) ink = max(ink, rule(vE.x + vE.w * .3, sat(dark - .55) * 1.6, px)); hatchK = 0.; }
  else if (st == ${ST.stipple}) { ink = stipple(q, sat(dark * 1.15 - .08) * .85, px * .8); if (dark > .72) ink = max(ink, rule(dot(q, d1), (dark - .72) * 2.2, px)); hatchK = 0.; }
  else if (st == ${ST.brick}) { vec2 b = vec2(q.x / .62, q.y / .26); float r = floor(b.y); b.x += .5 * mod(r, 2.); vec2 f = fract(b), m = min(f, 1. - f) * vec2(.62, .26); float on = step(.42, hash12(floor(b) + vSeed)), far = fall(.03, .09, fwidth(q.y)); ink = max(pen(m.x, .008), pen(m.y, .008)) * on * far * .8; dark = sat(dark + (hash12(floor(b) * 1.7) - .55) * .22 * far); }
  else if (st == ${ST.tiles}) { vec2 tu = turned ? vE.wx : vE.xy; vec2 b = tu / vec2(.44, .4); float r = floor(b.y); b.x += .5 * mod(r, 2.); vec2 f = fract(b) - vec2(.5, 0.); float e = length(f * vec2(1., .92)) , far = fall(.05, .16, fwidth(tu.y)); ink = max(pen(abs(e - .52) * .44, .012), pen(abs(f.y - 0.) * .4, .003) * step(.44, abs(f.x)) ) * far; dark = sat(dark + (hash12(vec2(floor(b.x), r)) - .5) * .2 * far + fall(0., .5, f.y) * .12 * far); fa = 1.57; d1 = vec2(1., 0.); d2 = vec2(.2, 1.); }
  else if (st == ${ST.leaves}) { vec2 b = q * 2.3; b.x += .5 * mod(floor(b.y), 2.); vec2 f = fract(b) - .5; float h = hash12(floor(b) + vSeed * 9.), a = (h - .5) * 2.2, far = fall(.12, .34, fwidth(b.y)); f = mat2(cos(a), -sin(a), sin(a), cos(a)) * f; float e = abs(length(f * vec2(1., 1.5) + vec2(0., .12)) - .3) / 2.3; ink = pen(e, .014) * step(f.y, .08) * step(.2 - dark * .5, h) * far; dark = sat(dark * .95 + (1. - far) * .1); }
  else if (st == ${ST.cloth}) { ink = max(rule(q.x, .22 + dark * .5, 4.6), rule(q.y, .22 + dark * .5, 4.6)); hatchK = 0.; }
  else if (st == ${ST.pages}) { float a = rule(q.y + n1 * .010 + sin(q.x * .7) * .008, .12 + dark * .75, 4.4), b = step(.55, hash11(floor(q.y * 5.) + 3.)) * pen(abs(fract(q.y * 5.) - .5) / 5., .006) * step(fract(q.x * .06 + hash11(floor(q.y * 5.)) ), .7); ink = max(a, b * .8); hatchK = 0.; }
  else if (st == ${ST.metal}) { float g = turned ? vE.x : dot(q, d1); ink = rule(g + wob * .02, sat(dark * .9 + .06) * .8, px * .8); ink *= 1. - smoothstep(.35, 1.1, luma(spec)); paper += spec * .7; hatchK = 0.; }
  else if (st == ${ST.wood}) {
    // white-line engraving: the plank is ink, light is what the burin took away; shade keeps thin, cool lines
    vec3 w = vP; float pl = floor(w.z / 15.), hp = hash11(pl + 2.); w.x += hp * 90.; float g = w.z * .95 + .8 * sin(w.x * .047 + pl * 2.) + .34 * sin(w.x * .12 + w.z * .21 + pl) + .07 * sin(w.x * .41 + w.z * .7);
    vec2 kc = vec2(floor(w.x / 44.), pl), kp = (vec2(kc.x, 0.) + vec2(.25 + .5 * hash12(kc + 3.), 0.)) * 44.; float kd = length(vec2((w.x - kp.x) * .3, vP.z - (pl + .3 + .4 * hash12(kc)) * 15.)); g += 5. * exp(-kd * kd * .10) * step(.35, hash12(kc + 11.));
    float seam = min(fract(w.z / 15.), 1. - fract(w.z / 15.)) * 15.; float cut = rule(g, max(t * .62 - .06, .24) * (.40 + .5 * sat(n1 * 2. + .5)), px * 1.25); cut *= 1. - pen(seam, .06);
    ink = 1. - cut * .85; paper = mix(vec3(1.5, 1.6, 2.), vec3(.50, .33, .19), smoothstep(.16, .42, t)) * (.5 + .5 * max(pool, lit)); if (uBake > .5) { ink = rule(g * .8, .16, 9.) * .75; paper = vec3(.95); lit = t = 1.; } hatchK = 0.; press = 1.; inkCol = vec3(.012, .0105, .016) * (.6 + pool * .8);
  }
  else if (st == ${ST.ink}) { ink = 1.; inkCol = s.albedo; hatchK = 0.; }
  else if (st == ${ST.map}) { vec2 uv = vE.xy / max(vE.zw, .01); float l = texture(uMap, uv).r * uMapOn + (1. - uMapOn); l = smoothstep(.10, .62, l); ink = 1. - l; vec2 b = min(vE.xy, vE.zw - vE.xy); ink = max(ink, pen(abs(min(b.x, b.y) - .5), .05)); if (min(b.x, b.y) < .5) ink = 0.; hatchK = .4; }
#ifdef NIGHT
  if (st == ${ST.paper}) { hatchK = 0.; ink = 0.; }
#endif
  if (hatchK > 0.) {
    float h = rule(dot(q, d1) + wob * .5, sat(dark * 1.1 - .24) * .84, px);
    if (dark > .5) h = max(h, rule(dot(q, d2) + wob * .5, sat(dark - .5) * 1.3, px));
    if (dark > .78) h = max(h, rule(dot(q, d3) + wob * .5, sat(dark - .78) * 2., px));
    ink = max(ink, h * hatchK);
  }
  // ---- the outline of the face itself
  float edge = 0.;
  if (st != ${ST.ink} && st != ${ST.wood}) {
    if (turned) { float d = min(vE.y, -vE.z - vE.y), f = fwidth(vE.y); if (d < 50.) edge = pen(abs(d), .02) * smoothstep(1.5, 5., (-vE.z > 90. ? 9. : -vE.z) / f); if (vFlat > .4) edge = max(edge, 1. - smoothstep(.16, .3, an.z)); }
    else { vec2 f = fwidth(vE.xy) + 1e-6; vec2 e = vec2(vE.z > 0. ? min(vE.x, vE.z - vE.x) : 9., vE.w > 0. ? min(vE.y, vE.w - vE.y) : 9.) + abs(n2) * .012; edge = max(pen(e.x, .016 + .012 * dark) * smoothstep(1.5, 6., vE.z / f.x), pen(e.y, .016 + .012 * dark) * smoothstep(1.5, 6., vE.w / f.y)); }
  }
  ink = max(ink, edge * .95);
  // ---- press: ink on a sheet that the lamp warms
  vec3 warm = mix(vec3(.30, .34, .50), vec3(1.10, .98, .80), smoothstep(.08, .9, mix(lit, t, .4))); float body = mix(.34, 1.12, smoothstep(0., 1., mix(lit, t, .35)));
  col = mix(paper * warm * body, inkCol * (1. + 2. * pool), ink * press);
  col += through * vec3(1., .72, .38) * paper * .5 * (1. - ink);
  col += s.emissive * (1. - vFlat) * (1. - edge);
  col += spec * .12 * (1. - vFlat);
#ifdef NIGHT
  { vec3 line = mix(vec3(.46, .56, .92), vec3(1.05, .98, .86), .30 + .45 * drawn); if (st == ${ST.ink}) { line = vMat.z > 5. ? vec3(.004, .005, .013) : line * .8; }
    col = mix(s.albedo * (st == ${ST.paper} ? vec3(.017, .026, .085) : vec3(.030, .046, .135)), line * .60, ink * .8) * (.62 + .75 * lit) + s.emissive * vec3(1.25, 1., .62) * (1. - edge) * 1.7; }
#endif
  s.ink = 1. - ink; s.hatch = 0.;
}`;

/** The cut-out that keeps the walker in sight, but never through the ground they stand on, nor through the slope they come down. */
const CUT = /* glsl */ `left = uCut.y > .5 && vW.y > uFocus.y - .75 && (vN.y < .8 || vW.y > uFocus.y + 1.8) ? stays(vW, vN, false, vMat.x > 2., false) : 1.;`;
const base = (ws: WorldShader, o: InkOptions): InkMaterial => inkMaterial(ws, { grain: .25, hatch: 0, ...o, solid: true, common: `${COMMON}\n#ifndef attribute\n${PRESS}\n#endif\n${o.common ?? ''}`, vertex: `vE = aEdge; vFlat = 0.;${o.vertex ?? ''}`, surface: `${o.solid ? '' : CUT}${o.surface ?? ''}`, finish: FINISH + (o.finish ?? '') });
/** Solid things. */
export const solidPrint = (ws: WorldShader, o: InkOptions = {}) => base(ws, o);
/** What is `z` deep in the source keeps its order when it is pressed flat, from any distance. */
const ORDER = (z: string) => `lead = (clamp(${z}, -8., 3.) + 8.5 + (aMat.w == ${ST.ink}. ? .15 : 0.)) * 1e-5;`;
/** Nobody sees a drawing from behind its page. It lies closer to the drawing on the other side than the lead reaches. */
const FACE = 'if (dot(uEye - (M * vec4(p.xy, 0., 1.)).xyz, mat3(M) * vec3(0., 0., 1.)) < 0.) lead = -4.;';
/** The deeper, the closer together, so that everything lies before the paper of a night page, which is 7.4 deep. */
const DEEP = 'if (p.z < -6. && abs(p.z + 7.4) > 1e-3) p.z = -7.3 + 1.3 * exp((p.z + 6.) * .5);';
/** Drawings on a page: full depth in the source, pressed flat along local z. */
export const pagePrint = (ws: WorldShader, o: InkOptions = {}) => base(ws, { castShadow: false, translucency: .8, ...o, common: `#ifdef attribute\nin float aLay;\n#endif\n${o.common ?? ''}`, vertex: `vFlat = 1.; ${DEEP} p.z += aLay; ${ORDER('p.z')} ${FACE} p.z = p.z * .006 + .052 + (aMat.w == ${ST.ink}. ? .0015 : 0.); nrm = vec3(0., 0., 1.);${o.vertex ?? ''}` });
/** The same press on the other face of a sheet, where it is night: midnight blue paper, white line, lamps behind the windows. */
export const nightPrint = (ws: WorldShader, o: InkOptions = {}) => pagePrint(ws, { ...o, common: `#define NIGHT\n${o.common ?? ''}` });
/** Fold-outs: instanced, hinged on the line y = 0, z = 0. `aUp` says how far each of them stands. */
export const foldPrint = (ws: WorldShader, o: InkOptions = {}) => base(ws, { ...o, common: `#ifdef attribute\nin float aUp;\n#endif\n${o.common ?? ''}`, vertex: `{
  float up = aUp * uAhead.y, over = sin(up * 3.1416) * .10;
  float th = (1. - up) * 1.5708 - over, k = mix(.004, 1., smoothstep(.15, .95, up)), c = cos(th), sn = sin(th); vFlat = 1. - smoothstep(.35, .9, up);
  ${ORDER('p.z')} lead *= 1. - up; p.z = p.z * k + (aMat.w == ${ST.ink}. ? .002 * (1. - up) : 0.); p = vec3(p.x, p.y * c + p.z * sn + .05 * (1. - up), -p.y * sn + p.z * c);
  nrm = up > .5 ? vec3(nrm.x, nrm.y * c + nrm.z * sn, -nrm.y * sn + nrm.z * c) : vec3(0., sn, c); }${o.vertex ?? ''}` });
