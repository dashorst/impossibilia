import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { Collider, makeBvh, type Body, type Hit } from './collider';
import { lattice, sent } from './cells';
import { COMMON } from './glsl';
import type { WorldShader } from './material';
import { LAYER, type Pipeline } from './pipeline';
import { U } from './uniforms';
import type { Game } from './game';

/*
 * Tools for worlds that are a 3-torus: one cube of side L whose opposite faces are the same place.
 * Everything here is invariant under translation by L, so the walker can be carried back by a period and no pixel changes.
 */

const HF = (v: number) => THREE.DataUtils.toHalfFloat(Math.min(v, 6e4));
/** Image of p, under the lattice, that lies nearest to c. */
export const fold = (p: THREE.Vector3, c: THREE.Vector3, L: number, out = new THREE.Vector3()) => out.set(p.x - L * Math.round((p.x - c.x) / L), p.y - L * Math.round((p.y - c.y) / L), p.z - L * Math.round((p.z - c.z) / L));

const lo = new THREE.Vector3(), hi = new THREE.Vector3(), lo0 = new THREE.Vector3(), hi0 = new THREE.Vector3(), O = new THREE.Vector3(), end = new THREE.Vector3(), rayD = new THREE.Ray();
/** Collision for one cell, felt in all of them. Bodies repeat as well. */
export class TorusCollider extends Collider {
  private tile: MeshBVH; private box = new THREE.Box3();
  constructor(tris: Float32Array, readonly L: number) { super(); this.tile = makeBvh(tris); this.tile.getBoundingBox(this.box); }
  override cast(o: THREE.Vector3, d: THREE.Vector3, far: number): Hit | null {
    let best = this.images(this.tile, null, this.box, o, d, far);
    for (const b of this.bodies) { const box = BB.copy(b.bvh.getBoundingBox(TB)).applyMatrix4(b.matrix), h = this.images(b.bvh, b, box, o, d, best ? best.dist : far); if (h) best = h; }
    if (best && best.n.dot(d) > 0) { best.n.negate(); best.out = true; } return best;
  }
  /** A body that turns, turns round the copy of itself that is being ridden. */
  override carry(b: Body, p: THREE.Vector3) { const at = new THREE.Vector3().setFromMatrixPosition(b.prev), off = fold(p, at, this.L, new THREE.Vector3()).sub(p); return super.carry(b, p.add(off)).sub(off); }
  private images(bvh: MeshBVH, body: Body | null, box: THREE.Box3, o: THREE.Vector3, d: THREE.Vector3, far: number): Hit | null {
    const L = this.L; let best: Hit | null = null; end.copy(o).addScaledVector(d, far); lo.copy(o).min(end); hi.copy(o).max(end);
    lo0.set(Math.ceil((lo.x - box.max.x) / L - 1e-6), Math.ceil((lo.y - box.max.y) / L - 1e-6), Math.ceil((lo.z - box.max.z) / L - 1e-6)); hi0.set(Math.floor((hi.x - box.min.x) / L + 1e-6), Math.floor((hi.y - box.min.y) / L + 1e-6), Math.floor((hi.z - box.min.z) / L + 1e-6));
    for (let x = lo0.x; x <= hi0.x; x++) for (let y = lo0.y; y <= hi0.y; y++) for (let z = lo0.z; z <= hi0.z; z++) {
      O.set(o.x - x * L, o.y - y * L, o.z - z * L); rayD.origin.copy(O); rayD.direction.copy(d); if (body) { rayD.origin.applyMatrix4(body.inverse); rayD.direction.transformDirection(body.inverse); }
      const h = bvh.raycastFirst(rayD, THREE.DoubleSide, 0, best ? best.dist : far);
      if (h) { const n = h.face!.normal.clone(); if (body) n.transformDirection(body.matrix); best = { p: o.clone().addScaledVector(d, h.distance), n, dist: h.distance, body, out: false }; }
    }
    return best;
  }
}
const BB = new THREE.Box3(), TB = new THREE.Box3();

