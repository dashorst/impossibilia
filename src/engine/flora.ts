import * as THREE from 'three';
import { Geo } from './geo';
import { inkMaterial, type InkOptions, type WorldShader } from './material';

/** Vertex sway driven by the `flex` paint channel. */
export const SWAY = /* glsl */ `{ vec3 wq = (M * vec4(p, 1.)).xyz; float g = texture(uNoise, vec3(wq.xz * .012 + uTime * .02, uTime * .01)).r; float fl = aMat.z * (.35 + g * 1.3);
  p += fl * vec3(sin(uTime * 1.7 + wq.x * .7 + wq.y * .5), .35 * sin(uTime * 2.3 + wq.z * .9), cos(uTime * 1.4 + wq.z * .7)) * .07; }`;
export const leafMaterial = (ws: WorldShader, o: InkOptions = {}) => inkMaterial(ws, { side: THREE.DoubleSide, vertex: SWAY, translucency: .75, grain: .35, hatch: .5, crown: !o.solid, ...o });

/** Blades scattered at the given spots. One draw call. */
export function grass(ws: WorldShader, spots: { p: THREE.Vector3; up?: THREE.Vector3; h?: number; c?: THREE.Color }[], o: { h?: number; w?: number; /** Light both faces of a blade alike, for lawns in full sun. */ even?: boolean; color?: THREE.ColorRepresentation; tip?: THREE.ColorRepresentation; seed?: number } = {}) {
  const g = new THREE.BufferGeometry(), w = o.w ?? .032, P: number[] = [], N: number[] = [], C: number[] = [], M: number[] = [], I: number[] = [], a = new THREE.Color(o.color ?? '#55702f'), b = new THREE.Color(o.tip ?? '#b9b95a');
  const rows = 4; for (let i = 0; i <= rows; i++) { const t = i / rows, ww = w * (1 - t * t), c = a.clone().lerp(b, t * t); for (const s of [-1, 1]) { P.push(s * ww, t, t * t * .22); N.push(s * .35, .85, .4); C.push(c.r, c.g, c.b); M.push(.8, 0, t * t * 2.4, 0); } if (i < rows) { const k = i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  for (const [n, d, s] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['aMat', M, 4]] as const) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(d), s)); g.setIndex(I);
  const m = new THREE.InstancedMesh(g, leafMaterial(ws, { hatch: .15, grain: .2, solid: true, castShadow: false, translucency: .55, surface: o.even ? 's.N = normalize(vN);' : undefined }), spots.length), q = new THREE.Quaternion(), y = new THREE.Vector3(0, 1, 0), mm = new THREE.Matrix4(), q2 = new THREE.Quaternion(); let s = o.seed ?? 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647), h0 = o.h ?? .3;
  spots.forEach((t, i) => { q.setFromUnitVectors(y, t.up ?? y).multiply(q2.setFromAxisAngle(y, r() * 6.283)); const h = (t.h ?? h0) * (.55 + r() * .8); mm.compose(t.p, q, new THREE.Vector3(1, h, h)); m.setMatrixAt(i, mm); m.setColorAt(i, t.c ?? new THREE.Color().setScalar(.8 + r() * .4)); });
  m.frustumCulled = false; return m;
}

