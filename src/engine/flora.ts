import * as THREE from 'three';
import { Geo } from './geo';
import { inkMaterial, type InkOptions, type WorldShader } from './material';

/** Vertex sway driven by the `flex` paint channel. */
export const SWAY = /* glsl */ `{ vec3 wq = (M * vec4(p, 1.)).xyz; float g = texture(uNoise, vec3(wq.xz * .012 + uTime * .02, uTime * .01)).r; float fl = aMat.z * (.35 + g * 1.3);
  p += fl * vec3(sin(uTime * 1.7 + wq.x * .7 + wq.y * .5), .35 * sin(uTime * 2.3 + wq.z * .9), cos(uTime * 1.4 + wq.z * .7)) * .07; }`;
export const leafMaterial = (ws: WorldShader, o: InkOptions = {}) => inkMaterial(ws, { side: THREE.DoubleSide, vertex: SWAY, translucency: .75, grain: .35, hatch: .5, ...o });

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
  const m = new THREE.InstancedMesh(g.build(), inkMaterial(ws, { side: THREE.DoubleSide, solid: true, hatch: 0, grain: 0, translucency: o.glow ? 0 : .8, castShadow: false, uniforms: o.uniforms,
    vertex: `{ vec4 rnd = vec4(hash11(float(gl_InstanceID) + .5), hash11(float(gl_InstanceID) * 1.7 + 9.), hash11(float(gl_InstanceID) * 2.3 + 31.), hash11(float(gl_InstanceID) * 3.1 + 77.)); float T = uTime / ${o.period.toFixed(2)} * (.7 + rnd.w * .6) + rnd.x; float t = fract(T); float cyc = floor(T); vec4 r2 = fract(rnd + cyc * vec4(.618, .383, .271, .147)); rnd = r2; vec3 pos = vec3(0.);
      ${o.path}
      float a1 = uTime * (1. + rnd.x * 2.) + rnd.y * 6.28, a2 = uTime * (.7 + rnd.z) + rnd.w * 6.28; mat3 R = mat3(cos(a1), 0., -sin(a1), 0., 1., 0., sin(a1), 0., cos(a1)) * mat3(1., 0., 0., 0., cos(a2), sin(a2), 0., -sin(a2), cos(a2));
      float k = smoothstep(0., .06, t) * smoothstep(1., .92, t) * smoothstep(1.2, 4., distance(pos, uEye)); p = R * p * k + pos; nrm = R * nrm; }`,
    ...(o.glow ? { finish: `col = s.albedo * ${o.glow.toFixed(2)};` } : {}) }), n);
  const id = new THREE.Matrix4(), c = o.colors.map((x) => new THREE.Color(x)); for (let i = 0; i < n; i++) { m.setMatrixAt(i, id); m.setColorAt(i, c[i % c.length]); } m.frustumCulled = false; return m;
}