export interface Emitter { p: THREE.Vector3; c: THREE.Color; r: number; n?: THREE.Vector3; /** A lamp that is lit during play: how much of it arrives goes to this channel (0..3) of a volume of its own. */ ch?: number }
export interface Glow { fluence: THREE.Data3DTexture; toward: THREE.Data3DTexture; source: THREE.Data3DTexture; later: THREE.Data3DTexture | null }
/**
 * Light of any number of lamps, baked once into a periodic volume: how much arrives, from where, and what shines.
 * `n` must be a power of two. `solid` answers whether a point is inside matter; light is stopped by matter on the same grid.
 */
export function bakeGlow(L: number, n: number, solid: (x: number, y: number, z: number) => boolean, emitters: Emitter[], o: { bounce?: number; rounds?: number } = {}): Glow {
  const N3 = n * n * n, h = L / n, S = new Uint8Array(N3), F = new Float32Array(N3 * 3), D = new Float32Array(N3 * 3), E = new Float32Array(N3 * 3), m = n - 1, id = (x: number, y: number, z: number) => (x & m) + ((y & m) + (z & m) * n) * n;
  const later = emitters.some((e) => e.ch !== undefined) ? new Float32Array(N3 * 4) : null, n2 = n * n, UP = n * 64 + .5; // UP: rounds, and keeps the sum positive so that | 0 is a floor
  for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i++) S[i] = solid((x + .5) * h, (y + .5) * h, (z + .5) * h) ? 1 : 0;
  for (const e of emitters) {
    const gx = e.p.x / h - .5, gy = e.p.y / h - .5, gz = e.p.z / h - .5, R = e.r / h, r2 = e.r * e.r, cr = e.c.r, cg = e.c.g, cb = e.c.b, lum0 = (cr + cg + cb) / 3, ch = e.ch ?? -1;
    if (ch < 0) { const x0 = Math.floor(gx), y0 = Math.floor(gy), z0 = Math.floor(gz); for (let k = 0; k < 8; k++) { const a = k & 1, b = k >> 1 & 1, c = k >> 2, q = Math.abs(1 - a - (gx - x0)) * Math.abs(1 - b - (gy - y0)) * Math.abs(1 - c - (gz - z0)), i = id(x0 + a, y0 + b, z0 + c) * 3; E[i] += cr * q; E[i + 1] += cg * q; E[i + 2] += cb * q; } }
    for (let z = Math.ceil(gz - R); z <= gz + R; z++) for (let y = Math.ceil(gy - R); y <= gy + R; y++) for (let x = Math.ceil(gx - R); x <= gx + R; x++) {
      const ux = x - gx, uy = y - gy, uz = z - gz, dx = ux * h, dy = uy * h, dz = uz * h, d2 = dx * dx + dy * dy + dz * dz; if (d2 > r2) continue; const i = id(x, y, z); if (S[i]) continue;
      const d = Math.sqrt(d2) + 1e-4; let k = 1 - d2 / r2; k = k * k / (d2 * .35 + .6); if (e.n) k *= Math.max(0, .25 + .75 * (dx * e.n.x + dy * e.n.y + dz * e.n.z) / d); if (k < 1e-4) continue;
      const steps = Math.ceil(d / h * 1.3); let open = true; for (let s = Math.max(1, Math.ceil(h * 1.1 * steps / d)); s < steps; s++) { const t = s / steps; if (S[(((gx + ux * t + UP) | 0) & m) + (((gy + uy * t + UP) | 0) & m) * n + (((gz + uz * t + UP) | 0) & m) * n2]) { open = false; break; } } if (!open) continue;
      if (ch >= 0) { later![i * 4 + ch] += k; continue; }
      const lum = lum0 * k, j = i * 3; F[j] += cr * k; F[j + 1] += cg * k; F[j + 2] += cb * k; D[j] -= dx / d * lum; D[j + 1] -= dy / d * lum; D[j + 2] -= dz / d * lum;
    }
  }
  // light handed on from air to air a few times: soft fill that carries the colour of its street
  const bounce = o.bounce ?? .5; let A = new Float32Array(N3 * 3), B = new Float32Array(N3 * 3);
  const near = new Int32Array(N3 * 6), air: number[] = []; for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i++) { near[i * 6] = id(x + 1, y, z); near[i * 6 + 1] = id(x - 1, y, z); near[i * 6 + 2] = id(x, y + 1, z); near[i * 6 + 3] = id(x, y - 1, z); near[i * 6 + 4] = id(x, y, z + 1); near[i * 6 + 5] = id(x, y, z - 1); if (!S[i]) air.push(i); }
  { // a wall hands back .6 of what its air had; air hands on what it had and a little of what the lamps gave it
    const from = new Int32Array(air.length * 6), keep = new Float32Array(air.length); air.forEach((i, a) => { let walls = 0; for (let j = 0; j < 6; j++) { const q = near[i * 6 + j]; if (S[q]) { walls++; from[a * 6 + j] = N3 * 3; } else from[a * 6 + j] = q * 3; } keep[a] = walls * .6; });
    const G = new Float32Array(N3 * 3 + 3), k = .97 / 6; for (let it = 0; it < (o.rounds ?? 10); it++) { for (let i = 0; i < N3 * 3; i++) G[i] = A[i] + F[i] * .12; for (let a = 0, f = 0; a < air.length; a++, f += 6) { const i = air[a] * 3, w = keep[a], q0 = from[f], q1 = from[f + 1], q2 = from[f + 2], q3 = from[f + 3], q4 = from[f + 4], q5 = from[f + 5]; B[i] = (G[q0] + G[q1] + G[q2] + G[q3] + G[q4] + G[q5] + A[i] * w) * k; B[i + 1] = (G[q0 + 1] + G[q1 + 1] + G[q2 + 1] + G[q3 + 1] + G[q4 + 1] + G[q5 + 1] + A[i + 1] * w) * k; B[i + 2] = (G[q0 + 2] + G[q1 + 2] + G[q2 + 2] + G[q3 + 2] + G[q4 + 2] + G[q5 + 2] + A[i + 2] * w) * k; } [A, B] = [B, A]; } }
  for (let i = 0; i < N3 * 3; i++) F[i] += A[i] * bounce;
  // matter borrows the light of the air beside it, so that interpolation never pulls darkness out of a wall
  const T = S.slice(); for (let it = 0; it < 3; it++) { const T2 = T.slice(); for (let i = 0; i < N3; i++) { if (!T[i]) continue; let k = 0, f0 = 0, f1 = 0, f2 = 0, d0 = 0, d1 = 0, d2 = 0; const l = [0, 0, 0, 0]; for (let j = 0; j < 6; j++) { const q = near[i * 6 + j]; if (T[q]) continue; k++; f0 += F[q * 3]; f1 += F[q * 3 + 1]; f2 += F[q * 3 + 2]; d0 += D[q * 3]; d1 += D[q * 3 + 1]; d2 += D[q * 3 + 2]; if (later) for (let c = 0; c < 4; c++) l[c] += later[q * 4 + c]; } if (k) { F[i * 3] = f0 / k; F[i * 3 + 1] = f1 / k; F[i * 3 + 2] = f2 / k; D[i * 3] = d0 / k; D[i * 3 + 1] = d1 / k; D[i * 3 + 2] = d2 / k; if (later) for (let c = 0; c < 4; c++) later[i * 4 + c] = l[c] / k; T2[i] = 0; } } T.set(T2); }
  const tex = (f: (i: number, o: Uint16Array) => void) => { const d = new Uint16Array(N3 * 4); for (let i = 0; i < N3; i++) f(i, d); const t = new THREE.Data3DTexture(d, n, n, n); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.needsUpdate = true; return t; }, one = HF(1), hf = (v: number) => v === 0 ? 0 : HF(v);
  return {
    fluence: tex((i, d) => { d[i * 4] = hf(F[i * 3]); d[i * 4 + 1] = hf(F[i * 3 + 1]); d[i * 4 + 2] = hf(F[i * 3 + 2]); d[i * 4 + 3] = S[i] ? one : 0; }),
    toward: tex((i, d) => { const l = Math.max(1e-4, (F[i * 3] + F[i * 3 + 1] + F[i * 3 + 2]) / 3); d[i * 4] = hf(D[i * 3] / l); d[i * 4 + 1] = hf(D[i * 3 + 1] / l); d[i * 4 + 2] = hf(D[i * 3 + 2] / l); d[i * 4 + 3] = one; }),
    source: tex((i, d) => { d[i * 4] = hf(E[i * 3]); d[i * 4 + 1] = hf(E[i * 3 + 1]); d[i * 4 + 2] = hf(E[i * 3 + 2]); d[i * 4 + 3] = one; }),
    later: later ? tex((i, d) => { for (let c = 0; c < 4; c++) d[i * 4 + c] = hf(later[i * 4 + c]); }) : null,
  };
}

