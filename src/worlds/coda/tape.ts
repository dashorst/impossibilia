import * as THREE from 'three';
import { Geo } from '../../engine/geo';
import { inkMaterial, type WorldShader } from '../../engine/material';

/*
 * The tape: a ribbon on a trefoil knot. A place on it is (s, v): s metres along from the zero, v metres across, y metres off its face.
 * Up is the knot's own inward normal, leaned over and back three times a lap, so the road climbs, bends and rolls and is level nowhere twice.
 */
const V3 = THREE.Vector3, PI = Math.PI;
export const L = 680, HALF = 2.5, EDGE = 2.05, SHEETS = 10, STEP = 10;
/** Where sheet k stands. */
export const sheetAt = (k: number) => 38 + k * 64;
export const mod = (a: number, n: number) => ((a % n) + n) % n;
/** Signed way along the tape from b to a, the short way round. */
export const along = (a: number, b: number) => mod(a - b + L / 2, L) - L / 2;

const N = 2720, H = L / N, LEAN = .95;
const knot = (t: number) => new V3(Math.sin(t) + 2 * Math.sin(2 * t), Math.cos(t) - 2 * Math.cos(2 * t), -Math.sin(3 * t));
const P: THREE.Vector3[] = [], T: THREE.Vector3[] = [], U: THREE.Vector3[] = [], Q: THREE.Quaternion[] = [];
{
  const M = 40000, len = [0], fine = Array.from({ length: M + 1 }, (_, i) => knot(PI + i / M * 2 * PI)); for (let i = 1; i <= M; i++) len.push(len[i - 1] + fine[i].distanceTo(fine[i - 1])); const k = L / len[M];
  for (let i = 0, j = 0; i < N; i++) {
    const want = i * H / k; while (len[j + 1] < want) j++; const t = PI + (j + (want - len[j]) / (len[j + 1] - len[j])) / M * 2 * PI, e = 1e-3, a = knot(t - e), b = knot(t + e), p = knot(t), d = b.clone().sub(a).normalize(), n = a.add(b).addScaledVector(p, -2); n.addScaledVector(d, -n.dot(d)).normalize();
    P.push(p.multiplyScalar(k)); T.push(d); U.push(n.applyAxisAngle(d, LEAN * Math.sin(i * H / L * 6 * PI)));
  }
  // the sky keeps its bearing: it only tips over with up, and what one lap adds to its bearing is spread over the lap
  const z = new V3(1, 0, 0).addScaledVector(U[0], -U[0].x).normalize(), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3().crossVectors(U[0], z), U[0], z)), first = q.clone();
  for (let i = 0; i < N; i++) { Q.push(q.clone()); q.premultiply(new THREE.Quaternion().setFromUnitVectors(U[i], U[(i + 1) % N])); }
  const off = first.invert().multiply(q), turn = 2 * Math.atan2(off.y, off.w); Q.forEach((o, i) => o.multiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), -Math.atan2(Math.sin(turn), Math.cos(turn)) * i / N)));
}
const mix = (A: THREE.Vector3[], s: number, o: THREE.Vector3) => { const x = mod(s, L) / H, i = Math.floor(x) % N; return o.lerpVectors(A[i], A[(i + 1) % N], x - Math.floor(x)); };
export const upAt = (s: number, o = new V3()) => mix(U, s, o).normalize();
/** Across (to the left of whoever walks towards higher marks), up and along at s. */
export const frame = (s: number) => { const p = mix(P, s, new V3()), t = mix(T, s, new V3()).normalize(), n = upAt(s); n.addScaledVector(t, -n.dot(t)).normalize(); return { p, t, n, a: new V3().crossVectors(n, t) }; };
export const point = (s: number, v = 0, y = 0) => { const f = frame(s); return f.p.addScaledVector(f.a, v).addScaledVector(f.n, y); };
/** Local metres at s: x across, y up, z along. */
export const place = (s: number, v = 0, y = 0, yaw = 0, k = 1) => { const f = frame(s); return new THREE.Matrix4().makeBasis(f.a, f.n, f.t).setPosition(f.p).multiply(new THREE.Matrix4().compose(new V3(v, y, 0), new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), yaw), new V3(k, k, k))); };
/** How the sky lies over s. */
export const bearing = (s: number, o = new THREE.Quaternion()) => { const x = mod(s, L) / H, i = Math.floor(x) % N; return o.slerpQuaternions(Q[i], i + 1 < N ? Q[i + 1] : Q[0], x - Math.floor(x)); };
/** The place on the tape nearest to p, searched from `near` when it is known. */
export function locate(p: THREE.Vector3, near?: number) {
  let s = near ?? 0; if (near === undefined) { let d = Infinity; for (let i = 0; i < N; i += 8) { const e = P[i].distanceToSquared(p); if (e < d) { d = e; s = i * H; } } }
  const c = new V3(), t = new V3(); for (let i = 0; i < 5; i++) { mix(P, s, c); mix(T, s, t).normalize(); s += Math.max(-3, Math.min(3, p.dot(t) - c.dot(t))); }
  const f = frame(s), d = p.clone().sub(f.p); return { s: mod(s, L), v: d.dot(f.a), y: d.dot(f.n) };
}

