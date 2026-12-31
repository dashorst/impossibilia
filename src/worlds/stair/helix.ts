import * as THREE from 'three';
import type { Geo } from '../../engine/geo';
import type { Orbit } from '../../engine/orbit';
import { face, type Walker } from '../../engine/walker';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0), TAU = Math.PI * 2;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/** A winding stair round an open eye. `phi` runs from 0 at the top down to `end`; `a0` is the bearing of the top (x = cos, z = sin). */
export interface HelixShape { c: THREE.Vector3; r0: number; r1: number; a0: number; dir: 1 | -1; end: number; drop: number; steps: number; /** Level floor at either end, in radians. */ flat: [number, number] }
/** A way off the stair. `out` is how far from the axis the walker has left it through a doorway; without it they simply walk off the last step. */
export interface Gate { half: number; out?: number }
const LEAD = .85, SLOW = .36;

/**
 * Walking on a winding stair. The walker is held by the stair itself instead of by its triangles, so nothing on it can catch them, and the view
 * turns with the stair: whoever keeps walking ahead keeps going round.
 */
export class Helix {
  phi = 0; r = 0; /** 1 for whoever is going down, -1 for up. */ heading: 1 | -1 = 1; /** The way the view faces: walking backwards does not turn it. */ private facing: 1 | -1 = 1; private turned = 0; private wish = V(); /** They changed their mind near a door: only then do they turn round there. */ private fresh = false; private ending = false;
  /** Which way somebody goes who has just come in through a door, 1 for down. It holds until the view has come round to where the stair leads, or they press something else: before that, straight ahead may be out again. */ private entering: 1 | -1 | 0 = 0;
  constructor(readonly s: HelixShape, private gates: [Gate, Gate]) {}
  angle(phi = this.phi) { return this.s.a0 + this.s.dir * phi; }
  out(phi = this.phi) { const a = this.angle(phi); return V(Math.cos(a), 0, Math.sin(a)); }
  /** The way down along the stair. */
  along(phi = this.phi) { const a = this.angle(phi); return V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(this.s.dir); }
  /** How wide one step is, in radians. */
  get width() { const s = this.s; return (s.end - s.flat[0] - s.flat[1]) / (s.steps - 1); }
  /** Level of the floor at phi, seen from the top. The edge of a step is rounded for whoever walks over it. */
  level(phi = this.phi) { const s = this.s, c = clamp((phi - s.flat[0]) / this.width, 0, s.steps - .7), i = Math.floor(c); return -(i + THREE.MathUtils.smoothstep(c - i, 0, .3)) * (phi < s.flat[0] ? 0 : 1) * s.drop / s.steps; }
  at(phi = this.phi, r = this.r, out = V()) { return out.copy(this.out(phi)).multiplyScalar(r).add(this.s.c).setY(this.s.c.y + this.level(phi)); }
  /** 0 at the top, 1 at the bottom, along the steps. */
  get part() { const s = this.s; return clamp((this.phi - s.flat[0]) / (s.end - s.flat[0] - s.flat[1]), 0, 1); }

