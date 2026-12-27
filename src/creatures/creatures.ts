import * as THREE from 'three';
import { Geo } from '../engine/geo';
import { glowMaterial, inkMaterial, type WorldShader } from '../engine/material';
import type { Game } from '../engine/game';
import type { Lamp } from '../engine/world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0);
/** Where a ground creature may stand. Returns the point and its up, or null when the spot is not walkable. */
export type Ground = (p: THREE.Vector3, up: THREE.Vector3) => { p: THREE.Vector3; up: THREE.Vector3 } | null;
export const castGround = (g: Game): Ground => (p, up) => { const h = g.world.collider.cast(p.clone().addScaledVector(up, 1), up.clone().negate(), 2.4); return h && h.n.dot(up) > .6 ? { p: h.p, up: h.n } : null; };

/** Seconds that a wickstilt has an eye for somebody, and that it goes about its own business afterwards. */
const CURIOUS = 9, BUSY = 45;
/** Wickstilt: three thin legs, a seed-shaped body and a small lamp on a stalk. Curious, slow: it comes and has a look at you, bows, and goes on. */
export class Wickstilt {
  readonly root = new THREE.Group(); readonly pos = V(); readonly up = V(0, 1, 0); private middle = { value: V() }; private fwd = V(0, 0, 1); private body: THREE.Mesh; private legs: THREE.Mesh[] = []; private feet = [0, 1, 2].map(() => ({ at: V(), from: V(), to: V(), t: 1 })); private bow = 0; private think = 0; private wish = V(); private first = true; readonly lamp: Lamp; private speed = 0; /** How long it has been looking at somebody. Below nought it is busy. */ private met = 0;
  constructor(ws: WorldShader, p: THREE.Vector3, readonly size = 1, tint: THREE.ColorRepresentation = '#33405f', private seed = 1) {
    this.root.userData.roams = true; this.pos.copy(p); const g = new Geo(seed); g.paint({ color: tint, rough: .5, vary: .02, collide: false }); g.lathe([[0, -.16], [.1, -.12], [.19, .04], [.2, .16], [.13, .32], [.05, .42], [0, .44]], 18, { flute: .1 }); g.with({ color: '#e9dcc0' }, () => { g.at(0, .14, .17, () => g.lathe([[.08, -.03], [.085, 0], [.065, .022], [0, .032]], 18), 0, 1, Math.PI / 2); }); g.with({ color: '#17131a', rough: .1 }, () => g.sphere(.036, 0, .14, .2, 10));
    g.with({ color: '#8d7a5c' }, () => g.tube([V(0, .4, 0), V(0, .56, .03), V(0, .66, .13), V(0, .63, .24)], .012, 6)); const m = inkMaterial(ws, { grain: .3, body: 'distance(wp, uBody) < 3. ? uBody : wp', common: '#ifdef attribute\nuniform vec3 uBody;\n#endif\n', uniforms: { uBody: this.middle } }); this.body = new THREE.Mesh(g.build(), m); this.body.frustumCulled = false; this.root.add(this.body);
    const w = new Geo(2); w.paint({ color: '#ffd08a', vary: 0, collide: false }); w.sphere(.05, 0, .58, .24, 10, 1.3); const wm = new THREE.Mesh(w.build(), glowMaterial(ws, '#ffd08a', 6)); wm.frustumCulled = false; this.body.add(wm);
    const l = new Geo(3); l.paint({ color: '#8d7a5c', rough: .8, vary: 0, collide: false }); l.lathe([[0, 0], [.02, .01], [.012, .5], [.017, .98], [0, 1]], 6); const lg = l.build(); for (let i = 0; i < 6; i++) { const o = new THREE.Mesh(lg, m); o.frustumCulled = false; this.legs.push(o); this.root.add(o); }
    this.lamp = { p: V(), r: 5 * size, c: new THREE.Color('#ffb45e').multiplyScalar(1.2) };
  }
  update(g: Game, ground: Ground, home: THREE.Vector3, range: number, dt: number) {
    const s = this.size, w = g.walker, to = w.pos.clone().sub(this.pos), d = to.length(), close = d < 7; this.think -= dt; if (this.met < 0) this.met = Math.min(0, this.met + dt); else if (close) { if ((this.met += dt) > CURIOUS) this.met = -BUSY; } else this.met = Math.max(0, this.met - dt); const near = close && this.met > 0; const R = () => { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; };
    if (this.think < 0) { this.think = 2 + R() * 5; const a = R() * 6.283; this.wish.set(Math.cos(a), 0, Math.sin(a)); if (this.pos.distanceTo(home) > range) this.wish.copy(home).sub(this.pos); if (R() < .35) this.wish.set(0, 0, 0); }
    const wish = this.wish.clone(); if (near) { wish.copy(to); if (d < 2.1) wish.set(0, 0, 0); } wish.addScaledVector(this.up, -wish.dot(this.up)); if (wish.lengthSq() > 1e-6) wish.normalize(); const sp = wish.lengthSq() > .1 ? .75 * s : 0; this.speed += (sp - this.speed) * Math.min(1, dt * 2);
    const face = near ? to.clone().addScaledVector(this.up, -to.dot(this.up)).normalize() : wish; if (face.lengthSq() > .1) this.fwd.lerp(face, Math.min(1, dt * 1.6)).addScaledVector(this.up, -this.fwd.dot(this.up)).normalize();
    if (this.speed > .02) { const q = ground(this.pos.clone().addScaledVector(wish.lengthSq() > .1 ? wish : this.fwd, this.speed * dt), this.up); if (q) { this.pos.copy(q.p); this.up.lerp(q.up, Math.min(1, dt * 3)).normalize(); } else this.think = 0; }
    this.pose(g.time, near && d < 2.6 ? .75 + Math.sin(g.time * 1.1) * .18 : 0, ground, dt);
  }
  /** Goes where it is told, on its own legs. */
  lead(time: number, at: { p: THREE.Vector3; up: THREE.Vector3; fwd: THREE.Vector3 }, speed: number, bow: number, ground: Ground, dt: number) { this.pos.copy(at.p); this.up.copy(at.up); this.fwd.copy(at.fwd); this.speed = speed; this.pose(time, bow, ground, dt); }
  private pose(time: number, bow: number, ground: Ground, dt: number) {
    const s = this.size; this.bow += (bow - this.bow) * Math.min(1, dt * 2); const r = V().crossVectors(this.up, this.fwd).normalize(), hgt = (1.35 - this.bow * .28 + Math.sin(time * 1.4 + this.size * 9) * .03) * s, c = this.pos.clone().addScaledVector(this.up, hgt), f2 = this.fwd.clone().multiplyScalar(Math.cos(this.bow * .7)).addScaledVector(this.up, -Math.sin(this.bow * .7));
    this.body.position.copy(c); this.middle.value.copy(c).addScaledVector(this.up, -.3 * s); this.body.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(r, V().crossVectors(f2, r), f2)); this.body.scale.setScalar(s);
    this.feet.forEach((k, i) => { const a = i / 3 * 6.283 + .52, home2 = this.pos.clone().addScaledVector(r, Math.cos(a) * .5 * s).addScaledVector(this.fwd, Math.sin(a) * .5 * s + this.speed * .5); if (this.first) { k.at.copy(home2); k.t = 1; } if (k.t >= 1 && k.at.distanceTo(home2) > .34 * s && this.feet.every((o) => o === k || o.t > .6)) { k.from.copy(k.at); const q = ground(home2, this.up); k.to.copy(q ? q.p : home2); k.t = 0; } if (k.t < 1) { k.t = Math.min(1, k.t + dt * 2.2); k.at.lerpVectors(k.from, k.to, k.t * k.t * (3 - 2 * k.t)).addScaledVector(this.up, Math.sin(k.t * Math.PI) * .3 * s); }
      const A = c.clone().addScaledVector(r, Math.cos(a) * .1 * s).addScaledVector(this.fwd, Math.sin(a) * .1 * s), kn = A.clone().lerp(k.at, .42).addScaledVector(this.up, .5 * s).addScaledVector(k.at.clone().sub(A).addScaledVector(this.up, -k.at.clone().sub(A).dot(this.up)), .55); this.bone(this.legs[i * 2], A, kn, s); this.bone(this.legs[i * 2 + 1], kn, k.at, s); }); this.first = false;
    this.lamp.p.copy(c).addScaledVector(this.up, .5 * s).addScaledVector(this.fwd, .4 * s);
  }
  private bone(m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, s: number) { const d = b.clone().sub(a), l = d.length(); m.position.copy(a); m.quaternion.setFromUnitVectors(Y, d.normalize()); m.scale.set(s, l, s); }
}