/** Leaves, petals or motes that live entirely on the GPU. `path` sets `pos` from `t` in 0..1 and `rnd` (vec4). */
export function drift(ws: WorldShader, n: number, o: { path: string; colors: THREE.ColorRepresentation[]; size: number; period: number; glow?: number; shape?: 'leaf' | 'mote'; uniforms?: Record<string, THREE.IUniform> }) {
  const g = new Geo(3); g.paint({ color: '#ffffff', rough: .8, vary: 0, collide: false, glow: o.glow ?? 0 }); const s = o.size;
  if (o.shape === 'mote') { const t = new THREE.OctahedronGeometry(s, 0); g.buffer(t, false); } else g.mesh([-s, 0, 0, 0, s * .1, s * .42, 0, s * .1, -s * .42, s, 0, 0], [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], [0, 1, 2, 1, 3, 2]);
  const m = new THREE.InstancedMesh(g.build(), inkMaterial(ws, { side: THREE.DoubleSide, hatch: 0, grain: 0, translucency: o.glow ? 0 : .8, castShadow: false, uniforms: o.uniforms,
    vertex: `{ vec4 rnd = vec4(hash11(float(gl_InstanceID) + .5), hash11(float(gl_InstanceID) * 1.7 + 9.), hash11(float(gl_InstanceID) * 2.3 + 31.), hash11(float(gl_InstanceID) * 3.1 + 77.)); float T = uTime / ${o.period.toFixed(2)} * (.7 + rnd.w * .6) + rnd.x; float t = fract(T); float cyc = floor(T); vec4 r2 = fract(rnd + cyc * vec4(.618, .383, .271, .147)); rnd = r2; vec3 pos = vec3(0.);
      ${o.path}
      float a1 = uTime * (1. + rnd.x * 2.) + rnd.y * 6.28, a2 = uTime * (.7 + rnd.z) + rnd.w * 6.28; mat3 R = mat3(cos(a1), 0., -sin(a1), 0., 1., 0., sin(a1), 0., cos(a1)) * mat3(1., 0., 0., 0., cos(a2), sin(a2), 0., -sin(a2), cos(a2));
      float k = smoothstep(0., .06, t) * smoothstep(1., .92, t) * smoothstep(1.2, 4., distance(pos, uEye)); p = R * p * k + pos; nrm = R * nrm; }`,
    ...(o.glow ? { finish: `col = s.albedo * ${o.glow.toFixed(2)};` } : {}) }), n);
  const id = new THREE.Matrix4(), c = o.colors.map((x) => new THREE.Color(x)); for (let i = 0; i < n; i++) { m.setMatrixAt(i, id); m.setColorAt(i, c[i % c.length]); } m.frustumCulled = false; return m;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** One hanging shoot with paired narrow leaves. Sways more towards its end. */
export function strand(g: Geo, R: () => number, top: THREE.Vector3, len: number, out: THREE.Vector3, colors: string[], leaf = .2, gap = .17) {
  const n = Math.max(3, Math.round(len / gap)), P: number[] = [], N: number[] = [], I: number[] = [], F: number[] = [], bow = .25 + R() * .35, tw = R() * 6.28;
  for (let i = 0; i < n; i++) {
    const t = i / n, y = top.y - len * t, o = bow * Math.sin(Math.min(1, t * 1.6) * Math.PI * .5), x = top.x + out.x * o + Math.sin(tw + t * 5) * .05, z = top.z + out.z * o + Math.cos(tw + t * 4) * .05, a0 = tw + i * 2.4, s = leaf * (.75 + R() * .5) * (1 - t * .35);
    for (const k of [0, Math.PI]) { const a = a0 + k, ca = Math.cos(a), sa = Math.sin(a), b = P.length / 3, w = s * .2, nx = ca * .45 + out.x * .7, nz = sa * .45 + out.z * .7, l = Math.hypot(nx, .6, nz); P.push(x, y, z, x + ca * s * .42 - sa * w, y - s * .5, z + sa * s * .42 + ca * w, x + ca * s * .42 + sa * w, y - s * .5, z + sa * s * .42 - ca * w, x + ca * s * .55, y - s * 1.15, z + sa * s * .55); for (let q = 0; q < 4; q++) { N.push(nx / l, .6 / l, nz / l); F.push(.3 + t * 2.6); } I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
  }
  g.with({ color: colors[(R() * colors.length) | 0], rough: .75, vary: .16, collide: false }, () => g.mesh(P, N, I, { flex: F }));
}
/** Clipped shrub: a dark heart under a skin of small leaves, some of them blossoms. Half axes a along x, h up, b along z. */
export function bush(g: Geo, R: () => number, a: number, h: number, b: number, leaf: string[], bloom: string[] = [], k = 1) {
  g.with({ color: '#3f5a34', rough: 1, flex: .1, vary: .05, collide: false }, () => g.mat4(new THREE.Matrix4().makeScale(a * .9, h * .92, b * .9), () => g.sphere(1, 0, 0, 0, 10)));
  const n = Math.round(150 * k * Math.sqrt((a * h + b * h + a * b) / 1.2)); for (let i = 0; i < n; i++) { const u = R() * .98, t = R() * 6.283, q = Math.sqrt(1 - u * u), nx = Math.cos(t) * q, nz = Math.sin(t) * q, wob = 1 + .1 * Math.sin(t * 5 + u * 4), x = nx * a * wob, y = u * h * wob, z = nz * b * wob, fl = bloom.length > 0 && R() < .3, s = (fl ? .075 : .1) * (.8 + R() * .5), r = R() * 6.283, e1 = V(-Math.sin(t), 0, Math.cos(t)), N0 = V(nx / a, u / h, nz / b).normalize(), e2 = V(0, 0, 0).crossVectors(N0, e1), A = e1.clone().multiplyScalar(Math.cos(r)).addScaledVector(e2, Math.sin(r)), B = V(0, 0, 0).crossVectors(N0, A), P: number[] = [], N: number[] = []; for (const [p, w] of [[-1, 0], [0, .55], [0, -.55], [1, 0]]) { const l = s * (fl ? 1 : 1.25), v = V(x, y, z).addScaledVector(A, p * l).addScaledVector(B, w * l * (fl ? 1.7 : 1)).addScaledVector(N0, .03 + Math.abs(p) * -.03 + R() * .03); P.push(v.x, v.y, v.z); N.push(N0.x, N0.y, N0.z); } g.with({ color: fl ? bloom[(R() * bloom.length) | 0] : leaf[(R() * leaf.length) | 0], flex: .35, vary: .16, rough: .7, collide: false }, () => g.mesh(P, N, [0, 2, 1, 1, 2, 3])); }
}
