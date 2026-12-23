import * as THREE from 'three';
import type { Walker } from './walker';

/** Falling into water is never a failure: a wave lifts the walker back to where they last stood. */
export class Rescue {
  private safe = new THREE.Vector3(); private from: THREE.Vector3 | null = null; private t = 0;
  reset(k: Walker) { this.safe.copy(k.pos); this.from = null; }
  transform(M: THREE.Matrix4) { this.safe.applyMatrix4(M); this.from?.applyMatrix4(M); }
  /** Call instead of stepping while it returns true. `level` is the height of the water. */
  step(k: Walker, level: number, dt: number) {
    if (!this.from) { if (k.grounded) { if (!k.body) this.safe.copy(k.pos); } else if (k.pos.y < level - .7 * k.scale) { this.from = k.pos.clone(); this.t = 0; } }
    if (!this.from) return false;
    this.t = Math.min(1, this.t + dt / 1.1); const e = this.t * this.t * (3 - 2 * this.t); k.pos.lerpVectors(this.from, this.safe, e); k.pos.y += Math.sin(Math.PI * this.t) * 1.6 * k.scale; k.vel.set(0, 0, 0); k.vy = 0; k.speed = 0; k.grounded = false;
    if (this.t >= 1) { this.from = null; k.grounded = true; } return true;
  }
}