export interface EndlessUniforms { uGlow: THREE.IUniform; uToward: THREE.IUniform; uSource: THREE.IUniform; uCell: { value: THREE.Vector4 }; uAir: { value: THREE.Vector4 }; uClip: { value: THREE.Vector4 }; uWalkAt: { value: THREE.Vector3 }; uUp: { value: THREE.Vector3 } }
/** uCell: 1/L, L, normal offset, gain. uAir: haze strength, reach, distance between the pieces of a cut-away (0 for a single one), how far the others have come up. uClip: centre and half size of what is drawn, 0 for all. */
export const endlessUniforms = (L: number, o: { offset?: number; gain?: number; haze?: number; reach?: number } = {}): EndlessUniforms => ({ uGlow: { value: null }, uToward: { value: null }, uSource: { value: null }, uCell: { value: new THREE.Vector4(1 / L, L, o.offset ?? .4, o.gain ?? 1) }, uAir: { value: new THREE.Vector4(o.haze ?? .02, o.reach ?? 60, 0, 0) }, uClip: { value: new THREE.Vector4() }, uWalkAt: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3(0, 1, 0) } });

/** Goes in front of the sky source of the world, so that every material and pass can use it. */
export const ENDLESS = /* glsl */ `
uniform highp sampler3D uGlow, uToward, uSource; uniform vec4 uCell, uAir, uClip; uniform vec3 uWalkAt, uUp;
float gCut = 0.;
vec3 home(vec3 v){ return v - uCell.y * floor(v * uCell.x + .5); }
/** From the middle of the piece that p belongs to. */
vec3 pieceAt(vec3 p){ vec3 q = p - uClip.xyz; return uAir.z > 0. ? q - uAir.z * floor(q / uAir.z + .5) : q; }
/** How much of another piece is there: 0 for those between the eye and the middle one, 1 for those well behind it. */
float pieceShown(vec3 mid){ vec3 a = uClip.xyz - uEye; return uAir.w * smoothstep(1.12, 1.7, dot(mid - uEye, a) / dot(a, a)); }
/** Blurred reflection: walk through the glowing air until matter closes the way. */
vec3 glowTrace(vec3 p, vec3 d, float j){ vec3 c = vec3(0.); float T = 1., t = .5 + j * .4;
  for (int i = 0; i < 10; i++) { vec3 q = (p + d * t) * uCell.x; float o = texture(uGlow, q).a; c += T * texture(uSource, q).rgb * (.5 + t * .12); T *= 1. - smoothstep(.35, .8, o); if (T < .05) break; t *= 1.36; }
  return c * uCell.w; }
/** Light standing in the air between the eye and a point. */
vec3 airGlow(vec3 e, vec3 v, float dist, float j){ float D = min(dist, uAir.y); vec3 a = vec3(0.); for (int i = 0; i < 6; i++) { float t = (float(i) + j) / 6.; a += texture(uGlow, (e + v * D * t) * uCell.x).rgb * exp(-t * D * uFog.x); } return a * D / 6. * uAir.x * uCell.w; }
`;
export const ENDLESS_LIGHT = /* glsl */ `
{ vec3 gp = (vW + N * uCell.z) * uCell.x; vec3 gf = texture(uGlow, gp).rgb * uCell.w, gd = texture(uToward, gp).xyz; float gl = length(gd) + 1e-4;
  float blob = 1. - .62 * exp(-pow(length(home(vW - uWalkAt)) / .42, 2.)); light *= blob; gf *= blob;
  light += gf * max(.36 + .95 * dot(N, gd), .06) * s.ao;
  light += gf * s.trans * max(0., -dot(N, gd)) * .8;
  vec3 gH = normalize(V + gd / gl); spec += gf * gl * F0 * min(ggx(sat(dot(N, gH)), max(s.rough, .16)), 9.) * sat(dot(N, gd / gl)) * .5;
  // the lamps of the other walkers
  if (uLampN > 0) { vec3 l = uLampPos[0].xyz - vW, c = home(l); if (dot(l - c, l - c) > 1.) { float d2 = dot(c, c), R = uLampPos[0].w; if (d2 < R * R) { float w = sat(1. - d2 / (R * R)); light += uLampCol[0] * w * w / (d2 * .35 + .6) * sat(dot(N, c / sqrt(d2 + 1e-3)) * .8 + .2); } } } }`;
