import * as THREE from 'three';
import type { Input } from './input';
import type { Walker } from './walker';
import type { Collider, Hit } from './collider';

export interface CamSpec { min: number; max: number; start: number; pitch: number; minPitch: number; maxPitch: number; focus: THREE.Vector3; focusFrom: number; focusTo: number; fov: number; /** Up to which distance walls hold the eye back, 14 unless there is a room one should not look into from outside. */ near?: number; /** Where the opening starts, for worlds that have no outside to start from. */ from?: number; /** How far above the walker's feet the eye stays, in metres, where nothing solid keeps it there: over water, or on ground that is only drawn. */ sill?: number; /** How far the eye climbs at most to look over a wall behind the walker. Under a ceiling less is more. */ climb?: number; /** The buildings are empty inside, so also from further away the eye stays out of them. */ hollow?: boolean }
export const CAM: CamSpec = { min: 2.4, max: 90, start: 8, pitch: .42, minPitch: -.5, maxPitch: 1.45, focus: new THREE.Vector3(), focusFrom: 16, focusTo: 60, fov: 46 };

const FAR = 2400;
/** Up to this distance the eye respects walls. Further out it looks at the structure and passes through. */
const NEAR = 14;
/** How far the eye climbs, in steps, to keep this many metres between itself and the walker. The last step looks straight down, for where nothing else gives even TIGHT metres. */
const RAISES = [0, .3, .6, .9, 9], ROOM = 4.5, TIGHT = 2.7, OVER = 1.5;
/** An empty building behind the walker, or over them, takes the eye in when it is at least this deep. Its walls fade before it. */
const DEPTH = 1.6;
/** Closer than this it looks for another side, at these angles. */
const PINNED = 2, SIDES = [.6, -.6, 1.2, -1.2];
/** It also looks for another side after this many seconds of looking down more steeply than this. */
const STEEP = 1.1, BORED = .6;
/** Nobody has steered for this many seconds: the eye comes round behind whoever walks on. Quickly where a wall leads them another way than they push, in radians per second, and slowly where they push aside themselves. */
const PATIENCE = 1.1, LED = 1.3, ASIDE = .35;
/** This many metres further on it follows again after a wall was in its way. */
const ELSEWHERE = 2.5;
/** The middle and the corners of the picture. */
const LENS = [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]];

