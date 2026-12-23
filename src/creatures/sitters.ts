import * as THREE from 'three';
import { Geo } from '../engine/geo';
import { inkMaterial, type WorldShader } from '../engine/material';
import type { Game } from '../engine/game';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0);
interface Bird { seat: number; from: THREE.Vector3; to: THREE.Vector3; at: THREE.Vector3; t: number; len: number; wait: number; yaw: number; turn: number; beat: number; lift: number; size: number }

/**
 * Sitters: folded-paper birds that perch on rails. They hop aside for someone in a hurry, all along the rail, and settle again behind them.
 * Who stands still for a while gets one on the tip of their hood.
 */
export class Sitters {
  readonly mesh: THREE.InstancedMesh; private b: Bird[] = []; private open: THREE.InstancedBufferAttribute; private taken: (Bird | null)[]; private still = 0; private guest: Bird | null = null; private seed = 7;
  constructor(ws: WorldShader, private seats: THREE.Vector3[], n: number, colors: THREE.ColorRepresentation[]) {
    const g = new Geo(17), P: number[] = [], N: number[] = [], I: number[] = [], F: number[] = [], t = (a: number[], b: number[], c: number[], f = [0, 0, 0]) => { const A = V(...a as [number, number, number]), m = V(...b as [number, number, number]).sub(A).cross(V(...c as [number, number, number]).sub(A)).normalize(), i = P.length / 3; P.push(...a, ...b, ...c); for (let k = 0; k < 3; k++) N.push(m.x, m.y, m.z); F.push(...f); I.push(i, i + 1, i + 2); };
    for (const s of [-1, 1]) {
      const head = [0, .21, .1], beak = [0, .165, .19], neck = [s * .035, .15, .075], breast = [0, .05, .1], side = [s * .065, .09, 0], keel = [0, 0, 0], back = [0, .15, 0], rump = [0, .1, -.13], tail = [s * .05, .125, -.27], tip = [0, .105, -.24];
      t(head, beak, neck); t(beak, breast, neck); t(neck, breast, side); t(head, neck, back); t(neck, side, back); t(side, breast, keel); t(side, keel, rump); t(back, side, rump); t(rump, tip, tail);
      t([s * .04, .14, .055], [s * .39, .17, -.1], [s * .05, .12, -.1], [0, s, 0]); t([s * .04, .14, .055], [s * .3, .17, .07], [s * .39, .17, -.1], [0, s * .8, s]);
    }
    g.paint({ color: '#ffffff', rough: .85, vary: 0, collide: false }); g.mesh(P, N, I, { flex: F });
    // folded, the wing tips lie along the back; open, they beat from the shoulder
    this.mesh = new THREE.InstancedMesh(g.build(), inkMaterial(ws, { side: THREE.DoubleSide, solid: true, grain: .15, translucency: .45, common: '#ifdef attribute\nin vec2 aFly;\n#endif\n', vertex: '{ float f = abs(aMat.z); if (f > .5) { float s = sign(aMat.z), b = sin(aFly.y) * .95, l = abs(p.x) - .04; vec3 op = vec3(s * (.04 + l * cos(b)), .14 + l * sin(b), p.z), sh = vec3(s * .05, .125 - .05 * (f - .8), -.2 * f + .02); p = mix(sh, op, aFly.x); } }' }), n);
    this.mesh.frustumCulled = false; this.mesh.geometry.setAttribute('aFly', this.open = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2)); this.taken = seats.map(() => null); const c = colors.map((x) => new THREE.Color(x));
    for (let i = 0; i < n; i++) { let seat = this.r() * seats.length | 0; while (this.taken[seat]) seat = (seat + 1) % seats.length; const p = seats[seat], b: Bird = { seat, from: p.clone(), to: p.clone(), at: p.clone(), t: 1, len: 1, wait: -1, yaw: this.r() * 6.283, turn: this.r() * 6.283, beat: this.r() * 9, lift: 0, size: .85 + this.r() * .45 }; this.taken[seat] = b; this.b.push(b); this.mesh.setColorAt(i, c[i % c.length]); }
  }
  private r() { this.seed = this.seed * 16807 % 2147483647; return this.seed / 2147483647; }
  private leave(b: Bird, from: THREE.Vector3) {
    let best = -1, score = 1e9; for (let k = 0; k < 14; k++) { const s = this.r() * this.seats.length | 0; if (this.taken[s]) continue; const d = this.seats[s].distanceTo(b.at), q = Math.abs(d - 9) + (this.seats[s].distanceTo(from) < 6 ? 30 : 0) + this.r() * 5; if (q < score) { score = q; best = s; } }
    if (best < 0) return; if (b.seat >= 0) this.taken[b.seat] = null; if (this.guest === b) this.guest = null; this.taken[best] = b; b.seat = best; this.fly(b, this.seats[best]);
  }
  private fly(b: Bird, to: THREE.Vector3) { b.from.copy(b.at); b.to.copy(to); b.t = 0; const d = b.at.distanceTo(to); b.len = Math.max(.9, d / 5.5); b.lift = .7 + Math.min(4, d * .16) * (.7 + this.r() * .6); b.wait = -1; }
  update(g: Game, dt: number) {
    const w = g.walker, me = w.pos, tip = g.avatar.tip, moving = w.speed > .5; this.still = moving ? 0 : this.still + dt; let fled = 0; const q = new THREE.Quaternion(), M = new THREE.Matrix4(), S = V(), p = V();
    if (this.guest && moving && this.guest.wait < 0 && this.guest.t >= 1) this.guest.wait = .25;
    if (!this.guest && this.still > 6) { let near: Bird | null = null, nd = 13; for (const b of this.b) { const d = b.at.distanceTo(me); if (b.t >= 1 && d < nd) { nd = d; near = b; } } if (near) { this.taken[near.seat] = null; near.seat = -1; this.guest = near; this.fly(near, tip); } else this.still = 3; }
    this.b.forEach((b, i) => {
      const d = b.at.distanceTo(me), sat = b.t >= 1;
      if (sat && b.wait < 0 && b !== this.guest && moving && d < 1.6 + w.speed * .35) b.wait = this.r() * .22;
      if (sat && b.wait >= 0) { b.wait -= dt; if (b.wait < 0) { this.leave(b, me); fled++; } }
      if (b === this.guest) b.to.copy(tip);
      if (b.t < 1) {
        b.t = Math.min(1, b.t + dt / b.len); const e = b.t * b.t * (3 - 2 * b.t), was = p.copy(b.at).clone(); b.at.lerpVectors(b.from, b.to, e); b.at.y += Math.sin(Math.PI * Math.pow(b.t, .8)) * b.lift + Math.sin(b.t * 9 + i) * .12 * Math.sin(Math.PI * b.t);
        const v = b.at.clone().sub(was); if (v.x * v.x + v.z * v.z > 1e-8) { const a = Math.atan2(v.x, v.z), c = Math.atan2(Math.sin(a - b.yaw), Math.cos(a - b.yaw)); b.yaw += c * Math.min(1, dt * 7); } b.turn = b.yaw;
      } else {
        b.at.copy(b.to); if (this.r() < dt * .35) b.turn = b.yaw + (this.r() - .5) * 2.6; if (d < 7 && this.r() < dt * .8) b.turn = Math.atan2(me.x - b.at.x, me.z - b.at.z) + (this.r() - .5) * .5;
        const c = Math.atan2(Math.sin(b.turn - b.yaw), Math.cos(b.turn - b.yaw)); b.yaw += c * Math.min(1, dt * 9); if (Math.abs(c) > .25) b.at.y += .03 * Math.abs(Math.sin(g.time * 14 + i));
      }
      const air = b.t < 1 ? Math.min(1, Math.min(b.t, 1 - b.t) * b.len * 5) : 0; b.beat += dt * (15 + 7 * (1 - b.t)); this.open.setXY(i, air, b.beat);
      q.setFromAxisAngle(Y, b.yaw); if (air < .5) p.set(0, 0, 0); S.setScalar(b.size); this.mesh.setMatrixAt(i, M.compose(b.at, q, S));
    });
    if (fled) g.emit('flutter', { count: fled }); this.mesh.instanceMatrix.needsUpdate = this.open.needsUpdate = true;
  }
}