/** The other pieces lie in the haze, deeper the further they are. */
export const OTHERS_AIR = `if (uAir.z > 0.) { vec3 mid = vW - pieceAt(vW), a = uClip.xyz - uEye; if (distance(mid, uClip.xyz) > 1.) col = mix(col, mix(uFogColor, skyBase(-V), .55), 1. - .62 * exp(-max(length(mid - uEye) / length(a) - 1.4, 0.) * .85)); }`;
export const ENDLESS_AIR = `if (gCut < .5) col += airGlow(uEye, -V, dist, dith);`;

/** Draws a group again under every given image, one draw call per part. Mirror images live in a mesh of their own. */
export class Echo {
  private parts: { src: THREE.Mesh; to: THREE.InstancedMesh }[] = []; private images: THREE.Matrix4[]; private flip: THREE.Matrix4 | null; private c = new THREE.Vector3(); private f = new THREE.Frustum(); private pm = new THREE.Matrix4(); private sp = new THREE.Sphere(); private m = new THREE.Matrix4();
  constructor(readonly root: THREE.Object3D, images: THREE.Matrix4[], scene: THREE.Object3D, private radius = 1.6, flip: THREE.Matrix4 | null = null) {
    this.images = images; this.flip = flip; root.traverse((o) => { const src = o as THREE.Mesh; if (!src.isMesh || (src as THREE.InstancedMesh).isInstancedMesh) return; const to = new THREE.InstancedMesh(src.geometry, src.material, images.length); to.frustumCulled = false; to.userData.roams = root.userData.roams; if (flip) { to.matrixAutoUpdate = false; to.matrix.copy(flip); to.matrixWorld.copy(flip); } scene.add(to); this.parts.push({ src, to }); });
  }
  /** `at` is where the original stands. Only images in view and nearer than `far` are drawn. */
  update(cam: THREE.PerspectiveCamera, at: THREE.Vector3, far = 160, keep?: (m: THREE.Matrix4) => boolean) {
    this.root.updateMatrixWorld(true); this.f.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); let n = 0;
    for (const M of this.images) { this.c.copy(at).applyMatrix4(M); if (this.flip) this.c.applyMatrix4(this.flip); this.sp.set(this.c, this.radius); if (this.c.distanceTo(cam.position) > far || !this.f.intersectsSphere(this.sp) || (keep && !keep(M))) continue; for (const p of this.parts) p.to.setMatrixAt(n, this.m.multiplyMatrices(M, p.src.matrixWorld)); n++; }
    for (const p of this.parts) sent(p.to, n);
  }
}

