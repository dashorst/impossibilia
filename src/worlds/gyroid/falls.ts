import * as THREE from 'three';
import { sent } from '../../engine/cells';
import { fold, Swarm } from '../../engine/endless';
import { Geo } from '../../engine/geo';
import { inkMaterial, type WorldShader } from '../../engine/material';
import type { Game } from '../../engine/game';
import type { Maze } from './life';

/*
 * The pools of a maze lie on each other's ceiling. Whoever steps into one sends its water up, and up there it falls into the next.
 * Four of them make a ring, and the ring does not close here but one cell further on, so the water never comes to an end.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), sat = (t: number) => Math.min(1, Math.max(0, t));
export interface Pool { c: V3; side: number; r: number }
interface Basin extends Pool { at: V3; n: V3; ring: number; lit: boolean; /** Seconds since it was stepped into. */ since: number }
interface Rope { a: Basin; b: Basin; /** Four points of the curve it hangs along, from the water of a to that of b, unwrapped. */ q: V3[]; mid: V3; len: number; mesh: THREE.InstancedMesh; up: { value: THREE.Vector4 } }
const curve = (q: V3[], t: number, o = V()) => { const u = 1 - t; return o.set(0, 0, 0).addScaledVector(q[0], u * u * u).addScaledVector(q[1], 3 * u * u * t).addScaledVector(q[2], 3 * u * t * t).addScaledVector(q[3], t * t * t); };
const STRANDS = 5, RISE = 1.7;