  /** Step onto the stair at its top (0) or its bottom (1) from where the walker is now. */
  board(p: THREE.Vector3, end: 0 | 1) {
    const d = p.clone().sub(this.s.c), a = Math.atan2(d.z, d.x), g = end ? this.s.end : 0, off = Math.atan2(Math.sin(a - this.angle(g)), Math.cos(a - this.angle(g))) * this.s.dir;
    this.phi = g + off; this.r = Math.hypot(d.x, d.z); this.heading = end ? -1 : 1; this.facing = this.heading; this.turned = this.angle(); this.fresh = true; this.entering = this.heading; this.wish.set(0, 0, 0);
  }
  /** Takes up whoever stands on one of the steps, wherever they came from. Crossing the foot of the stair is not yet going up it. */
  catches(p: THREE.Vector3, wish: THREE.Vector3) {
    const s = this.s, x = p.x - s.c.x, z = p.z - s.c.z, r = Math.hypot(x, z); if (r < s.r0 || r > s.r1 || p.y > s.c.y + .4) return false;
    for (let phi = (((Math.atan2(z, x) - s.a0) * s.dir) % TAU + TAU) % TAU; phi < s.end; phi += TAU) if (Math.abs(p.y - s.c.y - this.level(phi)) < .34) { if (phi > s.end - 2.5 * this.width && wish.dot(this.along(phi)) > -.3) return false; this.phi = phi; this.r = r; this.facing = this.heading = phi > s.end / 2 ? -1 : 1; this.turned = this.angle(); return true; }
    return false;
  }
  /** One step of walking. Says through which end the walker has left. */
  walk(k: Walker, wish: THREE.Vector3, dt: number): 'top' | 'bottom' | null {
    const pushes = wish.lengthSq() > .1, held = this.wish.lengthSq() > .1; if (wish.dot(this.wish) < .6) { this.fresh = true; if (pushes && (held || wish.dot(this.out()) > .3)) this.entering = 0; } this.wish.copy(wish); const s = this.s, rad = this.out(), tan = this.along(), sp = k.vel.length(), wt = wish.dot(tan), wr = wish.dot(rad), lo = s.r0 + .36, hi = s.r1 - .4, was = V(Math.cos(this.angle()) * this.r, this.level(), Math.sin(this.angle()) * this.r);
    const near = this.phi < s.flat[0] + .25 ? 0 : this.phi > s.end - s.flat[1] - .25 ? 1 : -1, gate = near < 0 ? null : this.gates[near as 0 | 1], g = near === 1 ? s.end : 0, off = (this.phi - g) * this.r, door = !!gate?.out && this.r > hi + 1e-3;
    let vt = k.vel.dot(tan), vr = k.vel.dot(rad);
    if (near < 0 ? wt * this.entering > .3 : near === (this.entering > 0 ? 1 : 0)) this.entering = 0;   // and at the other end it is over in any case
    const last = near ? 1 : -1, ends = !this.entering && !!gate?.out && pushes && ((wt * last > .3 && wr > -.55) || (this.heading === last && !this.fresh));   // the stair stops here: who was on their way to this end goes out of the door
    this.ending = ends; if (near < 0) this.fresh = false; if (ends) { vt = clamp(-off * 5, -2.5, 2.5); vr = Math.abs(off) < gate!.half ? sp : 0; this.heading = last; this.fresh = false; }
    else if (door && Math.abs(wr) < .3 && Math.abs(wt) > .3) vr = -sp;   // whoever turns early in the doorway is already on their way in
    if (this.entering && pushes) { this.heading = this.entering; if (door) { vr = -sp; vt = 0; } else { vt = this.entering * sp; vr *= .3; } }
    else if (!door && !ends && pushes) {
      // the stair leads: a push along it goes along it, one straight across it goes on the way they were going, and one straight in from a landing goes in
      if (near >= 0 && gate?.out && wr > .55) vt = clamp(-off * 5, -2.5, 2.5); else if (near >= 0 && wr < -.3 && (Math.abs(wt) < .3 || wt * last > 0)) vt = -last * sp; else { vt = (Math.abs(wt) > .3 ? Math.sign(wt) : this.heading) * sp; vr *= .5; }
      if (Math.abs(vt) > SLOW && !(near >= 0 && wr > .55)) this.heading = vt > 0 ? 1 : -1;
    }
    this.phi += vt * dt / Math.max(this.r, lo); this.r += vr * dt;
    const lat = (this.phi - g) * this.r, open = !!gate?.out && Math.abs(lat) < gate.half;
    if (door || (open && this.r > hi)) { this.phi = g + clamp(lat, -gate!.half, gate!.half) / this.r; if (this.r > gate!.out!) return near ? 'bottom' : 'top'; } else this.r = Math.min(this.r, hi);
    this.r = Math.max(this.r, lo); if (!this.gates[1].out && this.phi > s.end) return 'bottom'; this.phi = clamp(this.phi, -s.flat[0] + .3, this.gates[1].out ? s.end + s.flat[1] - .3 : s.end);
    const now = V(Math.cos(this.angle()) * this.r, this.level(), Math.sin(this.angle()) * this.r).sub(was); k.speed = Math.min(sp, Math.hypot(now.x, now.z) / Math.max(dt, 1e-4)); if (k.speed < .12) k.speed = 0; k.travelled += k.speed * dt;
    if (k.speed > SLOW) face(k.fwd, now.setY(0), Y, 1 - Math.exp(-dt * 12)); return null;
  }
  /** The view goes round with the stair, and drifts to where it looks across the eye when nobody holds it. */
  /** Somebody else turns the view. */
  still() { this.turned = this.angle(); }
  /** Which way the eye looks when it goes along: on along the stair and a little outward, or out of the door they are at. */
  private looks() { const s = this.s, end = this.facing > 0 ? 1 : 0, leaving = !!this.gates[end].out && (end ? this.phi > s.end - s.flat[1] - .2 : this.phi < s.flat[0] + .2); return leaving ? this.out() : this.along().multiplyScalar(this.facing * Math.cos(LEAD)).addScaledVector(this.out(), Math.sin(LEAD)); }
  /** Brings an eye that comes in from outside round to there while it comes. Says whether it is there. */
  brings(o: Orbit, dt: number) { const want = this.looks(), d = Math.atan2(o.dir.clone().cross(want).y, o.dir.dot(want)); o.dir.applyAxisAngle(Y, clamp(d * 9, -9, 9) * dt); this.turned = this.angle(); return Math.abs(d) < .2; }
  view(o: Orbit, dt: number) {
    const s = this.s, a = this.angle(); o.lead(this.turned - a); this.turned = a;
    if (this.ending && this.wish.dot(this.out()) < .8) { const d = Math.atan2(this.wish.clone().cross(this.out()).y, this.wish.dot(this.out())); o.lead(clamp(d * 6, -5, 5) * dt); return; }   // out of the door with whichever key they hold
    const free = THREE.MathUtils.smoothstep(o.idle, .35, 1.2); if (!free || o.dist > 14 || this.wish.dot(o.dir) < -.3) return;   // who walks towards the eye keeps the view they have
    if (this.wish.lengthSq() > .1) this.facing = this.heading; const want = this.looks();
    const d = Math.atan2(o.dir.clone().cross(want).y, o.dir.dot(want)); o.dir.applyAxisAngle(Y, clamp(d * 2.4, -2, 2) * dt * free); o.pitch += ((this.facing > 0 ? .4 : .16) - o.pitch) * (1 - Math.exp(-dt * 1.6 * free));
  }
}