/** Keeps the walker in the home cell and counts how often, and which way, they went round the world. */
export class Torus {
  readonly turns = new THREE.Vector3(); private M = new THREE.Matrix4();
  constructor(readonly L: number) {}
  wrap(g: Game) {
    const p = g.walker.pos, L = this.L, x = Math.round(p.x / L), y = Math.round(p.y / L), z = Math.round(p.z / L);
    const over = Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) > L / 2 + .05; if (!over || (!x && !y && !z)) return null;
    this.turns.x += x; this.turns.y += y; this.turns.z += z; this.M.makeTranslation(-x * L, -y * L, -z * L); return this.M;
  }
  /** Where the walker would be had the world never been closed. */
  far(p: THREE.Vector3, out = new THREE.Vector3()) { return out.copy(p).addScaledVector(this.turns, this.L); }
}

/** Zoomed out, the camera would sit inside the world. It then looks at a cut through it, and at last at one finite piece. */
export function section(g: Game, u: EndlessUniforms, o: { from: number; size: number; depth: number; /** How far before the walker the cut begins. */ front?: number; /** Over how many metres it comes in, 7 unless walls hold the eye back until just before `from`. */ over?: number }) {
  const { orbit, walker } = g, D = orbit.dist, ov = orbit.overview, cam = orbit.cam, over = o.over ?? 7, k = THREE.MathUtils.smoothstep(D, o.from, o.from + over);
  if (k > 0) { cam.near = Math.max(cam.near, (D - THREE.MathUtils.lerp(o.front ?? 8, o.depth, Math.max(ov, THREE.MathUtils.smoothstep(D, o.from + over, 60)))) * k); cam.updateProjectionMatrix(); }
  u.uClip.value.set(orbit.target.x, orbit.target.y, orbit.target.z, ov > .02 ? o.size + (1 - ov) ** 2 * 190 : 0); u.uWalkAt.value.copy(walker.pos); u.uUp.value.copy(walker.up); return k;
}

