import * as THREE from 'three';
import type { Collider } from '../../engine/collider';
import type { Game } from '../../engine/game';
import { Geo } from '../../engine/geo';
import { inkMaterial, type WorldShader } from '../../engine/material';
import { T } from './houses';
import { at, G, RATIO, sigma } from './spiral';

/*
 * A beach ball. Kicked, it flies down over the water and lands in the next smaller town, at the place that is called Q there. The same
 * kick happens in the next larger town, so at that moment a ball comes from above and lands at Q here. Nothing is swapped: one ball is
 * drawn under every power of the symmetry, and where it has come down it is four times as large for whoever lives there.
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0), clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
/** Radius of the ball as it is found, in metres of the street, and seconds in the air. */
const SMALL = .25, FLIGHT = 4, HIGH = 14;
export interface Spot { x: number; z: number }
export class Ball {
  private m: THREE.InstancedMesh; private rest: THREE.Vector3; private r: number; private from = V(); private goal = V(); private kick = V(); private next: Spot; private t = -1; private spin = new THREE.Quaternion(); private squash = 0; private since = 99; private hop = 1; private nudge = 0; private solid: { m: THREE.Matrix4; r: number; body: ReturnType<Collider['add']> }[]; private due: [number, number, number][] = []; private now = V(); private eye: { yaw: THREE.Vector3; pitch: number } | null = null;
  /** Seconds in the air, and how high it goes in metres of the street. */ flight = FLIGHT; high = HIGH;
  /** How often it has come from above: 0, 1 or 2. After the second time it is as large as a house and stays. */
  size = 0;
  constructor(scene: THREE.Scene, ws: WorldShader, private powers: { m: THREE.Matrix4 }[], private at0: Spot, private near: Spot[], private wide: Spot[], private street: (x: number) => number, private collider: Collider, private landed: (size: number, p: THREE.Vector3) => void) {
    const g = new Geo(81), N = 6, S = 8, R = 20, cols = [T.red, '#f6f1e6', T.azure, '#f6f1e6', T.ochre, '#f6f1e6']; g.paint({ collide: false, vary: 0, rough: .42 });
    for (let k = 0; k < N; k++) { const P: number[] = [], I: number[] = []; for (let i = 0; i <= R; i++) for (let j = 0; j <= S; j++) { const a = Math.PI * i / R, b = (k + j / S) / N * Math.PI * 2; P.push(Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)); if (i < R && j < S) { const o = i * (S + 1) + j; I.push(o, o + 1, o + S + 1, o + 1, o + S + 2, o + S + 1); } } g.with({ color: cols[k] }, () => g.mesh(P, P, I)); }
    for (const s of [1, -1]) g.with({ color: s > 0 ? '#f6f1e6' : T.red }, () => g.at(0, 0, 0, () => g.lathe([[.2, Math.sqrt(1 - .04) + .003], [.12, 1.006], [0, 1.012]], 24), 0, 1, s > 0 ? 0 : Math.PI));
    this.m = new THREE.InstancedMesh(g.build(), inkMaterial(ws, { grain: .2, finish: 'col += s.albedo * uSkyAmb * (.3 - .14 * nv);' }), powers.length); this.m.frustumCulled = false; scene.add(this.m);
    this.next = at0; this.r = SMALL * sigma(at0.x); this.rest = at(at0.x, at0.z, street(at0.x) + .015); this.spin.setFromEuler(new THREE.Euler(.5, .4, .35));
    // only the one that stays is solid; what is still to be kicked gives way to the walker
    const ball = new THREE.IcosahedronGeometry(1, 3).attributes.position.array, big = SMALL * RATIO ** 2; this.solid = [-1, 0, 1].map((n) => { const s = big * sigma(at0.x) * RATIO ** n, tris = new Float32Array(ball.length); for (let i = 0; i < tris.length; i++) tris[i] = ball[i] * s; const m = new THREE.Matrix4().makeTranslation(0, -1e5, 0); return { m: G(n), r: s, body: collider.add(tris, m) }; });
  }
  /** Where it lies in the first town, for whoever wants to walk there. */
  get place() { return this.rest.clone(); }
  /** The middle of the ball, on the ground or in the air. */
  get middle() { return this.now.clone().addScaledVector(Y, this.r); }
  get flying() { return this.t >= 0; }
  /** Seconds since it last came down. */
  get rested() { return this.t >= 0 ? 0 : this.since; }
  /** The place where the ball comes down: in the picture and beside the walker while it is small, away from the walker once it is large. */
  private choose(gm: Game): Spot {
    const k = gm.walker, s = k.scale, cam = gm.orbit.cam, d = (q: Spot) => at(q.x, q.z, this.street(q.x)).distanceTo(k.pos) / s; if (this.size) return this.wide.reduce((a, b) => d(b) > d(a) ? b : a);
    const worth = (q: Spot) => { const p = at(q.x, q.z, this.street(q.x) + 1).project(cam), l = d(q); return (p.z < 1 && Math.abs(p.x) < .74 && Math.abs(p.y) < .85 ? 0 : 12) + Math.abs(l - 4.6) + (l < 2.8 ? 20 : 0); }; return this.near.reduce((a, b) => worth(b) < worth(a) ? b : a);
  }
  /** The eye goes along with the ball for a while and turns to where the next one comes down. Whoever looks round themselves is left alone. */
  watch(gm: Game, dt: number, steering: boolean) {
    const o = gm.orbit, k = gm.walker; if (steering || o.overview > .02) this.eye = null; if (!this.eye) return; if (this.t < 0 && this.since > 1) { this.eye = null; return; }
    const turn = (to: THREE.Vector3, rate: number) => { const f = to.clone().addScaledVector(o.up, -to.dot(o.up)); if (f.lengthSq() < 1e-6) return; f.normalize(); const a = Math.atan2(V().crossVectors(o.dir, f).dot(o.up), o.dir.dot(f)); o.dir.applyAxisAngle(o.up, clamp(a * (1 - Math.exp(-dt * rate)), -dt * 2.2, dt * 2.2)); }, tilt = (p: number, rate: number) => { o.pitch += (p - o.pitch) * (1 - Math.exp(-dt * rate)); };
    if (this.t >= 0 && this.t < .52) { const d = this.now.clone().sub(k.pos), l = Math.hypot(d.x, d.z); turn(d, 2.6 * Math.min(1, l / (6 * k.scale))); tilt(clamp(-.55 * Math.atan2(d.y - 3 * k.scale, l + o.reach * k.scale) + .1, -.32, .4), 3.2); }
    else { const d = at(this.next.x, this.next.z, 0).sub(k.pos); if (this.size + (this.t >= 0 ? 1 : 0) === 2) { turn(d, 3.4); tilt(.06, 3); o.want = Math.max(o.want, 13.5); } else { turn(this.eye.yaw, 3.4); tilt(this.eye.pitch, 3); } }
  }
  update(gm: Game, dt: number) {
    const k = gm.walker, s = k.scale; this.since += dt; const feel = this.rest.clone().sub(k.pos), high = feel.y; feel.y = 0; const d = feel.length(), touch = d < this.r * (this.size === 1 ? .85 : 1) + .36 * s && high > -1.8 * s && high < 1.2 * s;
    if (this.t < 0 && this.size < 2 && this.since > 1.1 && touch) {
      this.next = this.choose(gm); this.t = 0; this.eye = { yaw: gm.orbit.dir.clone(), pitch: gm.orbit.pitch }; this.squash = 1; const way = d > .02 * s ? feel.divideScalar(d) : k.fwd.clone(); this.kick.copy(way).multiplyScalar(7 * s); this.from.copy(this.rest); this.goal.copy(at(this.next.x, this.next.z, this.street(this.next.x) + .015)).applyMatrix4(G(-1)); this.due = []; gm.emit('chime', { note: 2 - this.size * 5, far: false, level: .9 }); gm.emit('jump', {});
    }
    // whoever it comes down on, or on top of, is rolled out from under it
    if (this.size === 2) for (const { body, r: R } of this.solid) {
      const c = V().setFromMatrixPosition(body.matrix), out = k.pos.clone().addScaledVector(Y, .8 * s).sub(c); if (out.length() > R + .12 * s) continue; out.y = 0; if (out.lengthSq() < 1e-6) out.copy(k.fwd); out.normalize();
      const chest = k.pos.clone().addScaledVector(Y, .8 * s), way = [0, .7, -.7, 1.4, -1.4].map((q) => out.clone().applyAxisAngle(Y, q)).find((d) => { const h = this.collider.cast(chest, d, .5 * s, true); return !h || h.out; }) ?? out; k.pos.addScaledVector(way, dt * 7 * s);
    }
    if (this.size === 2 && touch) { if (this.nudge <= 0) gm.emit('chime', { note: -12, far: false, level: .35 }); this.nudge = 1.4; } this.nudge -= dt;
    const p = this.rest.clone(); let r = this.r, tall = 1;
    if (this.t >= 0) {
      this.t += dt / this.flight; const t = Math.min(1, this.t), side = t * (1 - t) ** 3; p.lerpVectors(this.from, this.goal, t).addScaledVector(this.kick, side * 2.2); p.y += 4 * this.high * sigma(this.at0.x) * t * (1 - t);
      const roll = V(this.goal.x - this.from.x, 0, this.goal.z - this.from.z).normalize(); this.spin.premultiply(new THREE.Quaternion().setFromAxisAngle(V().crossVectors(Y, roll), dt * 5));
      if (this.t >= 1) { // it has come down in the smaller town, and so the one from the larger town has come down here
        this.t = -1; this.size++; this.r *= RATIO; r = this.r; this.rest.copy(this.goal).applyMatrix4(G(1)); p.copy(this.rest); const q = G(1); this.spin.premultiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(q))); this.since = 0; this.squash = 1; this.hop = 1;
        if (this.size === 2) for (const { m, body } of this.solid) body.jump(new THREE.Matrix4().makeTranslation(...this.rest.clone().add(V(0, this.r, 0)).applyMatrix4(m).toArray()));
        gm.emit('land', { speed: 9 }); this.due = [[0, -14, 1.7], [.06, -7, 1.1], [.62 * Math.sqrt(this.size), -9, .7], [1.05 * Math.sqrt(this.size), -5, .4]]; this.landed(this.size, this.rest.clone());
      }
    } else {
      // three bounces, each lower; and as long as nobody has kicked it, a little hop now and then
      let q = this.since / (.62 * Math.sqrt(Math.max(1, this.size))), h = this.r * .85; for (let i = 0; i < 3 && this.size; i++) { const len = .5 ** i; if (q < len) { const u = q / len; p.y += h * 4 * u * (1 - u); break; } q -= len; h *= .22; }
      if (!this.size && k.pos.distanceTo(this.rest) < 34 * s) { this.hop = (this.hop + dt / 3.4) % 1; const u = this.hop / .16; if (u < 1) { p.y += .42 * s * 4 * u * (1 - u); tall = 1 + .12 * Math.sin(u * Math.PI * 2); } else if (this.hop < .22) tall = 1 - .16 * Math.sin((this.hop - .16) / .06 * Math.PI); }
    }
    this.squash = Math.max(0, this.squash - dt * 3.2); tall *= 1 - .3 * this.squash * Math.cos((1 - this.squash) * 9); if (this.nudge > 0) tall *= 1 + .025 * this.nudge * Math.sin(this.nudge * 22);
    while (this.due.length && this.due[0][0] <= this.since) { const [, note, level] = this.due.shift()!; gm.emit('chime', { note, far: false, level }); }
    this.now.copy(p); const wide = 1 / Math.sqrt(clamp(tall, .4, 2)), M = new THREE.Matrix4().makeTranslation(p.x, p.y + r * tall, p.z).multiply(new THREE.Matrix4().makeScale(r * wide, r * tall, r * wide)).multiply(new THREE.Matrix4().makeRotationFromQuaternion(this.spin)), q = new THREE.Matrix4(); this.powers.forEach((c, i) => this.m.setMatrixAt(i, q.multiplyMatrices(c.m, M))); this.m.instanceMatrix.needsUpdate = true;
  }
  /** How hard the ground shakes, 1 when it has just come down. */
  get shake() { return this.size && this.t < 0 ? Math.exp(-this.since * 5) * this.size : 0; }
}