/** A solid piece of a ring between two radii, two bearings and two levels. */
export function sector(g: Geo, r0: number, r1: number, a: number, b: number, y0: number, y1: number, k = 3) {
  const P: number[] = [], N: number[] = [], I: number[] = []; if (b < a) [a, b] = [b, a];
  const quad = (q: number[][], n: number[][]) => { const i = P.length / 3, [A, B, C] = q, e = V(B[0] - A[0], B[1] - A[1], B[2] - A[2]).cross(V(C[0] - A[0], C[1] - A[1], C[2] - A[2])); q.forEach((v, j) => { P.push(...v); N.push(...n[j]); }); if (e.dot(V(n[0][0], n[0][1], n[0][2])) > 0) I.push(i, i + 1, i + 2, i, i + 2, i + 3); else I.push(i, i + 2, i + 1, i, i + 3, i + 2); };
  const p = (r: number, t: number, y: number) => [Math.cos(t) * r, y, Math.sin(t) * r], n = (t: number, s: number) => [Math.cos(t) * s, 0, Math.sin(t) * s], up = [0, 1, 0], dn = [0, -1, 0];
  for (let i = 0; i < k; i++) { const s = a + (b - a) * i / k, t = a + (b - a) * (i + 1) / k; quad([p(r0, s, y1), p(r1, s, y1), p(r1, t, y1), p(r0, t, y1)], [up, up, up, up]); quad([p(r0, s, y0), p(r1, s, y0), p(r1, t, y0), p(r0, t, y0)], [dn, dn, dn, dn]); quad([p(r1, s, y0), p(r1, t, y0), p(r1, t, y1), p(r1, s, y1)], [n(s, 1), n(t, 1), n(t, 1), n(s, 1)]); quad([p(r0, s, y0), p(r0, t, y0), p(r0, t, y1), p(r0, s, y1)], [n(s, -1), n(t, -1), n(t, -1), n(s, -1)]); }
  for (const [t, s] of [[a, 1], [b, -1]]) { const m = [Math.sin(t) * s, 0, -Math.cos(t) * s]; quad([p(r0, t, y0), p(r1, t, y0), p(r1, t, y1), p(r0, t, y1)], [m, m, m, m]); }
  g.mesh(P, N, I);
}
/** Level ring to stand on, for collision only. */
export function hullRing(g: Geo, r0: number, r1: number, y: number, a = 0, b = TAU, k = 24) { for (let i = 0; i < k; i++) { const s = a + (b - a) * i / k, t = a + (b - a) * (i + 1) / k, p = (r: number, q: number) => [Math.cos(q) * r, y, Math.sin(q) * r]; g.hullQuad(p(r0, s), p(r1, s), p(r1, t), p(r0, t)); } }
/** Upright round wall, for collision only. */
export function hullWall(g: Geo, r: number, y0: number, y1: number, a = 0, b = TAU, k = 24) { for (let i = 0; i < k; i++) { const s = a + (b - a) * i / k, t = a + (b - a) * (i + 1) / k, p = (q: number, y: number) => [Math.cos(q) * r, y, Math.sin(q) * r]; g.hullQuad(p(s, y0), p(t, y0), p(t, y1), p(s, y1)); } }