/** The same finite piece again and again behind the one in the middle, on a lattice of its own with `gap` cells to a step. */
export class Others {
  private parts: { m: THREE.InstancedMesh; box: THREE.Box3 }[]; private at: THREE.Vector3[] = []; private seen: THREE.Vector3[] = []; private b = new THREE.Box3(); private cut = new THREE.Box3(); private t = new THREE.Vector3(); private M = new THREE.Matrix4(); private f = new THREE.Frustum(); private s = new THREE.Sphere();
  constructor(parts: { geometry: THREE.BufferGeometry; material: THREE.Material }[], private L: number, private u: EndlessUniforms, private gap: number, reach: number, scene: THREE.Object3D, private round = false) {
    const n = reach; for (let x = -n; x <= n; x++) for (let y = -n; y <= n; y++) for (let z = -n; z <= n; z++) if (x || y || z) this.at.push(new THREE.Vector3(x, y, z).multiplyScalar(L * gap));
    this.parts = parts.map((p) => { p.geometry.computeBoundingBox(); const m = new THREE.InstancedMesh(p.geometry, p.material, 640); m.frustumCulled = false; m.count = 0; scene.add(m); return { m, box: p.geometry.boundingBox! }; });
  }
  /** They come up while the cut closes around one piece, from half size `from` down to `to`. */
  update(cam: THREE.PerspectiveCamera, from: number, to: number, far: number) {
    const { L, u, t } = this, c = u.uClip.value, w = c.w, on = w > 0 && w < from; u.uAir.value.w = on ? THREE.MathUtils.smoothstep((from - w) / (from - to), 0, 1) : 0; u.uAir.value.z = on ? L * this.gap : 0; for (const p of this.parts) { p.m.count = 0; p.m.visible = on; } if (!on) return;
    this.f.setFromProjectionMatrix(this.M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const ax = c.x - cam.position.x, ay = c.y - cam.position.y, az = c.z - cam.position.z, a2 = ax * ax + ay * ay + az * az; this.seen.length = 0;
    for (const o of this.at) { this.s.center.set(c.x + o.x, c.y + o.y, c.z + o.z); this.s.radius = w * 1.74; const along = 1 + (o.x * ax + o.y * ay + o.z * az) / a2; if (along > 1.12 && this.s.center.distanceTo(cam.position) < far && this.f.intersectsSphere(this.s)) this.seen.push(o); }
    this.cut.min.set(c.x - w, c.y - w, c.z - w); this.cut.max.set(c.x + w, c.y + w, c.z + w); this.s.center.set(c.x, c.y, c.z); this.s.radius = w; const x0 = Math.round(c.x / L), y0 = Math.round(c.y / L), z0 = Math.round(c.z / L);
    for (const p of this.parts) { let n = 0; for (let x = x0 - 2; x <= x0 + 2; x++) for (let y = y0 - 2; y <= y0 + 2; y++) for (let z = z0 - 2; z <= z0 + 2; z++) { t.set(x * L, y * L, z * L); this.b.copy(p.box).translate(t); if (this.round ? !this.b.intersectsSphere(this.s) : !this.cut.intersectsBox(this.b)) continue; for (const o of this.seen) if (n < 640) p.m.setMatrixAt(n++, this.M.makeTranslation(t.x + o.x, t.y + o.y, t.z + o.z)); } sent(p.m, n); }
  }
}

/** Thin sheet of water over a floor: sharp reflections of what is on screen, soft ones of what is not. Additive, clear stage. */
export function wetMaterial(ws: WorldShader, pipe: Pipeline, o: { mask: string; ripple?: string; strength?: number; uniforms?: Record<string, THREE.IUniform> }) {
  const pu = pipe.passUniforms;
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    uniforms: { ...U, ...(ws.uniforms ?? {}), ...(o.uniforms ?? {}), tColor: pu.tColor, tDepth: pu.tDepth, uProj: pu.uProj, uNearFar: pu.uNearFar },
    vertexShader: `${COMMON} out vec3 vW; out vec3 vN; out vec3 vP; void main(){ mat4 M = modelMatrix;
      #ifdef USE_INSTANCING
        M = M * instanceMatrix;
      #endif
      vP = position; vec4 w = M * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(M) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${COMMON}${ws.sky}
      in vec3 vW; in vec3 vN; in vec3 vP; layout(location=0) out vec4 o; uniform sampler2D tColor, tDepth; uniform mat4 uProj; uniform vec2 uNearFar;
      float lz(float d){ float z = d * 2. - 1.; return 2. * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x)); }
      void main(){ vec3 V = uEye - vW; float dist = max(length(V), 1e-4); V /= dist; vec3 G = normalize(vN); if (dot(G, V) < 0.) discard; vec3 N = G; float wet = 0.; vec3 tint = vec3(1.);
        ${o.mask}
        if (wet < .004) discard;
        ${o.ripple ?? ''}
        N = normalize(N); vec3 R = reflect(-V, N); float up = dot(R, G); if (up < .02) R = normalize(R + G * (.04 - up)); float j = ign(gl_FragCoord.xy);
        vec3 refl = glowTrace(vW + G * .2, R, j) * .55 + airGlow(vW + G * .2, R, 30., j) + skyBase(R) * .12;
        vec3 rv = (viewMatrix * vec4(R, 0.)).xyz, vp = (viewMatrix * vec4(vW, 1.)).xyz; float st = .1 + dist * .022; vec3 q = vp + rv * st * j;
        for (int i = 0; i < 22; i++) { q += rv * st; st *= 1.2; vec4 c = uProj * vec4(q, 1.); vec2 s = c.xy / c.w * .5 + .5; if (c.w < 0. || any(lessThan(s, vec2(0.))) || any(greaterThan(s, vec2(1.)))) break; float z0 = lz(textureLod(tDepth, s, 0.).r), dz = -q.z - z0; if (dz > 0. && dz < st * 1.7 + .1 && z0 < uNearFar.y * .5) { vec2 ed = smoothstep(vec2(0.), vec2(.1), s) * smoothstep(vec2(1.), vec2(.9), s); refl = mix(refl, min(textureLod(tColor, s, 0.).rgb, vec3(14.)), ed.x * ed.y); break; } }
        float fr = .04 + .96 * pw(1. - max(dot(N, V), 0.), 4.); float k = wet * fr * ${(o.strength ?? 1).toFixed(2)}; k *= exp(-dist * uFog.x); o = vec4(refl * tint * k, 1. - k * .6); }`,
  });
}
export const onClear = <T extends THREE.Object3D>(m: T): T => { m.layers.set(LAYER.clear); return m; };

