import * as THREE from 'three';
import type { Body } from '../../engine/collider';
import type { Walker } from '../../engine/walker';
import type { V3 } from './shell';

export interface Rail { p: V3; n: V3; t: V3 }
/** Something that runs along a track between two ends. It waits at the end where the walker is and leaves when they step on. */
export class Carrier {
  s: number; /** -1, 0 or 1. */ dir = 0; private aboard = 0; private from = 0; private rode = false;
  constructor(private track: (s: number) => Rail, private len: number, private end: number, private body: Body, private mesh: THREE.Object3D, private speed = 3.2) { this.s = end; body.jump(this.at()); this.place(); }
  private at() { const q = this.track(this.s); return new THREE.Matrix4().makeBasis(q.t, q.n, q.t.clone().cross(q.n)).setPosition(q.p); }
  private place() { this.mesh.position.setFromMatrixPosition(this.body.matrix); this.mesh.quaternion.setFromRotationMatrix(this.body.matrix); }
  /** Where one steps on at the first end. */
  get start() { return this.track(this.end).p; }
  waits(last = false) { return this.dir === 0 && Math.abs(this.s - (last ? this.len - this.end : this.end)) < 1; }
  forget() { this.aboard = 0; this.rode = false; }
  /** True once a walker who stepped on has come four fifths of the way: whoever hops off just before the buffer has had the ride. */
  update(k: Walker, dt: number) {
    const { len, end } = this, on = k.body === this.body && k.grounded; let arrived = false; this.aboard = on ? this.aboard + dt : 0; if (!on) this.rode = false;
    if (this.dir === 0) {
      if (this.aboard > .5) { this.dir = this.s < len / 2 ? 1 : -1; this.from = this.s; this.rode = true; }
      else if (!on) { const a = this.track(end).p.distanceTo(k.pos), b = this.track(len - end).p.distanceTo(k.pos); if (Math.min(a, b) < 9) { const want = a < b ? end : len - end; if (Math.abs(this.s - want) > .1) { this.dir = Math.sign(want - this.s); this.from = this.s; } } }
    }
    if (this.dir) {
      const e = this.dir > 0 ? len - end - this.s : this.s - end; this.s += this.dir * dt * Math.min(this.speed, .35 + Math.max(0, e) * 1.3, .4 + Math.abs(this.s - this.from) * 1.6 + (this.rode ? 0 : 2));
      if (this.rode && on && e < (len - 2 * end) * .2) arrived = true;
      if (e <= .02) { this.s = this.dir > 0 ? len - end : end; this.dir = 0; this.aboard = -1.6; this.rode = false; }
    }
    this.body.move(this.at()); this.place(); return arrived;
  }
}
