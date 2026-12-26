import * as THREE from 'three';
import type { Geo } from './geo';
import type { Game } from './game';

/** Something to sit on: the middle of its foot, its length along x, how long it is, how high and how deep. One with a back is sat on from one side only: 1 for z, -1 for the other way. */
export interface Seat { m: THREE.Matrix4; back: THREE.Matrix4; w: number; h: number; d: number; front?: number }
/** Every seat of the place that is being built. */
const built: Seat[] = [];
export const seat = (g: Geo, w: number, h: number, d: number, front?: number) => { built.push({ m: g.m.clone(), back: g.m.clone().invert(), w, h, d, front }); };
/** In a world that is a 3-torus of size L, every seat in every place where the walker can find it. */
export const repeat = (L: number) => {
  const p = new THREE.Vector3(), near = [-1, 0, 1]; for (const s of built.splice(0)) for (const x of near) for (const y of near) for (const z of near) { const m = s.m.clone(); p.setFromMatrixPosition(m); p.set(p.x - L * Math.round(p.x / L) + x * L, p.y - L * Math.round(p.y / L) + y * L, p.z - L * Math.round(p.z / L) + z * L); if (Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) < L / 2 + 2) { m.setPosition(p); built.push({ ...s, m, back: m.clone().invert() }); } }
};
/** The seats that have been put up since the last call. */
export const seats = () => built.splice(0);

/** Seconds of walking into a bench before one sits, and how long sitting down and getting up take. */
const MEANT = .16, DOWN = .55, UP = .4;

/**
 * Whoever walks into a bench turns round and sits down on it, and any step gets them up again: on the side they step to, if there is ground.
 * While somebody sits, the world does not move them.
 */
export class Rest {
  /** How far somebody sits, 0 to 1. */ part = 0; private on: Seat | null = null; private side = 1; private push = 0; private free = false; private t = 0; private wait = 0; private from = new THREE.Vector3(); private to = new THREE.Vector3(); private rising = false;
  constructor(private all: Seat[]) {}
  get sits() { return this.on !== null; }
  /** How high what they sit on is. */
  get high() { return this.on?.h ?? .5; }
  /** They have been put somewhere else. */
  leave() { this.on = null; this.part = this.push = 0; }
  /** The world has been moved under them. */
  transform(M: THREE.Matrix4) { if (!this.on) return; const m = this.on.m.clone().premultiply(M); this.on = { ...this.on, m, back: m.clone().invert() }; this.from.applyMatrix4(M); this.to.applyMatrix4(M); }
  /** The benches of this place. */
  get places() { return this.all; }
  /** Says whether somebody sits, or is on their way down or up. */
  step(g: Game, wish: THREE.Vector3, jump: boolean, dt: number): boolean {
    const k = g.walker, wants = wish.lengthSq() > .2; this.wait = Math.max(wants && this.wait && k.pos.distanceTo(this.from) < 2.5 * k.scale ? .01 : 0, this.wait - dt);   // who is still pushing the way they got up does not sit down there again
    if (!this.on) {
      if (!wants || g.script || this.wait || !k.grounded || k.body) { this.push = 0; return false; }
      for (const s of this.all) { if (Math.abs(Math.log(s.m.getMaxScaleOnAxis() / k.scale)) > .2) continue; const p = k.pos.clone().applyMatrix4(s.back); if (Math.abs(p.y) > .25 || Math.abs(p.x) > s.w / 2 + .1 || Math.abs(p.z) > s.d / 2 + .48) continue; const z = new THREE.Vector3().setFromMatrixColumn(s.m, 2).normalize(), side = Math.sign(p.z) || 1; if (s.front && side !== s.front || z.dot(k.up) > .2 || wish.dot(z) * -side < .6 * wish.length()) continue;
        if ((this.push += dt) < MEANT) return false; const x = Math.max(-s.w / 2 + .32, Math.min(s.w / 2 - .32, p.x));
        this.on = s; this.side = side; this.free = this.rising = false; this.t = this.push = 0; this.from.copy(k.pos); this.to.set(x, 0, side * (s.d / 2 - .2)).applyMatrix4(s.m); g.emit('sit', {}); return this.move(g, dt); }
      this.push = 0; return false;
    }
    const z = new THREE.Vector3().setFromMatrixColumn(this.on.m, 2).normalize().multiplyScalar(this.side); if (!wants) this.free = true;
    // the key that brought them here is still down: it only counts again once it was let go, or when they push another way
    if (!this.rising && this.t >= DOWN && (jump || wants && (this.free || wish.dot(z) > .2 * wish.length()))) {
      const s = this.on, out = (side: number) => { const p = k.pos.clone().applyMatrix4(s.back); p.set(p.x, 0, side * (s.d / 2 + .42)).applyMatrix4(s.m); const q = k.scale, h = g.world.collider.cast(p.clone().addScaledVector(k.up, .6 * q), k.up.clone().negate(), 1.1 * q); return h && h.n.dot(k.up) > .6 && ![.3, -.3, 0].some((a) => g.world.collider.cast(p.clone().addScaledVector(k.up, .9 * q), z.clone().multiplyScalar(side * this.side).applyAxisAngle(k.up, a), .3 * q)) ? h.p : null; };
      const side = wants && !s.front && wish.dot(z) < -.35 * wish.length() ? -this.side : this.side, p = out(side) ?? (s.front ? new THREE.Vector3(0, 0, side * (s.d / 2 + .42)).applyMatrix4(s.m) : out(-side)); if (p) { this.rising = true; this.t = 0; this.from.copy(k.pos); this.to.copy(p); }
    }
    return this.move(g, dt);
  }
  private move(g: Game, dt: number) {
    const k = g.walker, s = this.on!; this.t += dt; const e = THREE.MathUtils.smoothstep(this.t, 0, this.rising ? UP : DOWN); k.pos.lerpVectors(this.from, this.to, e); this.part = this.rising ? 1 - e : e; k.vel.set(0, 0, 0); k.vy = 0; k.speed = 0; k.grounded = true;
    const f = new THREE.Vector3().setFromMatrixColumn(s.m, 2).normalize().multiplyScalar(this.side); if (!this.rising) { if (k.fwd.dot(f) < -.95) k.fwd.addScaledVector(new THREE.Vector3().crossVectors(k.up, f), .3).normalize(); k.fwd.lerp(f, 1 - Math.exp(-dt * 9)).addScaledVector(k.up, -k.fwd.dot(k.up)).normalize(); }
    if (this.rising && this.t >= UP) { this.on = null; this.part = 0; this.wait = .7; } return true;
  }
}