/**
 * Cuts a cell's mesh into n x n x n blocks, by the middle of each triangle, so that every block can be culled on its own.
 * With `over`, a block also takes the triangles that far past its border, so that no gap opens beside a block drawn in another detail.
 */
export function blocks(g: THREE.BufferGeometry, L: number, n: number, over = 0): THREE.BufferGeometry[] {
  const P = g.getAttribute('position').array, I = g.index!.array, B = L / n, lists: number[][] = Array.from({ length: n ** 3 }, () => []), moves = over ? [-1, 0, 1] : [0];
  // a corner is its number times 27, plus the image it is taken from
  const hits = [new Int32Array(8), new Int32Array(8), new Int32Array(8)], range = (x: number, o: Int32Array) => { let c = 0; for (const m of moves) for (let b = 0; b < n; b++) { const y = x + m * L + L / 2 - b * B; if (over ? y > -over && y < B + over : (y >= 0 || b === 0) && (y < B || b === n - 1)) { o[c++] = b; o[c++] = m + 1; } } return c; };
  for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, X = range((P[a] + P[b] + P[c]) / 3, hits[0]), Y = range((P[a + 1] + P[b + 1] + P[c + 1]) / 3, hits[1]), Z = range((P[a + 2] + P[b + 2] + P[c + 2]) / 3, hits[2]); for (let x = 0; x < X; x += 2) for (let y = 0; y < Y; y += 2) for (let z = 0; z < Z; z += 2) lists[hits[0][x] + (hits[1][y] + hits[2][z] * n) * n].push(I[i] * 27 + hits[0][x + 1] + hits[1][y + 1] * 3 + hits[2][z + 1] * 9, I[i + 1] * 27 + hits[0][x + 1] + hits[1][y + 1] * 3 + hits[2][z + 1] * 9, I[i + 2] * 27 + hits[0][x + 1] + hits[1][y + 1] * 3 + hits[2][z + 1] * 9); }
  const at = new Int32Array(P.length / 3 * (over ? 27 : 1));
  return lists.map((list) => { const src: number[] = [], idx = new Uint32Array(list.length), o = new THREE.BufferGeometry(); at.fill(-1); list.forEach((key, i) => { const q = over ? key : (key - 13) / 27; let j = at[q]; if (j < 0) { at[q] = j = src.length; src.push(key); } idx[i] = j; });
    for (const name of Object.keys(g.attributes)) { const a = g.getAttribute(name) as THREE.BufferAttribute, w = a.itemSize, A = a.array, d = new Float32Array(src.length * w); for (let j = 0, e = 0; j < src.length; j++) { const v = Math.floor(src[j] / 27) * w; for (let k = 0; k < w; k++) d[e++] = A[v + k]; } if (name === 'position' && over) for (let j = 0; j < src.length; j++) { const s = src[j] % 27; d[j * 3] += (s % 3 - 1) * L; d[j * 3 + 1] += (Math.floor(s / 3) % 3 - 1) * L; d[j * 3 + 2] += (Math.floor(s / 9) - 1) * L; } o.setAttribute(name, new THREE.BufferAttribute(d, w)); }
    o.setIndex(new THREE.BufferAttribute(src.length > 65535 ? idx : new Uint16Array(idx), 1)); o.computeBoundingBox(); o.computeBoundingSphere(); return o; });
}

