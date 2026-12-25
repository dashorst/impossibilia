import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Geo } from '../../engine/geo';
import { LAYER } from '../../engine/pipeline';

/*
 * The street is a logarithmic spiral round the origin. Its coordinate x runs outward in the metres of whoever lives there: at x the
 * town has size sigma(x) = exp(B x / R0), and z runs across the street, positive away from the centre. After LEN metres the town is
 * four times as large and turned a quarter: that map, G, is the one symmetry of the world. Everything is built once for 0 <= x < LEN.
 */
export const R0 = 50, TURN = 2.5 * Math.PI, RATIO = 4, B = Math.log(RATIO) / TURN, LEN = R0 * TURN, ROUND = Math.exp(2 * Math.PI * B);
const TILT = Math.atan(B);
export const sigma = (x: number) => Math.exp(B * x / R0);
export const G = (n: number) => new THREE.Matrix4().makeRotationY(n * TURN).scale(new THREE.Vector3().setScalar(RATIO ** n));
/** Frame of the town at x: X outward along the street, Y up, Z away from the centre, scaled. */
export const frame = (x: number) => { const t = x / R0, s = sigma(x); return new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(t) * R0 * s, 0, -Math.sin(t) * R0 * s), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), t + Math.PI / 2 - TILT), new THREE.Vector3(s, s, s)); };
export const at = (x: number, z: number, y = 0, out = new THREE.Vector3()) => out.set(0, y, z).applyMatrix4(frame(x));
export const outward = (x: number) => new THREE.Vector3(0, 0, 1).transformDirection(frame(x));
/** Middle of the water between two turns, as a radius at size 1. */
const SHORE = Math.sqrt((R0 + 15) * (R0 - 13.5) * ROUND) / ROUND;
/** The turn of the spiral a point belongs to, as an unwrapped angle. */
export const angleOf = (p: THREE.Vector3) => { const f = Math.atan2(-p.z, p.x), m = Math.floor((Math.log(Math.hypot(p.x, p.z) / SHORE) - B * f) / (2 * Math.PI * B)); return f + m * 2 * Math.PI; };

export const LODS = 3, SECTORS = 10, STEP = LEN / SECTORS;
/** One period of the town, cut along the street and kept in three levels of detail. */
export class Period {
  readonly stone: Geo[][]; readonly leaf: Geo[][];
  /** What reaches out of its sector, like the sea bed and the pier: whole pieces that are kept or left out on their own. One Geo per level of detail. */
  readonly wide: Geo[][] = [];
  constructor() { const mk = (k: number) => Array.from({ length: SECTORS }, (_, s) => Array.from({ length: LODS }, (_, l) => { const g = new Geo(k + s * 7 + l); g.paint({ collide: l === 0 }); return g; })); this.stone = mk(100); this.leaf = mk(900); }
  private sector(x: number) { return Math.min(SECTORS - 1, Math.max(0, Math.floor((((x % LEN) + LEN) % LEN) / STEP))); }
  private run(set: Geo[][], x: number, coarsest: number, f: (g: Geo, lod: number) => void) { x = ((x % LEN) + LEN) % LEN; const s = this.sector(x), m = frame(x); for (let l = 0; l <= coarsest; l++) { const g = set[s][l]; g.mat4(m, () => g.with({}, () => f(g, l))); } }
  /** Build something rigid at x; `coarsest` is the last level of detail it still appears in. */
  put(x: number, coarsest: number, f: (g: Geo, lod: number) => void) { this.run(this.stone, x, coarsest, f); }
  /** Build something rigid at x that reaches far across the street, in three levels of detail. */
  span(x: number, f: (g: Geo, lod: number) => void) { const m = frame(x); this.wide.push(Array.from({ length: LODS }, (_, l) => { const g = new Geo(500 + l); g.paint({ collide: l === 0 }); g.mat4(m, () => f(g, l)); return g; })); }
  /** Like `put`, for leaves. Seen from far they become part of the stone, which saves a draw. */
  plant(x: number, coarsest: number, f: (g: Geo, lod: number) => void) { this.run(this.leaf, x, Math.min(1, coarsest), f); if (coarsest > 1) this.run(this.stone, x, 2, (g, l) => { if (l === 2) f(g, l); }); }
  /** Sweep a profile of [z, y] along the street. Its visible side is on the left when z grows over the top. */
  sweep(x0: number, x1: number, prof: (x: number) => [number, number][], color: THREE.ColorRepresentation, o: { step?: number; coarsest?: number; ground?: boolean; /** Everything into this one mesh, whatever the sector. */ into?: Geo } = {}) {
    const step = o.step ?? 2, p = new THREE.Vector3(); for (let a = x0; a < x1 - 1e-6;) {
      const sEnd = (Math.floor(a / STEP + 1e-6) + 1) * STEP, b = Math.min(x1, sEnd), s = this.sector((a + b) / 2);
      for (let l = 0; l <= (o.into ? 0 : o.coarsest ?? LODS - 1); l++) {
        const to = o.into ?? this.stone[s][l], n = Math.max(1, Math.ceil((b - a) / (step * (1 + l * 1.5)))), P: number[] = [], N: number[] = [], I: number[] = [], rows = Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), m = prof(a).length;
        for (let q = 0; q < m - 1; q++) { const o0 = P.length / 3; rows.forEach((x, i) => { const pr = prof(x), F = frame(x), z0 = pr[q], z1 = pr[q + 1], l2 = Math.hypot(z1[0] - z0[0], z1[1] - z0[1]) || 1, nn = new THREE.Vector3(0, (z1[0] - z0[0]) / l2, -(z1[1] - z0[1]) / l2).transformDirection(F); for (const e of [z0, z1]) { p.set(0, e[1], e[0]).applyMatrix4(F); P.push(p.x, p.y, p.z); N.push(nn.x, nn.y, nn.z); } if (i < n) { const k = o0 + i * 2; I.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } }); }
        to.with({ color, vary: .02, pattern: o.ground === false ? 0 : -1 }, () => to.mesh(P, N, I));
      } a = b;
    }
  }
  private guards = new Geo(1);
  /** Something at x that stops the walker and that nobody sees: the eye takes no notice of it. */
  guard(x: number, f: (g: Geo) => void) { this.guards.mat4(frame(x), () => f(this.guards)); }
  get unseen() { return this.guards.cpos; }
  collision() { return [...this.stone, ...this.wide].flatMap((s) => s[0].cpos); }
}

