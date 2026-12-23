import * as THREE from 'three';
import type { Input } from './input';
import type { Walker } from './walker';
import type { Collider } from './collider';

export interface CamSpec { min: number; max: number; start: number; pitch: number; minPitch: number; maxPitch: number; focus: THREE.Vector3; focusFrom: number; focusTo: number; fov: number; /** Where the opening starts, for worlds that have no outside to start from. */ from?: number }
export const CAM: CamSpec = { min: 2.4, max: 90, start: 8, pitch: .42, minPitch: -.5, maxPitch: 1.45, focus: new THREE.Vector3(), focusFrom: 16, focusTo: 60, fov: 46 };

const FAR = 2400;

/** Third-person orbit whose idea of "up" follows the walker without ever snapping. */
export class Orbit {
  readonly cam = new THREE.PerspectiveCamera(46, 1, .08, FAR);
  readonly dir = new THREE.Vector3(0, 0, 1); readonly up = new THREE.Vector3(0, 1, 0); readonly target = new THREE.Vector3();
  pitch = .4; dist = 8; want = 8; spec: CamSpec = CAM; private pull = 1; idle = 0; upRate = 4.5; private intro = 0; private wasFar = false;
  reset(w: Walker, spec: CamSpec) {
    this.spec = spec; this.up.copy(w.up); this.dir.copy(w.fwd); this.pitch = spec.pitch; this.want = this.dist = spec.start; this.pull = 1;
    this.target.copy(w.pos).addScaledVector(w.up, 1.35 * w.scale); this.cam.fov = spec.fov; this.cam.far = FAR; this.cam.updateProjectionMatrix();
  }
  /** Start wide on the whole structure and settle behind the walker. Any look or zoom input ends it at once. */
  arrive(from: number, seconds = 6.5) { this.intro = seconds; this.dist = from; this.pitch = Math.max(this.pitch, .62); }
  /** How far the eye really is from the walker, walls included. */
  get reach() { return this.dist * this.pull; }
  /** 0 beside the walker, 1 looking at the whole structure. */
  get overview() { const t = Math.min(1, Math.max(0, (this.dist - this.spec.focusFrom) / (this.spec.focusTo - this.spec.focusFrom))); return t * t * (3 - 2 * t); }
  update(w: Walker, inp: Input, col: Collider | null, dt: number) {
    const s = this.spec, tilt = inp.pitch, yaw = inp.yaw + ((inp.held('KeyQ') ? 1 : 0) - (inp.held('KeyE') ? 1 : 0)) * dt * 1.7;
    const zk = ((inp.held('KeyF', 'Minus') ? 1 : 0) - (inp.held('KeyR', 'Equal') ? 1 : 0)) * dt * 1.6;
    this.idle = yaw || inp.pitch ? 0 : this.idle + dt;
    if (this.intro > 0) { this.intro -= dt; if (yaw || inp.pitch || inp.zoom || zk || this.intro <= 0) this.intro = 0; else { this.pitch += (s.pitch - this.pitch) * (1 - Math.exp(-dt * .55)); this.dir.applyAxisAngle(this.up, dt * .1 * Math.min(1, this.intro / 3)); } }
    const q = new THREE.Quaternion().setFromUnitVectors(this.up, this.up.clone().lerp(w.up, 1 - Math.exp(-dt * this.upRate)).normalize());
    this.up.applyQuaternion(q).normalize(); this.dir.applyQuaternion(q);
    this.dir.applyAxisAngle(this.up, yaw).addScaledVector(this.up, -this.dir.dot(this.up)).normalize();
    this.pitch = Math.min(s.maxPitch, Math.max(s.minPitch, this.pitch + inp.pitch));
    this.want = Math.min(s.max, Math.max(s.min, this.want * Math.exp(inp.zoom + zk))); inp.yaw = inp.pitch = inp.zoom = 0;
    this.dist += (this.want - this.dist) * (1 - Math.exp(-dt * (this.intro > 0 ? .75 : 7)));
    // a far view may look from below; coming back in from it, the eye returns above the walker's floor
    if (this.overview > .8) this.wasFar = true; if (this.wasFar && this.overview < .7) { if (this.pitch > .15 || tilt) this.wasFar = false; else this.pitch += (.18 - this.pitch) * (1 - Math.exp(-dt * 5)); }
    const t = w.pos.clone().addScaledVector(w.up, 1.35 * w.scale).lerp(s.focus, this.overview);
    this.target.lerp(t, 1 - Math.exp(-dt * (this.overview > .01 ? 7 : 14)));
    const v = this.dir.clone().multiplyScalar(Math.cos(this.pitch)).addScaledVector(this.up, -Math.sin(this.pitch)), D = this.dist * w.scale;
    let pull = 1;
    if (col && this.dist < 14) { const h = col.cast(this.target, v.clone().negate(), D + .3); if (h && (Math.abs(h.n.dot(this.up)) > .55 || !this.slight(w, col, v, D, h.dist))) pull = Math.max(.12, (h.dist - .3) / D); }
    this.pull += (pull - this.pull) * (1 - Math.exp(-dt * (pull < this.pull ? 16 : 3)));
    this.cam.position.copy(this.target).addScaledVector(v, -D * this.pull); this.cam.up.copy(this.up); this.cam.lookAt(this.target);
    this.cam.near = Math.max(.03, .08 * w.scale) * (this.dist > 30 ? 4 : 1); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
  }
  /** A railing or a post between eye and walker is seen past or cut open by the material; only walls, floors and ceilings push the camera in. */
  private slight(w: Walker, col: Collider, v: THREE.Vector3, D: number, near: number) {
    const far = col.cast(this.target.clone().addScaledVector(v, -D), v, D); if (!far || D - near - far.dist > .7 * w.scale) return false;
    const back = v.clone().negate(), side = back.clone().cross(this.up).normalize(), free = (o: THREE.Vector3, m: number) => !col.cast(this.target.clone().addScaledVector(o, m * w.scale), back, D);
    return free(this.up, .9) || (free(side, .7) && free(side, -.7));
  }
  transform(M: THREE.Matrix4) { this.dir.transformDirection(M); this.up.transformDirection(M); this.target.applyMatrix4(M); this.cam.applyMatrix4(M); this.cam.scale.set(1, 1, 1); this.cam.updateMatrixWorld(); }
}