export class Falls {
  readonly basins: Basin[]; private ropes: Rope[] = []; private drops: Swarm; /** The ring that is complete, and since when. */ closed = [0, 0];
  constructor(private z: Maze, readonly rings: Pool[][], ws: WorldShader, scene: THREE.Scene, clip: string) {
    this.basins = rings.flatMap((ps, ring) => ps.map((p) => { const f = z.foot(p.c, p.side, .2); return { ...p, at: f.p, n: f.n, ring, lit: false, since: 0 }; }));
    rings.forEach((ps, ring) => { const B = this.basins.filter((b) => b.ring === ring); B.forEach((a, i) => this.ropes.push(this.hang(a, B[(i + 1) % B.length], ws, scene, clip))); });
    const g = new Geo(63); g.paint({ color: '#ffffff', glow: 1, vary: 0, collide: false }); g.sphere(1, 0, 0, 0, 4); this.drops = new Swarm(g.build(), inkMaterial(ws, { castShadow: false, solid: true, grain: 0, hatch: 0, surface: clip }), 900, z.L, scene);
  }
  /** Of all the ways to the next pool the shortest, and of all the curves along it the one that stays furthest from walls and landmarks. */
  private hang(a: Basin, b: Basin, ws: WorldShader, scene: THREE.Scene, clip: string): Rope {
    const { z } = this, L = z.L, nodes = z.bone[a.side > 0 ? 0 : 1].nodes; let q: V3[] = [], best = -1e9; const P = V(), G = V();
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let w = -1; w <= 1; w++) { const to = b.at.clone().add(V(x, y, w).multiplyScalar(L)), d = to.distanceTo(a.at); if (d > 34) continue;
      for (const h of [.25, .32, .4, .48, .56]) { const c = [a.at, a.at.clone().addScaledVector(a.n, d * h), to.clone().addScaledVector(b.n, d * h), to]; let room = 1e9; for (let t = .1; t < .905; t += .05) { curve(c, t, P); const f = z.field(P) * a.side; room = Math.min(room, f / Math.max(z.grad(P, G).length(), .06)); if (d > 20) for (const n of nodes) room = Math.min(room, fold(n, P, L, G).distanceTo(P) - 1.4); } if (room - d * .05 > best) { best = room - d * .05; q = c; } } }
    // strands that wind round each other, apart where a landmark hangs between them. The frame is carried along the curve: it never flips
    const len = q[0].distanceTo(q[3]), apart = len < 20 ? 2.7 : .75, turns = len < 20 ? .8 : 2.2, N = Math.round(len < 20 ? 44 : 64), g = new Geo(64), m = curve(q, .5), U: V3[] = [], at = (i: number, k: number) => { const s = i / N, p = curve(q, s), d = curve(q, Math.min(1, s + .01)).sub(curve(q, Math.max(0, s - .01))).normalize(), u = (U[i] ??= (U[i - 1] ?? REF).clone().addScaledVector(d, -(U[i - 1] ?? REF).dot(d)).normalize()), v = V().crossVectors(d, u), w = k / STRANDS * Math.PI * 2 + s * turns * Math.PI * 2, r = .22 + apart * Math.pow(Math.sin(Math.PI * s), 1.4) + .7 * Math.pow(Math.abs(2 * s - 1), 14); p.addScaledVector(a.n, -.5 * Math.max(0, 1 - s / .04)).addScaledVector(b.n, -.5 * Math.max(0, 1 - (1 - s) / .04)); return p.addScaledVector(u, Math.cos(w) * r).addScaledVector(v, Math.sin(w) * r).sub(m); };
    g.paint({ color: '#ffffff', vary: 0, collide: false, rough: .15 }); for (let k = 0; k < STRANDS; k++) g.with({ pattern: k }, () => g.tube(Array.from({ length: N + 1 }, (_, i) => at(i, k)), (t) => .035 + .055 * Math.sin(Math.PI * t) + .05 * Math.pow(Math.abs(2 * t - 1), 6), 4, { flex: (t) => t }));
    const up = { value: new THREE.Vector4() }, pearl = a.side > 0;
    const mesh = new THREE.InstancedMesh(g.build(), inkMaterial(ws, { castShadow: false, grain: 0, hatch: .15, uniforms: { uRise: up }, common: 'uniform vec4 uRise;', vertex: 'vMat.z = aMat.z; vMat.w = aMat.w; { float s = aMat.z; p += nrm * .03 * sin(s * 60. - uTime * 7. + aMat.w * 2.) * smoothstep(0., .1, s) * smoothstep(1., .9, s); vP = p; }',
      surface: `${clip} { float s0 = vMat.z, lag = .05 * fract(vMat.w * .618), a = uRise.x - lag, b = uRise.y - lag, in0 = max(a - s0, b - 1. + s0); if (in0 < 0.) discard; float run = uRise.z > .01 || a > s0 ? s0 : 1. - s0, fl = fract(run * ${(len * .55).toFixed(1)} - uTime * 1.5 + vMat.w * .37), streak = smoothstep(.0, .12, fl) * smoothstep(.8, .12, fl), tip = exp(-in0 * 14.) * (1. - uRise.w);
        vec3 water = ${pearl ? 'vec3(.42, .88, 1.)' : 'vec3(.12, .62, .82)'}, gold = ${pearl ? 'vec3(1., .74, .38)' : 'vec3(1., .68, .28)'}, c = mix(water, gold, uRise.z * (.35 + .65 * fract(vMat.w * .5 + .5))); s.albedo = c; s.trans = .6; s.emissive = c * (.28 + 1.5 * streak) + vec3(1., .98, .92) * (tip * 2.6 + .25 * streak * uRise.z); }` }), 27); mesh.frustumCulled = false; scene.add(mesh);
    return { a, b, q, mid: m, len, mesh, up };
  }
  /** How many pools of a ring have been stepped into. */
  count(ring: number) { return this.basins.filter((b) => b.ring === ring && b.lit).length; }
  /** Seconds since the last one was, and how much of its ring that made. */
  get last() { const b = this.basins.reduce((a, q) => q.lit && (!a.lit || q.since < a.since) ? q : a); return b.lit ? { ago: b.since, part: this.count(b.ring) / this.basins.filter((q) => q.ring === b.ring).length } : { ago: 1e9, part: 0 }; }
  /** Every pool runs, as on the day it was found. */
  all() { for (const b of this.basins) { b.lit = true; b.since = 99; } }
  update(g: Game, dt: number, side: number, cam: THREE.PerspectiveCamera, keep: ((p: V3) => boolean) | null) {
    const L = this.z.L, w = g.walker, eye = cam.position, D = this.drops, t = g.time, view = V().setFromMatrixColumn(cam.matrixWorld, 2).negate(), i = V(), M = new THREE.Matrix4(); D.begin(eye, 34, keep);
    for (const b of this.basins) if (b.lit) b.since += dt; else if (b.side === side && w.grounded && fold(b.at, w.pos, L, T).distanceTo(w.pos) < b.r + .1) { b.lit = true; b.since = 0; const n = this.count(b.ring); [0, 2, 4].forEach((q) => g.emit('chime', { note: q + n * 2 - 2, far: q > 0 })); }
    // three pools run up to the fourth from both sides, and it fills by itself
    this.rings.forEach((ps, ring) => { const B = this.basins.filter((b) => b.ring === ring), dry = B.filter((b) => !b.lit); if (dry.length === 1 && B.every((b) => !b.lit || b.since > RISE + 1.2)) { dry[0].lit = true; dry[0].since = 0; [0, 2, 4].forEach((q) => g.emit('chime', { note: q + ps.length * 2 - 2, far: q > 0 })); } });
    this.closed.forEach((_, ring) => { const R = this.ropes.filter((r) => r.a.ring === ring); if (R.every((r) => r.up.value.w >= 1 && r.up.value.z > 0)) this.closed[ring] += dt; });
    for (const r of this.ropes) { const u = r.up.value, both = r.a.lit && r.b.lit, go = (b: Basin) => b.lit ? Math.max(0, b.since - .25) / RISE * 1.08 : 0; u.x = Math.min(1.08, go(r.a)); u.y = Math.min(1.08, go(r.b)); u.w = sat((Math.max(u.x, u.y, both ? u.x + u.y : 0) - 1) / .08); u.z += ((both && u.w >= 1 ? 1 : 0) - u.z) * Math.min(1, dt * 1.6); if (both && u.w >= 1 && u.z < .02) u.z = .02;
      let n = 0; if (r.a.lit || r.b.lit) for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) { fold(r.mid, eye, L, i); i.x += x * L; i.y += y * L; i.z += z * L; if (keep ? !keep(i) : i.distanceTo(eye) > 40 + r.len * .3 || T.copy(i).sub(eye).dot(view) < -r.len * .6) continue; r.mesh.setMatrixAt(n++, M.makeTranslation(i)); } sent(r.mesh, n);
      // what falls off it, and the splash where it arrives
      if (n) for (let q = 0; q < 34; q++) { const s0 = (q * .618 + t * .11) % 1, s1 = u.z > .01 || u.x > u.y ? s0 : 1 - s0; if (s1 > u.x && 1 - s1 > u.y) continue; const p = curve(r.q, s1), a = q * 2.4 + t * .8, d = curve(r.q, Math.min(1, s1 + .01)).sub(p).normalize(), e = REF.clone().addScaledVector(d, -REF.dot(d)).normalize(), f = V().crossVectors(d, e), o = .5 + (r.len < 20 ? 2.9 : 1.1) * Math.pow(Math.sin(Math.PI * s1), 1.4); this.bead(p.addScaledVector(e, Math.cos(a) * o).addScaledVector(f, Math.sin(a) * o), .035 + .03 * (q % 3), r.a.side > 0 ? '#c8f6ff' : '#4fd4f0', 2.6); } }
    for (const b of this.basins) { const n = b.n, X = REF.clone().cross(n).normalize(), Z = V().crossVectors(X, n), wet = b.lit ? 1 : 0, fed = !b.lit && this.ropes.some((r) => (r.a === b || r.b === b) && r.up.value.w >= 1); if (!wet && !fed) continue; const k = wet ? sat(b.since / 1.6) : .5 + .5 * Math.sin(t * 5);
      for (let q = 0; q < 40; q++) { const ring = q % 3, a = q * .4712 + ring * .4 + t * (.12 + ring * .07) * (ring % 2 ? -1 : 1), r = b.r * (.3 + .28 * ring) * (wet ? .4 + .6 * k : 1); this.bead(b.at.clone().addScaledVector(X, Math.cos(a) * r).addScaledVector(Z, Math.sin(a) * r).addScaledVector(n, .07 + .06 * Math.sin(t * 2 + q)), .045 * (wet ? 1 : k), wet ? b.side > 0 ? '#fff0c0' : '#ffd08a' : '#d8fbff', 3); }
      if (wet) for (let q = 0; q < 18; q++) { const u = (t / 1.1 + q * .7548777) % 1, a = q * 2.4, r = .25 + .8 * u; this.bead(b.at.clone().addScaledVector(X, Math.cos(a) * r).addScaledVector(Z, Math.sin(a) * r).addScaledVector(n, 2.6 * u * (1 - u) * (1 + (q % 3) * .4)), .05 * (1 - .5 * u) * k, b.side > 0 ? '#b8f4ff' : '#3fc4e6', 2.6); } }
    D.end();
  }
  private bead(p: V3, r: number, c: string, k: number) { this.drops.add(BM.compose(p, BQ, BS.setScalar(r)), BC.set(c).multiplyScalar(k)); }
}
const T = V(), BM = new THREE.Matrix4(), BQ = new THREE.Quaternion(), BS = V(), BC = new THREE.Color();
const REF = V(.31, .87, .39).normalize();