/** Third-person orbit whose idea of "up" follows the walker without ever snapping. */
export class Orbit {
  readonly cam = new THREE.PerspectiveCamera(46, 1, .08, FAR);
  readonly dir = new THREE.Vector3(0, 0, 1); readonly up = new THREE.Vector3(0, 1, 0); readonly target = new THREE.Vector3();
  pitch = .4; dist = 8; want = 8; spec: CamSpec = CAM; private pull = 1; idle = 0; upRate = 4.5; private intro = 0; private wasFar = false; private raise = 0; private slip = 0; private steep = 0; private come = 0; /** Where the eye last had to swing aside: nobody is followed there, or the two would pull against each other. */ private wary: THREE.Vector3 | null = null;
  /** Set by a world while the walker is somewhere it knows better than walls can tell: how many metres the eye may go back along a direction. It neither climbs nor swings then. */
  room: ((back: THREE.Vector3) => number) | null = null;
  /** Whether the eye comes round behind the walker by itself. A world puts it off where its own ground decides where the eye has to be. */
  follow = true;
  reset(w: Walker, spec: CamSpec) {
    this.spec = spec; this.follow = true; this.wary = null; this.steep = this.come = 0; this.up.copy(w.up); this.dir.copy(w.fwd); this.pitch = spec.pitch; this.want = this.dist = spec.start; this.pull = 1; this.raise = this.slip = 0; this.room = null;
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
    const near = 1 - Math.exp(-dt * this.upRate), q = new THREE.Quaternion();
    // between two opposite ups there is no halfway: the eye tips over forwards until there is one, or it would hang upside down for good
    if (this.up.dot(w.up) < -.98) q.setFromAxisAngle(this.up.clone().cross(this.dir).normalize(), (w.up.dot(this.dir) < 0 ? -2 : 2) * near); else q.setFromUnitVectors(this.up, this.up.clone().lerp(w.up, near).normalize());
    this.up.applyQuaternion(q).normalize(); this.dir.applyQuaternion(q);
    this.dir.applyAxisAngle(this.up, yaw).addScaledVector(this.up, -this.dir.dot(this.up)).normalize();
    this.trail(w, dt);
    this.pitch = Math.min(s.maxPitch, Math.max(s.minPitch, this.pitch + inp.pitch));
    this.want = Math.min(s.max, Math.max(s.min, this.want * Math.exp(inp.zoom + zk))); inp.yaw = inp.pitch = inp.zoom = 0;
    this.dist += (this.want - this.dist) * (1 - Math.exp(-dt * (this.intro > 0 ? .75 : 7)));
    // a far view may look from below; coming back in from it, the eye returns above the walker's floor
    if (this.overview > .8) this.wasFar = true; if (this.wasFar && this.overview < .7) { if (this.pitch > .15 || tilt) this.wasFar = false; else this.pitch += (.18 - this.pitch) * (1 - Math.exp(-dt * 5)); }
    const t = w.pos.clone().addScaledVector(w.up, 1.35 * w.scale).lerp(s.focus, this.overview);
    this.target.lerp(t, 1 - Math.exp(-dt * (this.overview > .01 ? 7 : 14)));
    // with a wall behind the walker the eye climbs over them; only where that gives no room either does it come closer
    this.wall = Infinity; let v = this.view(this.pitch + this.raise), pull = 1; const held = s.near ?? NEAR;
    if (this.room && this.dist < held) { this.raise *= Math.exp(-dt * 8); this.slip = 0; v = this.view(this.pitch + this.raise); pull = Math.min(1, this.room(v.clone().negate()) / this.dist); }
    else if (col && this.dist < held) {
      const rays = this.dist * w.scale; let best = -1, up = 0;
      for (const q of RAISES) { if (q > OVER && best * this.dist > TIGHT) break; const r = Math.min(q, OVER - this.pitch, s.climb ?? 9), f = this.free(w, col, this.view(this.pitch + r), rays); if (f > best + .12) { best = f; up = Math.max(0, r); } if (r < q || f >= Math.min(1, ROOM / this.dist)) break; }
      this.raise += (up - this.raise) * (1 - Math.exp(-dt * (up > this.raise ? 8 : 1.6))); v = this.view(this.pitch + this.raise); pull = this.free(w, col, v, rays);
      // pinned in a corner it swings round to the side with the most room, as long as nobody is steering it
      this.steep = this.pitch + up > STEEP && this.pitch < STEEP && this.idle > BORED ? this.steep + dt : 0; const pinned = best * this.dist <= PINNED;
      if (yaw || !pinned && !this.steep) this.slip = 0; else if (!this.slip && (pinned || this.steep > BORED)) {
        const from = pinned ? v : this.view(this.pitch + .15); let room = pinned ? best * this.dist + .8 : Math.min(3.6, this.dist * .9); this.steep = 1e-4;
        for (const a of SIDES) { const f = this.free(w, col, from.clone().applyAxisAngle(this.up, a), rays) * this.dist; if (f > room) { room = f + (pinned ? 0 : 1); this.slip = a; } }
      }
      if (this.slip) { (this.wary ??= new THREE.Vector3()).copy(w.pos); const a = Math.sign(this.slip) * Math.min(Math.abs(this.slip), dt * (pinned ? 1.8 : 1.3)); this.dir.applyAxisAngle(this.up, a); this.slip -= a; }
    } else { this.raise *= Math.exp(-dt * 3); if (s.hollow && col && this.overview < .35) pull = this.outside(col, v, this.dist * w.scale); }
    if (s.sill !== undefined && this.overview < .02) pull = Math.min(pull, (1.35 - s.sill) / Math.max(1e-3, -Math.sin(this.pitch + this.raise) * this.dist));
    const D = this.dist * w.scale; this.pull += (pull - this.pull) * (1 - Math.exp(-dt * (pull < this.pull ? 34 : this.room ? 9 : 3)));
    this.indoors += ((D * this.pull > this.wall ? 1 : 0) - this.indoors) * (1 - Math.exp(-dt * 7));
    this.cam.position.copy(this.target).addScaledVector(v, -D * this.pull); this.cam.up.copy(this.up); this.cam.lookAt(this.target);
    // nothing is drawn closer than the eye keeps away from walls: the further out that plane, the finer the depth of everything behind it
    this.front = Math.max(.08 + .16 * THREE.MathUtils.smoothstep(this.dist * this.pull, 3.5, 7), this.dist > 30 ? this.dist * .0107 : 0); this.cam.near = Math.max(.03, this.front * w.scale); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
  }
  /** How far the wall behind the walker is that the eye may go through, and how much it is behind one, 0 to 1. */
  private wall = Infinity; indoors = 0;
  /** How close to the eye something is still drawn, for a walker of size 1. */
  front = .08;
  /** Comes round behind whoever walks on. Whoever walks towards the eye wants to be seen from the front and is left alone. */
  private trail(w: Walker, dt: number) {
    if (this.wary && (!this.idle || w.pos.distanceTo(this.wary) > ELSEWHERE * w.scale)) this.wary = null;
    const way = w.went.clone().addScaledVector(this.up, -w.went.dot(this.up)), fast = way.length(), on = this.follow && !this.room && !this.slip && !this.wary && this.idle > PATIENCE && this.intro <= 0 && this.dist < NEAR && fast > 1.2 && fast < 20 && way.dot(this.dir) > -.4 * fast;
    this.come += ((on ? 1 : 0) - this.come) * (1 - Math.exp(-dt * (on ? 2 : 10))); if (!on) return;
    // whoever walks on after looking down sees where they are going again
    const low = this.spec.pitch + .3; if (this.pitch > low) this.pitch += (low - this.pitch) * (1 - Math.exp(-dt * .5 * this.come));
    way.divideScalar(fast); const push = w.vel.clone().normalize(), to = (a: THREE.Vector3) => a.clone().cross(way).dot(this.up);
    this.dir.applyAxisAngle(this.up, (LED * to(push) + ASIDE * to(this.dir)) * this.come * Math.min(1, fast / 3) * dt);
  }
  private view(pitch: number) { return this.dir.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(this.up, -Math.sin(pitch)); }
  /** Which part of the way from the walker back to the eye is open. The eye is as wide as its picture: a wall may not cut off a corner of it either. */
  private free(w: Walker, col: Collider, v: THREE.Vector3, D: number) {
    const side = this.up.clone().cross(v).normalize(), rise = v.clone().cross(side).normalize(), m = .2 * w.scale; let f = 1; this.wall = Infinity;
    for (const [x, y] of LENS) {
      const back = v.clone().multiplyScalar(-D).addScaledVector(side, x * m).addScaledVector(rise, y * m), far = back.length(); back.divideScalar(far);
      const h = col.cast(this.target, back, far + .3 * w.scale); if (!h || Math.abs(h.n.dot(this.up)) <= .55 && this.slight(w, col, back, far, h.dist)) continue;
      let open = h.dist; if (this.spec.hollow && !h.out && h.n.dot(this.up) <= .55) { const deep = this.within(col, h, back, far + .3 * w.scale - h.dist, w.scale); if (deep > DEPTH * w.scale) { if (!x) this.wall = h.dist; open += deep; } }
      f = Math.min(f, Math.max(Math.min(.1, 1.1 * w.scale / far), (open - .3 * w.scale) / far));
    }
    return f;
  }
  /** How far one gets behind the wall at `h` before coming out into the open. Houses built into or against each other count as one. */
  private within(col: Collider, h: Hit, d: THREE.Vector3, far: number, scale: number) {
    const p = h.p.clone(); let deep = 0, n = 1, end = 0;
    for (let i = 0; i < 8; i++) { const q = col.cast(p.addScaledVector(d, .01 * scale), d, far - deep); if (!q) return n ? far : end; if (!n && q.dist > .5 * scale) return end; deep += q.dist + .01 * scale; p.copy(q.p); n += q.out ? -1 : 1; if (n <= 0) { n = 0; end = deep; } }
    return n ? deep : end;
  }
  /** Which part of the way back to the eye there is when it may not end inside something: it stays before the wall it would be behind. */
  private outside(col: Collider, v: THREE.Vector3, D: number) {
    let d = D; const p = new THREE.Vector3(), within = (up: THREE.Vector3) => { const q = p.clone(); let n = 0; for (; n < 24; n++) { const h = col.cast(q, up, 60); if (!h) break; q.copy(h.p).addScaledVector(up, .002); } return n % 2 === 1; }, side = v.clone().cross(this.up).normalize();
    for (let i = 0; i < 4 && d > D * .3; i++) {
      p.copy(this.target).addScaledVector(v, -d); if (![.3, -.4].every((k) => within(this.up.clone().addScaledVector(side, k).normalize()))) break;
      const h = col.cast(p, v, d); if (!h) break; d -= h.dist + .5;
    }
    return Math.max(.3, d / D);
  }
  /** A railing or a post between eye and walker is seen past or cut open by the material; only walls, floors and ceilings push the camera in. */
  private slight(w: Walker, col: Collider, back: THREE.Vector3, D: number, near: number) {
    const far = col.cast(this.target.clone().addScaledVector(back, D), back.clone().negate(), D); if (!far || D - near - far.dist > .7 * w.scale) return false;
    const side = back.clone().cross(this.up).normalize(), free = (o: THREE.Vector3, m: number) => !col.cast(this.target.clone().addScaledVector(o, m * w.scale), back, D);
    return free(this.up, .9) || (free(side, .7) && free(side, -.7));
  }
  transform(M: THREE.Matrix4) { this.dir.transformDirection(M); this.up.transformDirection(M); this.target.applyMatrix4(M); this.cam.applyMatrix4(M); this.cam.scale.set(1, 1, 1); this.cam.updateMatrixWorld(); }
}
