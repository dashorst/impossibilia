import * as THREE from 'three';
import type { Game } from '../../engine/game';
import { Geo } from '../../engine/geo';
import { inkMaterial, type WorldShader } from '../../engine/material';
import { rng } from '../../engine/noise';
import { C } from './garden';
import { WATER, type Ring } from './ring';

const TAU = Math.PI * 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/**
 * Paper lanterns for whoever has found everything here. They come up out of the water one after another, starting where the walker is, and stay:
 * on the canal they drift downhill for good, out on the lake they lie round the islands.
 */
export class Lanterns {
  private mesh: THREE.InstancedMesh; private lit: THREE.InstancedBufferAttribute; private of: { s: number; v: number; ph: number; p: THREE.Vector3 | null; k: number; wait: number; aside: number }[]; private t = -1;
  private static readonly RING = 40;
  constructor(scene: THREE.Scene, ws: WorldShader, private ring: Ring, private lake: number, islands: { p: THREE.Vector3; r: number }[]) {
    const g = new Geo(111), R = rng(111), { RING } = Lanterns; g.paint({ collide: false, vary: 0, rough: .7 });
    g.with({ color: '#4d6b45' }, () => g.lathe([[0, -.04], [.3, -.03], [.34, .03], [.3, .05]], 9)); g.with({ color: '#ffffff', flex: 1 }, () => g.lathe([[.2, .05], [.235, .2], [.2, .42], [.17, .44]], 8)); g.with({ color: C.coral }, () => { g.lathe([[.21, .02], [.22, .06], [.2, .08]], 8); g.lathe([[.18, .42], [.19, .45], [.15, .46]], 8); }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, c = Math.cos(a), s = Math.sin(a); g.with({ color: '#f6c3cc' }, () => g.mesh([c * .2 - s * .1, .03, s * .2 + c * .1, c * .2 + s * .1, .03, s * .2 - c * .1, c * .42, .14, s * .42], [0, 1, 0, 0, 1, 0, c, .5, s], [0, 1, 2])); }
    const lake2 = islands.flatMap(({ p, r }) => Array.from({ length: 9 }, () => { const a = R() * TAU, d = r + 2.2 + R() * 7; return V(p.x + Math.cos(a) * d, lake, p.z + Math.sin(a) * d); })).filter((p) => islands.every((q) => Math.hypot(p.x - q.p.x, p.z - q.p.z) > q.r + 1.6)), n = RING + lake2.length;
    this.of = Array.from({ length: n }, (_, i) => ({ s: i / RING * ring.L, v: (R() - .5) * 1.9, ph: R() * TAU, p: i < RING ? null : lake2[i - RING], k: i < RING ? 1.15 + R() * .35 : 2.2 + R() * 1.1, wait: 0, aside: 0 }));
    this.mesh = new THREE.InstancedMesh(g.build(), inkMaterial(ws, { side: THREE.DoubleSide, hatch: .3, grain: .1, castShadow: false, common: 'VARY float vLit;\n#ifdef attribute\nattribute float aLit;\n#endif\n', vertex: 'vLit = aLit;', surface: 'if (vMat.z > .5) s.emissive += s.albedo * vLit * (1.5 + 2.4 * pow(sat(dot(s.N, normalize(uEye - vW))), 1.5)) * (.9 + .1 * sin(uTime * 6. + vSeed * 40.));' }), n);
    this.mesh.frustumCulled = false; const cols = ['#ffb14e', '#ff9a6a', '#ffd27a', '#ffa0a0'].map((x) => new THREE.Color(x)); this.of.forEach((_, i) => this.mesh.setColorAt(i, cols[(R() * 4) | 0])); this.lit = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); this.mesh.geometry.setAttribute('aLit', this.lit); scene.add(this.mesh); this.place(0, () => 0);
  }
  /** `now` leaves out the coming up, for somebody who comes back to a finished place. */
  call(walker: THREE.Vector3, now: boolean) { if (this.t >= 0) return; this.t = now ? 99 : 0; for (const q of this.of) q.wait = .4 + (q.p ?? this.ring.at(q.s, q.v)).distanceTo(walker) * .075; }
  get part() { return this.t < 0 ? 0 : Math.min(1, this.t / 5); }
  private place(time: number, low: (s: number) => number) {
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), p = V(), E = new THREE.Euler(), a = this.lit.array as Float32Array;
    this.of.forEach((q, i) => { const up = THREE.MathUtils.smoothstep(this.t - q.wait, 0, 1.8), bob = Math.sin(time * 1.4 + q.ph) * .025; let k = q.k * Math.max(1e-3, Math.min(1, up * 1.6)); if (q.p) p.copy(q.p).setY(this.lake + .03 + bob * 1.6 - (1 - up) * .6); else { this.ring.at(q.s, (q.v + Math.sin(time * .3 + q.ph) * .2) * (1 - Math.abs(q.aside)) + q.aside * 1.22, WATER + .03 + bob + low(q.s) - (1 - up) * .5, p); k *= this.ring.drawnSize(q.s); } a[i] = up; this.mesh.setMatrixAt(i, M.compose(p, Q.setFromEuler(E.set(bob * 2, q.ph + time * .12, Math.cos(time * 1.1 + q.ph) * .05)), V(k, k, k))); });
    this.mesh.instanceMatrix.needsUpdate = this.lit.needsUpdate = true;
  }
  /** `low` tells how far the canal stands below its level at s, over a weir and where it has run dry. They give way to the boats. */
  update(gm: Game, dt: number, low: (s: number) => number, run: (s: number) => number, boats: { s: number; v: number }[]) {
    this.mesh.visible = this.t >= 0; if (this.t < 0) return; const was = this.t; this.t += dt; const { L } = this.ring; for (const q of this.of) if (!q.p) { q.s += dt * 1.1 * run(q.s); const b = boats.find((x) => { const d = ((x.s - q.s + L / 2) % L + L) % L - L / 2; return d > -2.6 && d < 3; }); q.aside += ((b ? q.v < b.v ? -1 : 1 : 0) - q.aside) * (1 - Math.exp(-dt * (b ? 3.2 : .8))); } if (was < 5) for (const [i, at] of [.5, 1, 1.6, 2.3, 3.1, 4].entries()) if (was < at && this.t >= at) gm.emit('chime', { note: i * 2, far: false, level: .45 });
    this.place(gm.time, low);
  }
}
