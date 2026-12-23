import * as THREE from 'three';
import type { Collider } from '../../engine/collider';
import { Geo } from '../../engine/geo';
import type { Game } from '../../engine/game';
import type { InkOptions } from '../../engine/material';
import type { Lamp } from '../../engine/world';
import { FRAME, lift, MAPS, on, UPS, upAt, V, type V3 } from './shell';

const DROP = on(MAPS, 18.8, 1.28, 11.6), SEAT = new THREE.Quaternion().setFromRotationMatrix(FRAME[MAPS]), PAGES = 44, SPINE = V(0, 0, 1), Q = new THREE.Quaternion(), M = new THREE.Matrix4();
interface Page { p: V3; v: V3; floor: number; t: number; a: number; s: V3 }

/**
 * The volume in the map room that obeys the reading hall. It waits until somebody looks, rocks, and falls: along this floor, onto
 * that one. The pages it loses on the way each pick a floor of their own.
 */
export class Tome {
  state: 'rest' | 'stir' | 'fall' | 'down' = 'rest'; private t = 0; private beside = 0; private shed = 0; private n = 0;
  readonly p = DROP.clone(); private v = V(); private q = SEAT.clone(); private pages: Page[] = []; readonly lamp: Lamp = { p: this.p, r: 5.5, c: new THREE.Color(0) };
  readonly mesh: THREE.Mesh; private sheets: THREE.InstancedMesh;
  constructor(room: THREE.Object3D, mat: (o?: InkOptions) => THREE.Material, private walls: Collider) {
    const b = new Geo(31); b.paint({ color: '#9c2f22', rough: .55, vary: 0, collide: false }); b.box(.52, .13, .7, 0, 0, 0, .02);
    b.with({ color: '#f4e6c4', glow: .7 }, () => b.box(.48, .1, .66, .03, .015, 0, .004)); b.with({ color: '#c8913f', rough: .3 }, () => b.box(.3, .012, .4, 0, .126, 0, .004)); this.mesh = new THREE.Mesh(b.build(), mat({ solid: true })); room.add(this.mesh);
    const g = new Geo(33); g.paint({ color: '#f6ead0', rough: .9, vary: .04, glow: .45, collide: false }); g.mesh([-.1, 0, -.14, 0, .025, -.14, .1, 0, -.14, -.1, 0, .14, 0, .025, .14, .1, 0, .14], [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], [0, 3, 1, 1, 3, 4, 1, 4, 2, 2, 4, 5]);
    this.sheets = new THREE.InstancedMesh(g.build(), mat({ side: THREE.DoubleSide, solid: true, grain: .2, translucency: .7, castShadow: false }), PAGES); this.sheets.frustumCulled = false; this.sheets.count = 0; room.add(this.sheets);
  }
  /** Whether it is well inside the picture and nothing stands before it. */
  private seen(g: Game) { const c = g.orbit.cam, q = DROP.clone().project(c); if (Math.abs(q.x) > .8 || Math.abs(q.y) > .8 || q.z > 1) return false; const d = DROP.clone().sub(c.position), l = d.length(); return !this.walls.cast(c.position, d.divideScalar(l), l - .8); }
  /** `floor` is the floor the walker stands on. True in the frame in which the book lies still on the other floor. */
  update(g: Game, floor: number, dt: number) {
    const k = g.walker, d = k.pos.distanceTo(DROP); this.t += dt; let landed = false;
    if (this.state === 'rest') { this.beside = floor === MAPS && d < 5.5 ? this.beside + dt : 0; if (this.beside && this.seen(g) || this.beside > 6 && d < 2) { this.state = 'stir'; this.t = 0; } }
    else if (this.state === 'stir') { const a = Math.min(1, this.t / 1.3); this.q.copy(SEAT).multiply(Q.setFromAxisAngle(SPINE, Math.sin(this.t * 17) * .16 * a)); this.p.copy(DROP).addScaledVector(UPS[MAPS], Math.abs(Math.sin(this.t * 17)) * .05 * a); if (this.t > 1.3) { this.state = 'fall'; this.t = 0; this.v.set(1.6, 1.7, 0); this.shed = 0; } }
    else if (this.state === 'fall') landed = this.drop(dt);
    else if (this.t > 14 && d > 9 && k.pos.distanceTo(this.p) > 6) { this.state = 'rest'; this.beside = 0; this.p.copy(DROP); this.q.copy(SEAT); }
    this.mesh.position.copy(this.p); this.mesh.quaternion.copy(this.q); this.flutter(dt); this.look(g, dt);
    const want = floor > 2 ? 0 : this.state === 'rest' ? .7 : this.state === 'down' ? 2.6 * Math.max(.25, 1 - this.t / 10) : 3.2, now = this.lamp.c.r, lit = now + (want - now) * Math.min(1, dt * 4); this.lamp.c.setRGB(lit, lit * .62, lit * .27);
    return landed;
  }
  private drop(dt: number) {
    const { p, v, q } = this, n = V(); v.y -= 5.2 * dt; p.addScaledVector(v, dt); const h = lift(p); upAt(p, n);
    if (h < .02) { p.addScaledVector(n, .02 - h); const vn = v.dot(n); if (vn < 0) v.addScaledVector(n, -vn * 1.15); v.multiplyScalar(Math.exp(-dt * (n.y > .98 ? 3.2 : .35))); q.slerp(Q.setFromUnitVectors(UPS[0], n), Math.min(1, dt * 9)); if (n.y > .98 && v.length() < .25) { this.state = 'down'; this.t = 0; return true; } return false; }
    q.premultiply(Q.setFromAxisAngle(V(.3, .2, 1).normalize(), dt * 2.2)); this.shed -= dt;
    if (this.shed < 0 && h > .6) { this.shed = .055; const i = this.n++ % PAGES, r = (s: number) => Math.sin(i * 12.99 + s * 78.2) * .5; this.pages[i] = { p: p.clone().add(V(r(1), r(2), r(3)).multiplyScalar(.5)), v: v.clone().multiplyScalar(.3).add(V(r(4), r(5), r(6))), floor: i % 3, t: 0, a: i * 2.4, s: V(r(7), r(8), r(9)).normalize() }; }
    return false;
  }
  private flutter(dt: number) {
    let c = 0; for (const l of this.pages) { if (!l) continue; l.t += dt; const u = UPS[l.floor], h = l.p.dot(u), down = h < .05; if (l.t > 16) { M.makeScale(0, 0, 0); this.sheets.setMatrixAt(c++, M); continue; }
      if (!down) { const w = Math.sin(l.t * 2.6 + l.a); l.v.addScaledVector(u, -(l.v.dot(u) + .95 + w * .4) * Math.min(1, dt * 2.5)).multiplyScalar(Math.exp(-dt * .5)); l.p.addScaledVector(l.v, dt).addScaledVector(l.s, w * dt * .7); } else l.p.addScaledVector(u, .05 - h);
      Q.setFromUnitVectors(UPS[0], u); const q = Q.clone().multiply(Q.setFromAxisAngle(UPS[0], l.a)); if (!down) q.multiply(Q.setFromAxisAngle(l.s, Math.sin(l.t * 3.1 + l.a) * .9)); M.compose(l.p, q, V(1, 1, 1).multiplyScalar(Math.min(1, l.t * 6) * Math.min(1, (16 - l.t) / 2))); this.sheets.setMatrixAt(c++, M); }
    this.sheets.count = c; this.sheets.instanceMatrix.needsUpdate = true;
  }
  /** The surveyor's head follows it, and so does the picture, for as long as nobody else turns it. */
  private look(g: Game, dt: number) {
    const on = this.state === 'stir' || this.state === 'fall' || this.state === 'down' && this.t < 1.6;
    if (!on) { if (g.avatar.gaze === this.p) g.avatar.gaze = null; return; } g.avatar.gaze = this.p; if (this.state === 'stir' || g.orbit.idle < 1.2 || g.orbit.dist > 20) return;
    const o = g.orbit, to = this.p.clone().sub(g.walker.pos); to.addScaledVector(o.up, -to.dot(o.up)); if (to.length() < 1) return; const a = Math.atan2(o.dir.clone().cross(to).dot(o.up), to.dot(o.dir)); o.dir.applyAxisAngle(o.up, THREE.MathUtils.clamp(a * 2.4, -1.5, 1.5) * dt); const y = this.p.clone().project(o.cam).y; if (y > .5) o.pitch = Math.max(o.spec.minPitch, o.pitch - Math.min(.7, (y - .5) * 2) * dt);
  }
}