/** Cross-section, as sprung steel has it: the edges stand a little proud of the middle. */
export const rise = (v: number) => .16 * (v / HALF) ** 2;
export function collision() { const o: number[] = [], n = 1360, w = [-HALF, -1.4, 0, 1.4, HALF]; for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const q = (a: number, b: number) => point((i + a) * L / n, w[j + b], rise(w[j + b])); const [a, b, c, d] = [q(0, 0), q(1, 0), q(1, 1), q(0, 1)]; for (const p of [a, b, c, a, c, d]) o.push(p.x, p.y, p.z); } return new Float32Array(o); }

/** The digits 0 to 9 side by side, soft at the edge so that the shader can cut them sharp at any size. */
function digits() {
  const W = 128, G = 192, c = document.createElement('canvas'); c.width = W * 10; c.height = G; const x = c.getContext('2d')!; x.fillStyle = '#000'; x.fillRect(0, 0, c.width, G); x.fillStyle = '#fff'; x.textBaseline = 'alphabetic'; x.filter = 'blur(2px)';
  for (let i = 0; i < 10; i++) { x.setTransform(1, 0, 0, 1, 0, 0); x.font = 'bold 220px "Bodoni 72","Didot","Baskerville","Times New Roman","Nimbus Roman","Liberation Serif",serif'; const m = x.measureText(String(i)), l = m.actualBoundingBoxLeft, w = l + m.actualBoundingBoxRight, h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, ky = (G - 20) / h, kx = Math.min(ky, (W - 14) / w); x.setTransform(kx, 0, 0, ky, i * W + (W - w * kx) / 2 + l * kx, 10 + m.actualBoundingBoxAscent * ky); x.fillText(String(i), 0, 0); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}

/** uZero: centre and reach of the wave after which every mark reads 0. uBare: the last stretch carries no figures while the walker has not come to it. */
export const TAPE_UNIFORMS = () => ({ tDigit: { value: digits() }, uZero: { value: new THREE.Vector4(0, 0, 0, -1) }, uBare: { value: 1 } });
const MARKS = /* glsl */ `uniform sampler2D tDigit; uniform vec4 uZero; uniform float uBare;
float digit(float d, vec2 q, vec2 dx, vec2 dy){ if (q.x <= 0. || q.x >= 1. || q.y <= 0. || q.y >= 1.) return 0.; vec2 k = vec2(.1, 1.); float a = clamp(max(length(dx * vec2(128., 192.)), length(dy * vec2(128., 192.))) * .16, .06, .5); return smoothstep(.5 - a, .5 + a, textureGrad(tDigit, vec2((d + q.x) * .1, q.y), dx * k, dy * k).r); }
float bar(float d, float w, float f){ return smoothstep(w + f, w - f, d) * min(1., w / f * 1.4); }`;
const TOP = /* glsl */ `{
  float v = vMat.z, q = vMat.w, fq = fwidth(q) * .75 + 1e-4, fv = fwidth(v) * .75 + 1e-4, right = -v, m = floor(q + .5), e = q - m, ink = 0., red = 0.; bool nil = distance(vW, uZero.xyz) < uZero.w;
  // a tenth, a half and a whole metre, on both edges
  float h = abs(fract(q * 2. + .5) - .5) * .5, t = abs(fract(q * 10. + .5) - .5) * .1, side = ${HALF.toFixed(1)} - abs(v), five = 5. * abs(fract(m / 5. + .5) - .5) < .1 ? 1. : 0.;
  ink = max(bar(t, .011, fq) * step(side, right > 0. ? .24 : .15), max(bar(h, .016, fq) * step(side, .42), bar(abs(e), .026, fq) * step(side, right > 0. ? .92 : .6)));
  ink = max(ink, bar(abs(side - .07), .016, fv));
  // the figure of every metre, by its mark
  { float d = mod(floor(q), 10.), y = q - floor(q); vec2 g = vec2((right - ${(HALF - .92).toFixed(2)}) / .3, (y - .06) / .42); float on = digit(nil ? 0. : d, g, dFdx(vec2(-v / .3, q / .42)), dFdy(vec2(-v / .3, q / .42))); if (d > .5 || nil) ink = max(ink, on); }
  // every ten metres a line from edge to edge and its figure, to be read by who walks up to it
  float ten = floor((q + 5.) / ${STEP}.), d = q - ten * ${STEP}.; ink = max(ink, bar(abs(d), .05, fq)); bool last = q > ${(sheetAt(9) + 1).toFixed(1)} && uBare > .5;
  if (d > .3 && d < 4.2) {
    float n = nil ? 0. : mod(ten * ${STEP}., ${L}.); int c = n > 99.5 ? 3 : n > 9.5 ? 2 : 1; vec2 size = c == 1 ? vec2(2.3, 3.45) : vec2(c == 2 ? 1.5 : 1.16, 2.5); float x = right / size.x + float(c) * .5, i = floor(x); vec2 g = vec2(x - i, (d - .5) / size.y);
    if (i >= 0. && i < float(c) && (!last || nil)) { float p = i < .5 ? (c == 3 ? 100. : c == 2 ? 10. : 1.) : i < 1.5 ? (c == 3 ? 10. : 1.) : 1., f = mod(floor(n / p + .001), 10.), on = digit(f, vec2(.03 + g.x * .94, g.y), dFdx(vec2(right / size.x, q / size.y)), dFdy(vec2(right / size.x, q / size.y))); ink = max(ink, on); if (c == 1 && n < .5 && !nil) red = on; }
  }
  // a diamond half way
  { float k = abs(q - floor(q / ${STEP}.) * ${STEP}. - 7.4), a = abs(v); ink = max(ink, smoothstep(fv + fq, 0., k * .9 + a * .55 - .32) * step(${STEP}. * .5, mod(q, ${STEP}.))); }
  float tail = ${L}. - q; if (tail < 1.5) { red = 1.; ink = min(ink, step(side, .9) * ink); }
  float worn = texture(uNoise, vec3(v * .21, q * .045, .4)).r * .6 + texture(uNoise, vec3(v * 1.3, q * .5, .7)).g * .4, scr = texture(uNoise, vec3(v * 2.1, q * .06, .2)).b; worn = smoothstep(.56, .8, worn + .1 * (1. - abs(v) / 2.5));
  s.albedo *= 1. - .16 * worn + .08 * scr; s.albedo = mix(s.albedo, vec3(.62, .05, .025), red); s.albedo = mix(s.albedo, vec3(.028, .021, .03), ink * (red > .5 && tail >= 1.5 ? 0. : 1.) * (1. - .22 * worn));
  s.rough = .3 + .3 * worn + ink * .2; s.hatch *= 1. - ink;
}`;
const UNDER = /* glsl */ `{ float v = vMat.z, q = vMat.w, f = fwidth(v) + 1e-4, a = abs(v), z = abs(fract(q / 4.) - .5) * 4.; float ln = bar(abs(a - 2.1), .05, f) + bar(abs(a - 1.95), .02, f) + bar(abs(abs(a - z * .82) - .1), .035, f + fwidth(q) * .6) * step(a, 1.8); s.albedo = mix(s.albedo, vec3(.09, .035, .02), min(1., ln) * .85); s.rough = .5; }`;

/** Face, back and both edges of the tape, and the brass hook at its end. */
export function tapeMeshes(ws: WorldShader) {
  const strip = (w: number[], at: (w: number) => [number, number], nor: (w: number) => [number, number], color: string, face: number) => {
    const n = 1700, c = new THREE.Color(color), p: number[] = [], nn: number[] = [], cc: number[] = [], m: number[] = [], ix: number[] = [], k = w.length;
    for (let i = 0; i <= n; i++) { const s = i / n * L, f = frame(s); for (const e of w) { const [v, h] = at(e), q = f.p.clone().addScaledVector(f.a, v).addScaledVector(f.n, h), [x, y] = nor(e), l = f.a.clone().multiplyScalar(x).addScaledVector(f.n, y).normalize(); p.push(q.x, q.y, q.z); nn.push(l.x, l.y, l.z); cc.push(c.r, c.g, c.b); m.push(.4, 0, v, s); } }
    for (let i = 0; i < n; i++) for (let j = 0; j < k - 1; j++) { const a = i * k + j, b = a + k; face > 0 ? ix.push(a, b, a + 1, a + 1, b, b + 1) : ix.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nn), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cc), 3)); g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(m), 4)); g.setIndex(ix); return g;
  };
  const row = Array.from({ length: 9 }, (_, i) => (i / 8 * 2 - 1) * HALF), slope = (v: number) => .32 * v / HALF ** 2, thick = .11;
  const face = new THREE.Mesh(strip(row, (v) => [v, rise(v)], (v) => [-slope(v), 1], '#e9a614', 1), inkMaterial(ws, { solid: true, grain: .3, hatch: .35, common: MARKS, surface: TOP })), back = new THREE.Mesh(strip(row, (v) => [v, rise(v) - thick], (v) => [slope(v), -1], '#d98a1e', -1), inkMaterial(ws, { solid: true, grain: .5, common: MARKS, surface: UNDER }));
  const rim = [1, -1].map((e) => new THREE.Mesh(strip([0, thick], (d) => [e * HALF, rise(HALF) - d], () => [e, 0], '#8a4a14', e), inkMaterial(ws, { solid: true, hatch: 0 })));
  const g = new Geo(3); g.paint({ color: '#d9a441', rough: .28, vary: .02, collide: false }); g.mat4(place(-.02, 0, .02), () => {
    for (let i = 0; i < 8; i++) { const x = (i - 3.5) * .64; g.at(x, rise(x) - .01, -.3, () => g.box(.66, .05, .62, 0, 0, 0, .012), 0, 1, 0, slope(x)); } for (const x of [-2.1, -1.05, 0, 1.05, 2.1]) for (const z of [-.5, -.12]) g.with({ color: '#f0cf86' }, () => g.sphere(.055, x, rise(x) + .04, z, 12, .5));
    for (const s of [-1, 1]) g.box(.07, .5, .62, s * 2.58, -.28, -.3, .02);
  });
  return { meshes: [face, back, ...rim, new THREE.Mesh(g.build(), inkMaterial(ws, { solid: true, surface: 's.metal = .85;', grain: .4 }))] };
}