/** The steps of a helix whose axis is the origin and whose top is level 0. Treads that are lower than `solid` above the bottom go down to it as masonry. */
export function stairs(g: Geo, h: Helix, o: { thick?: number; solid?: number; tread: string; nose: string; stone: string }) {
  const s = h.s, w = h.width, rise = s.drop / s.steps, th = o.thick ?? .14;
  for (let i = 0; i < s.steps; i++) {
    const a = i ? s.flat[0] + (i - 1) * w : -s.flat[0], b = s.flat[0] + i * w, y = -i * rise, up = s.drop - i * rise, solid = !!o.solid && up < o.solid, A = h.angle(a), B = h.angle(b), k = i ? 3 : 7;
    g.with({ color: solid ? o.stone : o.tread, vary: .08, collide: false }, () => sector(g, s.r0, s.r1, A, B, solid ? -s.drop - .1 : y - th, y - .04, k));
    g.with({ color: o.nose, vary: .05, collide: false }, () => sector(g, s.r0 - .03, s.r1 + .03, h.angle(a - (i ? .03 : 0)), B, y - .045, y, k));
    hullRing(g, s.r0, s.r1, y, A, B, k); if (solid) { hullWall(g, s.r1, -s.drop, y + 1.35, A, B, k); hullWall(g, s.r0, -s.drop, y + 1.35, A, B, k); if (up + rise >= o.solid!) { const p = (r: number, q: number) => [Math.cos(A) * r, q, Math.sin(A) * r]; g.hullQuad(p(s.r0, -s.drop), p(s.r1, -s.drop), p(s.r1, y), p(s.r0, y)); } }
  }
}
/** Iron balusters under a rail that follows the stair at radius r. */
export function ironRail(g: Geo, h: Helix, r: number, from: number, to: number, o: { iron?: string; rail?: string; step?: number; height?: number; hull?: boolean } = {}) {
  const n = Math.max(2, Math.round((to - from) / (o.step ?? h.width))), H = o.height ?? .95, s = h.s, lv = (p: number) => -clamp((p - s.flat[0]) / h.width + .5, p < s.flat[0] ? 0 : .5, s.steps - 1 + (p > s.end - s.flat[1] ? 1 : 0)) * s.drop / s.steps * (p < s.flat[0] - h.width * .5 ? 0 : 1), at = (p: number, y: number) => { const a = h.angle(p); return V(Math.cos(a) * r, y, Math.sin(a) * r); };
  g.with({ color: o.iron ?? '#3a3436', rough: .5, vary: 0, collide: false }, () => { for (let i = 0; i <= n; i++) { const p = from + (to - from) * i / n, q = at(p, h.level(p + 1e-3)); g.at(q.x, q.y, q.z, () => g.lathe([[.022, 0], [.014, .08], [.014, H * .55], [.034, H * .6], [.014, H * .66], [.014, lv(p) - q.y + H]], 5)); } });
  g.with({ color: o.rail ?? '#c99a4e', rough: .32, vary: 0, collide: false }, () => g.tube(Array.from({ length: n * 2 + 1 }, (_, i) => { const p = from + (to - from) * i / (n * 2); return at(p, lv(p) + H); }), .032, 6));
  if (o.hull) for (let i = 0; i < n; i++) { const p = from + (to - from) * i / n, q = from + (to - from) * (i + 1) / n, y = h.level((p + q) / 2); hullWall(g, r, y, y + 1.35, h.angle(p), h.angle(q), 1); }
}
