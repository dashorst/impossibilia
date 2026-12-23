import * as THREE from 'three';
import { fold, Swarm } from '../../engine/endless';
import { Geo } from '../../engine/geo';
import { inkMaterial, type WorldShader } from '../../engine/material';
import type { Game } from '../../engine/game';

/*
 * The surveyor's tape, laid out through the maze.
 *
 * It hooks itself to the first milestone it meets and pays out behind the walker. Where the walker comes back over it by the way they
 * went, it reels in: a loop that can be pulled tight is no loop. Whoever goes on and never turns finds it lying in front of them, and
 * that one no pulling brings in.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
interface Mark { /** In the home cell. */ p: V3; /** Where that is had the world never been closed. */ far: V3; n: V3; q: THREE.Quaternion }
const STEP = .42, MOST = 700;

export class Line {
  private marks: Mark[] = []; private gone: { m: Mark; t: number }[] = []; private band: Swarm; private coil: Swarm; private hot = 0; /** The milestone it is hooked to. */ from = -1; closed = false; /** Metres that are out. */ get out() { return this.marks.length * STEP; }
  constructor(private L: number, private stones: { p: V3; n: V3; M: THREE.Matrix4 }[], ws: WorldShader, scene: THREE.Scene, clip: string) {
    const mat = inkMaterial(ws, { side: THREE.DoubleSide, castShadow: false, grain: .1, hatch: .2, surface: clip }), one = (f: (g: Geo) => void) => { const g = new Geo(71); g.paint({ vary: 0, collide: false, rough: .5 }); f(g); return g.build(); };
    const quad = (g: Geo, x0: number, x1: number, z0: number, z1: number, y: number) => g.mesh([x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1], [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], [0, 2, 1, 0, 3, 2]);
    this.band = new Swarm(one((g) => { g.with({ color: '#ffb21f', glow: .75 }, () => quad(g, -.12, .12, -STEP * .53, STEP * .53, 0)); g.with({ color: '#1c0f10', glow: 0 }, () => { for (let i = 0; i < 4; i++) { const z = (i - 1.5) * STEP / 4; quad(g, -.12, i % 4 ? -.05 : .04, z - .012, z + .012, .006); } }); }), mat, 2600, L, scene);
    this.coil = new Swarm(one((g) => { g.with({ color: '#ffb21f', glow: 1.1 }, () => { for (const y of [.42, .5, .58]) g.tube([[-.42, .2], [.42, .2], [.5, 0], [.42, -.2], [-.42, -.2], [-.5, 0], [-.42, .2]].map(([x, z]) => V(x, y, z)), .034, 4); g.tube([V(.42, .5, .2), V(.5, 1.2, .24), V(.44, 1.9, .2), V(.5, 2.35, .16)], .03, 4); }); g.with({ color: '#c8281c', glow: .9, flex: 1 }, () => g.mesh([.5, 2.35, .16, .5, 1.95, .17, 1.15, 2.1, .3], [0, 0, 1, 0, 0, 1, 0, 0, 1], [0, 1, 2])); }), mat, 40, L, scene);
  }
  /** How near the walker is to where it hangs, by any way but the one they came. */
  part(far: V3) { if (this.from < 0 || this.closed || this.out < 6) return 0; const L = this.L; let d = 1e9; T.copy(far).sub(this.marks[0].far); for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) for (let z = -2; z <= 2; z++) if (x || y || z) d = Math.min(d, Math.hypot(T.x - x * L, T.y - y * L, T.z - z * L)); return this.out / (this.out + d); }
  /** Reels in and lets go. */
  drop() { this.gone.push(...this.marks.splice(0).map((m, i) => ({ m, t: -i * .004 }))); this.from = -1; this.closed = false; }
  /** Laid along the road, once and for good. */
  lay(road: { p: V3; n: V3; d: V3 }[]) { this.from = 0; this.closed = true; this.marks = road.filter((_, i) => i % 7 < 5).map((r) => this.mark(r.p, r.p, r.n, r.d)); }
  private mark(p: V3, far: V3, n: V3, d: V3): Mark { const z = d.clone().addScaledVector(n, -d.dot(n)).normalize(); return { p: p.clone().addScaledVector(n, .035), far: far.clone(), n: n.clone(), q: new THREE.Quaternion().setFromRotationMatrix(BASIS.makeBasis(V().crossVectors(n, z), n, z)) }; }
  /** True on the frame in which it meets itself. `far` is where the walker would be had the world never been closed. */
  update(g: Game, dt: number, side: number, far: V3, eye: V3, keep: ((p: V3) => boolean) | null): boolean {
    const w = g.walker, L = this.L; let met = false; this.hot = Math.max(0, this.hot - dt * .16);
    if (this.from < 0 && side > 0 && w.grounded) { const i = this.stones.findIndex((s) => fold(s.p, w.pos, L, T).distanceTo(w.pos) < 2.3); if (i >= 0) { this.from = i; fold(this.stones[i].p, w.pos, L, T).sub(w.pos); this.marks.push(this.mark(this.stones[i].p, far.clone().add(T), this.stones[i].n, w.fwd)); [0, 4].forEach((note) => g.emit('chime', { note, far: false })); } }
    if (this.from >= 0 && !this.closed && w.grounded) {
      const M = this.marks; let last = M[M.length - 1], d = T.copy(far).sub(last.far), l = d.length();
      if (l > 6) this.drop();   // put somewhere else
      else for (; l > STEP; d = T.copy(far).sub(last.far), l = d.length()) { d.multiplyScalar(STEP / l); const at = last.far.clone().add(d), t = 1 / Math.max(1, Math.round(l / STEP)); M.push(last = this.mark(w.pos.clone().sub(far).add(at).addScaledVector(w.up, 0), at, last.n.clone().lerp(w.up, t).normalize(), d)); }
      if (this.from >= 0) { const near = M.findIndex((m, j) => j < M.length - 9 && m.far.distanceTo(far) < .95); if (near >= 0) this.gone.push(...M.splice(near + 1).map((m, i) => ({ m, t: -i * .01 }))); if (M.length > MOST) this.drop(); }
      if (this.out > 20 && M.length % 2 === 0) for (let j = 0; j < M.length - 40; j++) { T.copy(far).sub(M[j].far); const x = Math.round(T.x / L), y = Math.round(T.y / L), z = Math.round(T.z / L); if ((!x && !y && !z) || Math.hypot(T.x - x * L, T.y - y * L, T.z - z * L) > (j < 6 ? 2.6 : 1.5) || M[j].n.dot(w.up) < .3) continue; const to = M[j].far.clone().add(V(x, y, z).multiplyScalar(L)), a = M[M.length - 1], n = Math.floor(to.distanceTo(a.far) / STEP); for (let q = 1; q <= n; q++) { const far = a.far.clone().lerp(to, q / n), p = a.p.clone().lerp(fold(M[j].p, a.p, L), q / n); M.push({ p, far, n: a.n, q: this.mark(p, far, a.n, to.clone().sub(a.far)).q }); } this.closed = met = true; this.hot = 1; break; }
    }
    this.band.begin(eye, 30, keep); this.coil.begin(eye, 30, keep); const N = this.marks.length;
    this.marks.forEach((m, i) => { const run = this.closed ? Math.pow(.5 + .5 * Math.sin((i / Math.max(24, N) * Math.max(2, Math.round(N / 22))) * 6.283 - g.time * 2.4), 6) * (1.1 + 5 * this.hot) : i > N - 26 ? .5 : 0; this.band.add(M4.compose(this.hot > 0 ? T.copy(m.p).addScaledVector(m.n, this.hot * .22 * (.5 + .5 * Math.sin(i * .7 - g.time * 14))) : m.p, m.q, ONE), C.setScalar(.8 + run)); });
    this.gone = this.gone.filter((q) => (q.t += dt) < .45); for (const { m, t } of this.gone) this.band.add(M4.compose(T.copy(m.p).addScaledVector(m.n, Math.max(0, t) * 1.2), m.q, S.setScalar(Math.max(.01, 1 - Math.max(0, t) / .45))), C.setScalar(1.4));
    if (this.from >= 0) { const s = this.stones[this.from]; Q.setFromRotationMatrix(s.M); this.coil.add(M4.compose(s.p, Q, ONE), C.setScalar(1 + .25 * Math.sin(g.time * 3) + this.hot * 2)); } this.band.end(); this.coil.end();
    return met;
  }
}
const T = V(), S = V(), ONE = V(1, 1, 1), C = new THREE.Color(), M4 = new THREE.Matrix4(), BASIS = new THREE.Matrix4(), Q = new THREE.Quaternion();