/** Foldwings: a loose flock of folded-paper gliders. They circle a point, and once in a while a few of them drift over to look at the walker. */
export class Foldwings {
  readonly mesh: THREE.InstancedMesh; private p: THREE.Vector3[] = []; private v: THREE.Vector3[] = [];
  constructor(ws: WorldShader, private n: number, private o: { center: THREE.Vector3; radius: number; height: number; colors: THREE.ColorRepresentation[]; size?: number }) {
    const g = new Geo(5), P: number[] = [], N: number[] = [], I: number[] = [], F: number[] = []; const t = (a: number[], b: number[], c: number[], f: number[]) => { const A = V(...(a as [number, number, number])), n = V(...(b as [number, number, number])).sub(A).cross(V(...(c as [number, number, number])).sub(A)).normalize(), i = P.length / 3; P.push(...a, ...b, ...c); for (let k = 0; k < 3; k++) N.push(n.x, n.y, n.z); F.push(...f); I.push(i, i + 1, i + 2); };
    for (const s of [-1, 1]) { t([0, 0, .5], [s * .16, .03, .06], [0, .02, -.12], [0, .15, 0]); t([s * .16, .03, .06], [s * .62, .05, -.12], [0, .02, -.12], [.15, 1, 0]); t([0, 0, .5], [0, -.09, .1], [s * .03, .01, .06], [0, 0, 0]); t([0, .02, -.12], [s * .13, .03, -.42], [0, -.04, -.3], [0, .1, 0]); }
    g.paint({ color: '#ffffff', rough: .8, vary: 0, collide: false }); g.mesh(P, N, I, { flex: F }); this.mesh = new THREE.InstancedMesh(g.build(), inkMaterial(ws, { side: THREE.DoubleSide, grain: .15, translucency: .5, vertex: 'p.y += aMat.z * sin(uTime * (7. + vSeed * 3.) + vSeed * 40.) * .24; ' }), n); this.mesh.frustumCulled = false; const c = o.colors.map((x) => new THREE.Color(x));
    for (let i = 0; i < n; i++) { const a = i / n * 6.283, r = o.radius * (.6 + (i * .618 % 1) * .6); this.p.push(o.center.clone().add(V(Math.cos(a) * r, (i * .382 % 1 - .5) * o.height, Math.sin(a) * r))); this.v.push(V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(4)); this.mesh.setColorAt(i, c[i % c.length]); }
  }
  update(g: { time: number; walker: { pos: THREE.Vector3; up: THREE.Vector3 } }, dt: number) {
    const m = new THREE.Matrix4(), visit = Math.sin(g.time * .07) > .93; for (let i = 0; i < this.n; i++) { const p = this.p[i], v = this.v[i], a = V(), c = visit && i % 4 === 0 ? g.walker.pos.clone().addScaledVector(g.walker.up, 3.4) : this.o.center, R = visit && i % 4 === 0 ? 4.5 : this.o.radius, d = p.clone().sub(c), h = Math.hypot(d.x, d.z) || 1; a.x += -d.z / h * 1.8 - d.x / h * (h - R) * .7; a.z += d.x / h * 1.8 - d.z / h * (h - R) * .7; a.y += -d.y * .5 + Math.sin(g.time * .7 + i * 1.9) * 1.4;
      for (let j = 1; j < 6; j++) { const q = this.p[(i + j * 7) % this.n], e = p.clone().sub(q), l = e.length(); if (l < 1.5 && l > 0) a.addScaledVector(e, 2.4 / l); else if (l < 5) a.addScaledVector(this.v[(i + j * 7) % this.n].clone().sub(v), .09); } v.addScaledVector(a, dt); v.setLength(Math.min(6, Math.max(3, v.length()))); p.addScaledVector(v, dt);
      const f = v.clone().normalize(), s = V().crossVectors(Y, f).normalize(), bank = Math.max(-.8, Math.min(.8, -a.dot(s) * .12)), u = V().crossVectors(f, s).applyAxisAngle(f, bank); s.crossVectors(u, f); const k = this.o.size ?? .8; m.makeBasis(s, u, f).scale(V(k, k, k)).setPosition(p); this.mesh.setMatrixAt(i, m); } this.mesh.instanceMatrix.needsUpdate = true;
  }
}