/** Instanced copies of every sector under the powers of G. The level of detail depends on distance measured in the copy's own metres. */
export class Copies {
  readonly meshes: THREE.InstancedMesh[] = []; private items: { line: THREE.Vector3[]; r: number; s: number; lods: THREE.InstancedMesh[][]; cast: THREE.Mesh[][] }[]; private fr = new THREE.Frustum(); private pm = new THREE.Matrix4(); private sp = new THREE.Sphere(); readonly powers: { n: number; m: THREE.Matrix4; s: number }[];
  constructor(scene: THREE.Scene, p: Period, stone: THREE.Material, leaf: THREE.Material, lo: number, hi: number) {
    this.powers = Array.from({ length: hi - lo + 1 }, (_, i) => ({ n: lo + i, m: G(lo + i), s: RATIO ** (lo + i) }));
    const mk = (g: Geo, m: THREE.Material) => { const o = new THREE.InstancedMesh(g.build(), m, this.powers.length); o.userData.noShadow = true; o.frustumCulled = false; o.count = 0; scene.add(o); this.meshes.push(o); return o; };
    this.items = p.stone.map((lods, s) => { const ms = lods.map((g, l) => [mk(g, stone), ...(p.leaf[s][l].empty ? [] : [mk(p.leaf[s][l], leaf)])]);
      // shadows come from plain meshes of their own, one step coarser and with the leaves in the same mesh, which the renderer can leave out per cascade
      const solid = [1, 2].map((l) => ms[l].length > 1 ? mergeGeometries(ms[l].map((m) => m.geometry)) : ms[l][0].geometry), cast = this.powers.map((q) => solid.map((geo) => { const o = new THREE.Mesh(geo, leaf); o.matrixAutoUpdate = false; o.matrix.copy(q.m); o.layers.set(LAYER.shadow); o.visible = false; scene.add(o); return o; }));
      const k = sigma((s + .5) * STEP); return { line: Array.from({ length: 5 }, (_, i) => at((s + (i + .5) / 5) * STEP, 0, 3)), r: 21 * k, s: k, lods: ms, cast }; });
    for (const w of p.wide) { const lods = w.map((g) => [mk(g, stone)]), b = lods[0][0].geometry.boundingSphere!, k = sigma(((angleOf(b.center) * R0) % LEN + LEN) % LEN), solid = w.length > 1 ? this.powers.map((q) => [1, 2].map((l) => { const o = new THREE.Mesh(lods[l][0].geometry, leaf); o.matrixAutoUpdate = false; o.matrix.copy(q.m); o.layers.set(LAYER.shadow); o.visible = false; scene.add(o); return o; })) : this.powers.map(() => []); this.items.push({ line: [b.center.clone()], r: b.radius, s: k, lods, cast: solid }); }
  }
  cull(cam: THREE.PerspectiveCamera, near: [number, number], lens = 1) {
    this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const m of this.meshes) m.count = 0;
    for (const it of this.items) for (const [i, p] of this.powers.entries()) {
      let d = Infinity, seen = false; for (const c of it.line) { this.sp.center.copy(c).applyMatrix4(p.m); this.sp.radius = it.r * p.s; d = Math.min(d, this.sp.center.distanceTo(cam.position)); seen ||= this.fr.intersectsSphere(this.sp); }
      d = Math.max(0, d / (it.s * p.s) - 14); it.cast[i].forEach((m, l) => { m.visible = d < 130 && (d < near[0] ? 0 : 1) === l; }); if (d * lens > 5200 || !seen) continue;
      const l = Math.min(it.lods.length - 1, d * lens < near[0] ? 0 : d * lens < near[1] ? 1 : 2); for (const m of it.lods[l]) m.setMatrixAt(m.count++, p.m);
    }
    for (const m of this.meshes) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; }
  }
}