/** One kind of small moving thing, any number of them, each drawn at every image of it near the eye. Call `begin`, `add` for each, `end`, every frame. */
export class Swarm {
  readonly mesh: THREE.InstancedMesh; private n = 0; private eye = new THREE.Vector3(); private far = 0; private keep: ((p: THREE.Vector3) => boolean) | null = null; private m = new THREE.Matrix4(); private p = new THREE.Vector3(); private q = new THREE.Vector3();
  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, private max: number, private L: number, scene: THREE.Object3D) { this.mesh = new THREE.InstancedMesh(geometry, material, max); this.mesh.frustumCulled = false; this.mesh.setColorAt(0, WHITE); scene.add(this.mesh); }
  /** `keep` says what a cut-away view still shows; with it, distance no longer counts. */
  begin(eye: THREE.Vector3, far: number, keep: ((p: THREE.Vector3) => boolean) | null = null) { this.n = 0; this.eye.copy(eye); this.far = far; this.keep = keep; return this; }
  add(M: THREE.Matrix4, color: THREE.Color = WHITE) {
    fold(this.p.setFromMatrixPosition(M), this.eye, this.L, this.p); const L = this.L, r = this.keep ? 1 : this.far > L / 2 ? 1 : 0;
    for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) for (let z = -r; z <= r; z++) { this.q.set(this.p.x + x * L, this.p.y + y * L, this.p.z + z * L); if (this.keep ? !this.keep(this.q) : this.q.distanceToSquared(this.eye) > this.far * this.far) continue; if (this.n >= this.max) return; this.mesh.setMatrixAt(this.n, this.m.copy(M).setPosition(this.q)); this.mesh.setColorAt(this.n++, color); }
  }
  end() { sent(this.mesh, this.n); }
}
const WHITE = new THREE.Color(1, 1, 1);

/** Something at p as it is seen in a world that is a 3-torus: the copy nearest to the walker first, and those in the cubes around it. */
export function everywhere(p: THREE.Vector3, L: number) { const off = lattice(L, 1).map((m) => new THREE.Vector3().setFromMatrixPosition(m)).sort((a, b) => a.lengthSq() - b.lengthSq()), all = off.map(() => new THREE.Matrix4()), by = new THREE.Vector3(); return (g: Game) => { fold(p, g.walker.pos, L, by).sub(p); all.forEach((m, i) => m.makeTranslation(by.x + off[i].x, by.y + off[i].y, by.z + off[i].z)); return all; }; }
